import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminApp, getAdminDb } from '@/lib/firebase/admin'
import { getStorage } from 'firebase-admin/storage'
import {
  isCloudinaryConfigured,
  deleteCloudinaryAsset,
} from '@/lib/cloudinary'
import { DEFAULT_FINISH_GALLERIES } from '@/lib/finishes/defaults'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const noCacheHeaders = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
  Pragma: 'no-cache',
  Expires: '0',
}

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401, headers: noCacheHeaders })
  }

  const db = getAdminDb()
  const galleries: Record<FinishLevel, FinishLevelGallery> = {
    essential: { ...DEFAULT_FINISH_GALLERIES.essential },
    premium: { ...DEFAULT_FINISH_GALLERIES.premium },
    luxury: { ...DEFAULT_FINISH_GALLERIES.luxury },
  }

  const cloudinaryReady = isCloudinaryConfigured()

  if (!db) {
    return NextResponse.json(
      { success: true, data: galleries, cloudinaryConfigured: cloudinaryReady },
      { headers: noCacheHeaders }
    )
  }

  try {
    const snap = await db.collection('finishLevels').get()
    if (!snap.empty) {
      snap.forEach((doc) => {
        const data = doc.data() as Partial<FinishLevelGallery>
        const key = doc.id as FinishLevel
        if (galleries[key] && data) {
          galleries[key] = {
            ...galleries[key],
            ...data,
            finishLevel: key,
            images: Array.isArray(data.images)
              ? [...data.images].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
              : galleries[key].images,
          }
        }
      })
    } else {
      // Initialize defaults in Firestore so administrators have starting records to edit immediately
      const batch = db.batch()
      for (const [key, val] of Object.entries(DEFAULT_FINISH_GALLERIES)) {
        const ref = db.collection('finishLevels').doc(key)
        batch.set(ref, {
          ...val,
          updatedAt: new Date().toISOString(),
          updatedBy: 'System Benchmark',
        })
      }
      await batch.commit()
    }

    return NextResponse.json(
      { success: true, data: galleries, cloudinaryConfigured: cloudinaryReady },
      { headers: noCacheHeaders }
    )
  } catch (error) {
    console.error('Error in admin GET finishes:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve finish galleries.' }, { status: 500, headers: noCacheHeaders })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401, headers: noCacheHeaders })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database service is unavailable.' }, { status: 503, headers: noCacheHeaders })
  }

  try {
    const body = await request.json()
    const { finishLevel, images, description, eyebrow, name } = body as {
      finishLevel: FinishLevel
      images: FinishLevelImage[]
      description?: string
      eyebrow?: string
      name?: string
    }

    if (!finishLevel || !['essential', 'premium', 'luxury'].includes(finishLevel)) {
      return NextResponse.json({ success: false, error: 'Valid finishLevel is required.' }, { status: 400, headers: noCacheHeaders })
    }

    if (!Array.isArray(images)) {
      return NextResponse.json({ success: false, error: 'Images must be an array.' }, { status: 400, headers: noCacheHeaders })
    }

    const docRef = db.collection('finishLevels').doc(finishLevel)
    const existingSnap = await docRef.get()
    const previousData = existingSnap.exists ? (existingSnap.data() as FinishLevelGallery) : null

    // Normalize images list with sequential sort orders and preserved Cloudinary metadata
    const normalizedImages: FinishLevelImage[] = images.map((img, index) => ({
      id: img.id || `img-${Date.now()}-${index}`,
      imageUrl: img.secureUrl || img.imageUrl,
      publicId: img.publicId,
      secureUrl: img.secureUrl || (img.imageUrl.includes('res.cloudinary.com') ? img.imageUrl : undefined),
      format: img.format,
      width: img.width,
      height: img.height,
      bytes: img.bytes,
      altText: img.altText || '',
      sortOrder: typeof img.sortOrder === 'number' ? img.sortOrder : index + 1,
      isPrimary: Boolean(img.isPrimary),
      isActive: img.isActive !== false,
      storagePath: img.storagePath || '',
      createdAt: img.createdAt || new Date().toISOString(),
      updatedAt: img.updatedAt || new Date().toISOString(),
    }))

    // If images exist and none are marked primary, mark the first active one as primary
    if (normalizedImages.length > 0 && !normalizedImages.some((i) => i.isPrimary)) {
      const firstActive = normalizedImages.find((i) => i.isActive) || normalizedImages[0]
      if (firstActive) firstActive.isPrimary = true
    }

    const updatedGallery: Partial<FinishLevelGallery> = {
      finishLevel,
      name: name || DEFAULT_FINISH_GALLERIES[finishLevel].name,
      eyebrow: eyebrow || DEFAULT_FINISH_GALLERIES[finishLevel].eyebrow,
      description: description || DEFAULT_FINISH_GALLERIES[finishLevel].description,
      popular: finishLevel === 'premium',
      images: normalizedImages,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin.email,
    }

    // 1. Persist to Firestore first (ensure data integrity)
    await docRef.set(updatedGallery, { merge: true })

    // 2. Safe Asset Cleanup for removed images:
    if (previousData?.images && Array.isArray(previousData.images)) {
      const currentPublicIds = new Set(normalizedImages.map((i) => i.publicId).filter(Boolean))
      const currentStoragePaths = new Set(normalizedImages.map((i) => i.storagePath).filter(Boolean))

      // Cloudinary cleanup for removed publicIds
      if (isCloudinaryConfigured()) {
        const removedCloudinaryImages = previousData.images.filter(
          (prevImg) => prevImg.publicId && !currentPublicIds.has(prevImg.publicId)
        )
        for (const img of removedCloudinaryImages) {
          if (img.publicId) {
            try {
              await deleteCloudinaryAsset(img.publicId, finishLevel)
            } catch (err) {
              console.warn('Non-fatal Cloudinary cleanup notice on PUT:', err)
            }
          }
        }
      }

      // Legacy Storage cleanup for removed storagePaths
      const removedStorageImages = previousData.images.filter(
        (prevImg) => prevImg.storagePath && !currentStoragePaths.has(prevImg.storagePath)
      )
      if (removedStorageImages.length > 0) {
        const app = getAdminApp()
        const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
        if (app && bucketName) {
          try {
            const bucket = getStorage(app).bucket(bucketName)
            const [exists] = await bucket.exists().catch(() => [false])
            if (exists) {
              for (const img of removedStorageImages) {
                if (img.storagePath && img.storagePath.startsWith(`finishes/${finishLevel}/`)) {
                  await bucket.file(img.storagePath).delete({ ignoreNotFound: true }).catch(() => null)
                }
              }
            }
          } catch (storageCleanupError) {
            console.warn('Legacy Storage cleanup non-fatal notice:', storageCleanupError)
          }
        }
      }
    }

    // 3. Record Audit Log
    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'FINISH_GALLERY_UPDATED',
      collectionName: 'finishLevels',
      documentId: finishLevel,
      previousData: previousData as Record<string, unknown> | null,
      updatedData: updatedGallery as Record<string, unknown>,
    })

    return NextResponse.json(
      {
        success: true,
        data: updatedGallery,
        message: `Gallery for ${finishLevel.toUpperCase()} updated successfully.`,
      },
      { headers: noCacheHeaders }
    )
  } catch (error) {
    console.error('Error updating finish gallery:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update finish gallery.' },
      { status: 500, headers: noCacheHeaders }
    )
  }
}

