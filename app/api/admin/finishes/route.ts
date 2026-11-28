import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_FINISH_GALLERIES } from '@/lib/finishes/defaults'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  const galleries: Record<FinishLevel, FinishLevelGallery> = {
    essential: { ...DEFAULT_FINISH_GALLERIES.essential },
    premium: { ...DEFAULT_FINISH_GALLERIES.premium },
    luxury: { ...DEFAULT_FINISH_GALLERIES.luxury },
  }

  if (!db) {
    return NextResponse.json({ success: true, data: galleries })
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
            images: (data.images || []).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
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

    return NextResponse.json({ success: true, data: galleries })
  } catch (error) {
    console.error('Error in admin GET finishes:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve finish galleries.' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database service is unavailable.' }, { status: 503 })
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
      return NextResponse.json({ success: false, error: 'Valid finishLevel is required.' }, { status: 400 })
    }

    if (!Array.isArray(images)) {
      return NextResponse.json({ success: false, error: 'Images must be an array.' }, { status: 400 })
    }

    const docRef = db.collection('finishLevels').doc(finishLevel)
    const existingSnap = await docRef.get()
    const previousData = existingSnap.exists ? existingSnap.data() : null

    // Ensure sorted and one primary image
    const normalizedImages = images.map((img, index) => ({
      ...img,
      id: img.id || `img-${Date.now()}-${index}`,
      sortOrder: typeof img.sortOrder === 'number' ? img.sortOrder : index + 1,
      isPrimary: Boolean(img.isPrimary),
      isActive: img.isActive !== false,
      altText: img.altText || '',
      createdAt: img.createdAt || new Date().toISOString(),
    }))

    // If no primary is selected and images exist, set the first active one as primary
    if (normalizedImages.length > 0 && !normalizedImages.some((i) => i.isPrimary)) {
      normalizedImages[0]!.isPrimary = true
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

    await docRef.set(updatedGallery, { merge: true })

    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'FINISH_GALLERY_UPDATED',
      collectionName: 'finishLevels',
      documentId: finishLevel,
      previousData: previousData as Record<string, unknown> | null,
      updatedData: updatedGallery as Record<string, unknown>,
    })

    return NextResponse.json({
      success: true,
      data: updatedGallery,
      message: `Gallery for ${finishLevel.toUpperCase()} updated successfully.`,
    })
  } catch (error) {
    console.error('Error updating finish gallery:', error)
    return NextResponse.json({ success: false, error: 'Failed to update finish gallery.' }, { status: 500 })
  }
}
