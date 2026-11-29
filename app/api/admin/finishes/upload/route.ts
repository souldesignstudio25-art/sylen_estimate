import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import {
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
  deleteCloudinaryAsset,
} from '@/lib/cloudinary'
import { DEFAULT_FINISH_GALLERIES } from '@/lib/finishes/defaults'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'
import sharp from 'sharp'

export const dynamic = 'force-dynamic'

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
])

const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024 // 12 MB

export async function POST(request: Request) {
  // 1. Verify authentication and permissions
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  // Check if Cloudinary is configured
  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Cloudinary is not configured. Please add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your environment or Vercel project settings.',
        requiresConfiguration: true,
      },
      { status: 503 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database service is unavailable.' },
      { status: 503 }
    )
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const finishLevel = formData.get('finishLevel') as FinishLevel | null
    const altText = (formData.get('altText') as string) || ''
    const isPrimaryParam = formData.get('isPrimary')
    const isPrimary = isPrimaryParam === 'true' || isPrimaryParam === '1'
    const replaceImageId = formData.get('replaceImageId') as string | null

    // 2. Validate finish level
    if (!finishLevel || !['essential', 'premium', 'luxury'].includes(finishLevel)) {
      return NextResponse.json(
        { success: false, error: 'Valid finishLevel (essential, premium, luxury) is required.' },
        { status: 400 }
      )
    }

    // 3. Validate file presence
    if (!file) {
      return NextResponse.json({ success: false, error: 'No image file provided.' }, { status: 400 })
    }

    // 4. Validate MIME type and file size
    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json(
        {
          success: false,
          error: `Unsupported file format (${file.type}). Allowed formats: JPEG, PNG, WebP, AVIF.`,
        },
        { status: 400 }
      )
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: 'Image size cannot exceed 12MB.' },
        { status: 400 }
      )
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer())

    // 5. Pre-process & optimize image where appropriate using sharp:
    // Auto-orient based on EXIF, constrain extreme dimensions (max 2400x1800), preserve quality
    let bufferToUpload: Buffer = rawBuffer
    try {
      bufferToUpload = await sharp(rawBuffer)
        .rotate()
        .resize({
          width: 2400,
          height: 1800,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .toBuffer()
    } catch (sharpError) {
      console.warn('Sharp pre-processing non-fatal warning, uploading raw buffer:', sharpError)
      bufferToUpload = rawBuffer
    }

    // 6. Upload to Cloudinary under folder: sylen-designs/finishes/{finishLevel}
    const cleanBasename = file.name
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/\.[^/.]+$/, '')
      .slice(0, 40)
    const uniquePublicId = `${Date.now()}-${cleanBasename}`

    const uploadResult = await uploadBufferToCloudinary(bufferToUpload, finishLevel, {
      publicId: uniquePublicId,
      tags: ['upload-api', auth.admin.email],
    })

    // 7. Retrieve current Firestore document
    const docRef = db.collection('finishLevels').doc(finishLevel)
    const snap = await docRef.get()
    const galleryData = snap.exists
      ? (snap.data() as FinishLevelGallery)
      : {
          ...DEFAULT_FINISH_GALLERIES[finishLevel],
          images: [],
        }

    let existingImages: FinishLevelImage[] = Array.isArray(galleryData.images)
      ? [...galleryData.images]
      : []

    let updatedImage: FinishLevelImage

    if (replaceImageId) {
      // Image replacement workflow
      const existingIndex = existingImages.findIndex(
        (img) => img.id === replaceImageId || img.publicId === replaceImageId
      )

      if (existingIndex !== -1) {
        const oldImage = existingImages[existingIndex]!
        const oldPublicId = oldImage.publicId

        updatedImage = {
          ...oldImage,
          publicId: uploadResult.public_id,
          secureUrl: uploadResult.secure_url,
          imageUrl: uploadResult.secure_url,
          format: uploadResult.format,
          width: uploadResult.width,
          height: uploadResult.height,
          bytes: uploadResult.bytes,
          altText: altText.trim() || oldImage.altText,
          updatedAt: new Date().toISOString(),
        }

        existingImages[existingIndex] = updatedImage

        // Clean up old Cloudinary asset safely if it has a publicId
        if (oldPublicId && oldPublicId !== uploadResult.public_id) {
          try {
            await deleteCloudinaryAsset(oldPublicId, finishLevel)
          } catch (deleteOldErr) {
            console.warn('Failed to clean up replaced Cloudinary asset:', deleteOldErr)
          }
        }
      } else {
        // Fallback: append as new if replace target wasn't found
        updatedImage = {
          id: `img-${Date.now()}`,
          publicId: uploadResult.public_id,
          secureUrl: uploadResult.secure_url,
          imageUrl: uploadResult.secure_url,
          format: uploadResult.format,
          width: uploadResult.width,
          height: uploadResult.height,
          bytes: uploadResult.bytes,
          altText: altText.trim() || `${galleryData.name} architectural finish reference`,
          sortOrder: existingImages.length + 1,
          isPrimary: isPrimary || existingImages.length === 0,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        existingImages.push(updatedImage)
      }
    } else {
      // New image addition workflow
      updatedImage = {
        id: `img-${Date.now()}`,
        publicId: uploadResult.public_id,
        secureUrl: uploadResult.secure_url,
        imageUrl: uploadResult.secure_url,
        format: uploadResult.format,
        width: uploadResult.width,
        height: uploadResult.height,
        bytes: uploadResult.bytes,
        altText: altText.trim() || `${galleryData.name} architectural finish reference`,
        sortOrder: existingImages.length + 1,
        isPrimary: isPrimary || existingImages.length === 0,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }

      if (updatedImage.isPrimary) {
        existingImages = existingImages.map((img) => ({ ...img, isPrimary: false }))
      }

      existingImages.push(updatedImage)
    }

    // Normalize sort orders
    existingImages = existingImages.map((img, idx) => ({
      ...img,
      sortOrder: idx + 1,
    }))

    // 8. Store updated metadata in Firestore (never store binary or base64)
    const updatedGallery: Partial<FinishLevelGallery> = {
      finishLevel,
      name: galleryData.name || DEFAULT_FINISH_GALLERIES[finishLevel].name,
      eyebrow: galleryData.eyebrow || DEFAULT_FINISH_GALLERIES[finishLevel].eyebrow,
      description: galleryData.description || DEFAULT_FINISH_GALLERIES[finishLevel].description,
      popular: finishLevel === 'premium',
      images: existingImages,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin.email,
    }

    await docRef.set(updatedGallery, { merge: true })

    // 9. Record immutable audit log
    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: replaceImageId ? 'FINISH_IMAGE_REPLACED' : 'FINISH_IMAGE_UPLOADED',
      collectionName: 'finishLevels',
      documentId: finishLevel,
      previousData: { replaceImageId },
      updatedData: {
        publicId: uploadResult.public_id,
        secureUrl: uploadResult.secure_url,
        bytes: uploadResult.bytes,
        totalImages: existingImages.length,
      },
    })

    return NextResponse.json({
      success: true,
      image: updatedImage,
      gallery: updatedGallery,
      message: replaceImageId
        ? 'Image replaced successfully in Cloudinary and Firestore.'
        : 'Image uploaded successfully to Cloudinary and added to gallery.',
    })
  } catch (error: unknown) {
    console.error('Error in finish image upload API:', error)
    const msg = error instanceof Error ? error.message : 'Failed to process image upload.'
    return NextResponse.json({ success: false, error: msg }, { status: 500 })
  }
}