// Dedicated single-image delete endpoint for direct immediate removal with Cloudinary integration
export async function DELETE(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401, headers: noCacheHeaders })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database service is unavailable.' }, { status: 503, headers: noCacheHeaders })
  }

  try {
    const { searchParams } = new URL(request.url)
    const finishLevel = searchParams.get('finishLevel') as FinishLevel | null
    const imageId = searchParams.get('imageId')

    if (!finishLevel || !['essential', 'premium', 'luxury'].includes(finishLevel)) {
      return NextResponse.json({ success: false, error: 'Valid finishLevel is required.' }, { status: 400, headers: noCacheHeaders })
    }

    if (!imageId) {
      return NextResponse.json({ success: false, error: 'Image ID is required.' }, { status: 400, headers: noCacheHeaders })
    }

    const docRef = db.collection('finishLevels').doc(finishLevel)
    const snap = await docRef.get()
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Gallery document not found.' }, { status: 404, headers: noCacheHeaders })
    }

    const data = snap.data() as FinishLevelGallery
    const existingImages: FinishLevelImage[] = data.images || []
    const targetImage = existingImages.find((img) => img.id === imageId || img.publicId === imageId)

    if (!targetImage) {
      return NextResponse.json({ success: false, error: 'Image not found in gallery.' }, { status: 404, headers: noCacheHeaders })
    }

    // 1. Delete asset from Cloudinary (if asset has a publicId)
    // Security check: Must strictly belong to sylen-designs/finishes/{finishLevel}/
    if (targetImage.publicId) {
      const requiredPrefix = `sylen-designs/finishes/${finishLevel}/`
      if (!targetImage.publicId.startsWith(requiredPrefix)) {
        return NextResponse.json(
          {
            success: false,
            error: `Security violation: Cannot delete asset "${targetImage.publicId}" outside "${requiredPrefix}".`,
          },
          { status: 403, headers: noCacheHeaders }
        )
      }

      if (isCloudinaryConfigured()) {
        try {
          await deleteCloudinaryAsset(targetImage.publicId, finishLevel)
        } catch (cloudinaryErr: unknown) {
          const errMsg = cloudinaryErr instanceof Error ? cloudinaryErr.message : 'Unknown Cloudinary error'
          console.error('Cloudinary asset deletion failed:', cloudinaryErr)
          return NextResponse.json(
            {
              success: false,
              error: `Cloudinary asset deletion failed: ${errMsg}. Image was not removed from gallery.`,
            },
            { status: 502, headers: noCacheHeaders }
          )
        }
      } else {
        console.warn('Cloudinary not configured during deletion. Removing Firestore reference only.')
      }
    }

    // 2. Clean up legacy Storage object if applicable
    if (targetImage.storagePath && targetImage.storagePath.startsWith(`finishes/${finishLevel}/`)) {
      const app = getAdminApp()
      const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
      if (app && bucketName) {
        try {
          const bucket = getStorage(app).bucket(bucketName)
          const [exists] = await bucket.exists().catch(() => [false])
          if (exists) {
            await bucket.file(targetImage.storagePath).delete({ ignoreNotFound: true }).catch(() => null)
          }
        } catch (storageErr) {
          console.warn('Legacy Storage deletion non-fatal notice:', storageErr)
        }
      }
    }

    // 3. Filter out image from Firestore and re-index sortOrder
    const remainingImages = existingImages
      .filter((img) => img.id !== targetImage.id)
      .map((img, idx) => ({ ...img, sortOrder: idx + 1 }))

    // If deleted image was primary, assign first active as primary
    if (targetImage.isPrimary && remainingImages.length > 0) {
      const firstActive = remainingImages.find((img) => img.isActive !== false) || remainingImages[0]
      if (firstActive) firstActive.isPrimary = true
    }

    await docRef.update({
      images: remainingImages,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin.email,
    })

    // 4. Record audit log
    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'FINISH_GALLERY_IMAGE_DELETED',
      collectionName: 'finishLevels',
      documentId: finishLevel,
      previousData: { image: targetImage },
      updatedData: { remainingImagesCount: remainingImages.length },
    })

    return NextResponse.json(
      {
        success: true,
        data: { finishLevel, images: remainingImages },
        message: 'Image removed successfully from Cloudinary and Firestore.',
      },
      { headers: noCacheHeaders }
    )
  } catch (error) {
    console.error('Error deleting image from finish gallery:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete image.' }, { status: 500, headers: noCacheHeaders })
  }
}
