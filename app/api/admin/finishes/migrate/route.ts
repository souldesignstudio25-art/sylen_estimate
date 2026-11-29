import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { isCloudinaryConfigured, getCloudinaryClient } from '@/lib/cloudinary'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your Vercel or environment settings.',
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

  const cld = getCloudinaryClient()
  const levels: FinishLevel[] = ['essential', 'premium', 'luxury']
  const report = {
    totalChecked: 0,
    alreadyMigrated: 0,
    newlyMigrated: 0,
    failed: 0,
    details: [] as string[],
  }

  try {
    for (const level of levels) {
      const docRef = db.collection('finishLevels').doc(level)
      const snap = await docRef.get()
      if (!snap.exists) continue

      const gallery = snap.data() as FinishLevelGallery
      const images: FinishLevelImage[] = Array.isArray(gallery.images) ? [...gallery.images] : []
      let modified = false
      const nextImages: FinishLevelImage[] = []

      for (const img of images) {
        report.totalChecked++

        // Idempotency: Already has Cloudinary public ID in the correct folder
        if (img.publicId && img.publicId.startsWith(`sylen-designs/finishes/${level}/`)) {
          report.alreadyMigrated++
          nextImages.push(img)
          continue
        }

        try {
          const folder = `sylen-designs/finishes/${level}`
          const publicId = `${img.id}`

          const uploadRes = await cld.uploader.upload(img.imageUrl, {
            folder,
            public_id: publicId,
            resource_type: 'image',
            overwrite: true,
            tags: ['migrated', level, auth.admin.email],
          })

          const updatedImg: FinishLevelImage = {
            ...img,
            publicId: uploadRes.public_id,
            secureUrl: uploadRes.secure_url,
            imageUrl: uploadRes.secure_url,
            format: uploadRes.format,
            width: uploadRes.width,
            height: uploadRes.height,
            bytes: uploadRes.bytes,
            updatedAt: new Date().toISOString(),
          }

          nextImages.push(updatedImg)
          report.newlyMigrated++
          modified = true
          report.details.push(`Migrated ${level} image "${img.id}" -> ${uploadRes.public_id}`)
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : 'Upload failed'
          report.failed++
          report.details.push(`Failed to migrate ${level} image "${img.id}": ${errMsg}`)
          nextImages.push(img) // Retain original on failure
        }
      }

      if (modified) {
        await docRef.update({
          images: nextImages,
          updatedAt: new Date().toISOString(),
          updatedBy: auth.admin.email,
        })
      }
    }

    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'FINISH_GALLERIES_MIGRATED_CLOUDINARY',
      collectionName: 'finishLevels',
      documentId: 'bulk',
      updatedData: report,
    })

    return NextResponse.json({
      success: true,
      message: 'Cloudinary migration completed successfully.',
      report,
    })
  } catch (error: unknown) {
    console.error('Error during Cloudinary migration API execution:', error)
    const msg = error instanceof Error ? error.message : 'Migration process failed.'
    return NextResponse.json({ success: false, error: msg }, { status: 500 })
  }
}
