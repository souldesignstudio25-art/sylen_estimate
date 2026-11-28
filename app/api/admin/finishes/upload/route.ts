import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getAdminApp } from '@/lib/firebase/admin'
import { getStorage } from 'firebase-admin/storage'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const finishLevel = (formData.get('finishLevel') as string) || 'general'

    if (!file) {
      return NextResponse.json({ success: false, error: 'No image file provided.' }, { status: 400 })
    }

    // Check size limit: max 10MB
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'Image size cannot exceed 10MB.' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const filename = `finishes/${finishLevel}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`

    const app = getAdminApp()
    const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET

    // Try Firebase Storage first
    if (app && bucketName) {
      try {
        const bucket = getStorage(app).bucket(bucketName)
        const fileRef = bucket.file(filename)

        await fileRef.save(buffer, {
          contentType: file.type || 'image/jpeg',
          public: true,
          metadata: {
            cacheControl: 'public, max-age=31536000',
          },
        })

        // Public URL format
        const publicUrl = `https://storage.googleapis.com/${bucketName}/${filename}`

        return NextResponse.json({
          success: true,
          imageUrl: publicUrl,
          storagePath: filename,
        })
      } catch (storageError) {
        console.warn('Firebase Storage upload failed, falling back to data URL:', storageError)
      }
    }

    // Fallback: Data URL if Firebase Storage bucket is not directly writable in this environment
    const mime = file.type || 'image/jpeg'
    const base64 = buffer.toString('base64')
    const dataUrl = `data:${mime};base64,${base64}`

    return NextResponse.json({
      success: true,
      imageUrl: dataUrl,
      storagePath: filename,
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ success: false, error: 'Failed to process image upload.' }, { status: 500 })
  }
}
