import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import {
  isCloudinaryConfigured,
  uploadExteriorServiceImageToCloudinary,
  deleteExteriorServiceCloudinaryAsset,
} from '@/lib/cloudinary'
import { getExteriorServicesServer, saveExteriorServiceServer } from '@/lib/exterior/service'
import type { ExteriorServiceType } from '@/types/exterior'

export const dynamic = 'force-dynamic'

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
])

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB as specified

const VALID_SERVICE_IDS: ExteriorServiceType[] = [
  'customization-rooms',
  'construction-cost',
  'design-cost',
]

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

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
    const serviceId = formData.get('serviceId') as ExteriorServiceType | null
    const altText = (formData.get('altText') as string) || ''
    const replaceOldPublicId = formData.get('replaceOldPublicId') as string | null

    if (!serviceId || !VALID_SERVICE_IDS.includes(serviceId)) {
      return NextResponse.json(
        {
          success: false,
          error: `Valid serviceId (${VALID_SERVICE_IDS.join(', ')}) is required.`,
        },
        { status: 400 }
      )
    }

    if (!file) {
      return NextResponse.json({ success: false, error: 'No image file provided.' }, { status: 400 })
    }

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
        {
          success: false,
          error: `File size exceeds the 5MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB). Please upload an image under 5MB.`,
        },
        { status: 400 }
      )
    }

    // Convert file to Buffer
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Upload to Cloudinary under folder sylen-enquiries/exterior-services/
    const uploadResult = await uploadExteriorServiceImageToCloudinary(buffer, serviceId, {
      filename: file.name,
    })

    // Fetch existing service config to preserve other fields
    const allServices = await getExteriorServicesServer()
    const currentService = allServices.find((s) => s.id === serviceId)
    if (!currentService) {
      return NextResponse.json(
        { success: false, error: `Service "${serviceId}" not found.` },
        { status: 404 }
      )
    }

    // Update Firestore record
    const updatedService = {
      ...currentService,
      imageUrl: uploadResult.secure_url,
      cloudinaryPublicId: uploadResult.public_id,
      altText: altText.trim() || currentService.name,
      imageWidth: uploadResult.width,
      imageHeight: uploadResult.height,
      imageBytes: uploadResult.bytes,
    }

    await saveExteriorServiceServer(updatedService, auth.admin.email)

    // Clean up old Cloudinary asset if replacing
    if (replaceOldPublicId && replaceOldPublicId !== uploadResult.public_id) {
      try {
        await deleteExteriorServiceCloudinaryAsset(replaceOldPublicId)
      } catch (cleanupErr) {
        console.warn('Non-fatal: Failed to delete previous Cloudinary asset:', cleanupErr)
      }
    }

    // Record audit log
    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'upload_exterior_service_image',
      collectionName: 'exteriorServices',
      documentId: serviceId,
      previousData: {
        imageUrl: currentService.imageUrl || null,
        cloudinaryPublicId: currentService.cloudinaryPublicId || null,
      },
      updatedData: {
        imageUrl: uploadResult.secure_url,
        cloudinaryPublicId: uploadResult.public_id,
        altText: altText.trim() || currentService.name,
      },
    })

    return NextResponse.json({
      success: true,
      data: updatedService,
    })
  } catch (error) {
    console.error('Error uploading exterior service image:', error)
    const message = error instanceof Error ? error.message : 'Upload failed'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database service is unavailable.' },
      { status: 503 }
    )
  }

  try {
    const body = await request.json()
    const { serviceId } = body as { serviceId?: ExteriorServiceType }

    if (!serviceId || !VALID_SERVICE_IDS.includes(serviceId)) {
      return NextResponse.json(
        {
          success: false,
          error: `Valid serviceId (${VALID_SERVICE_IDS.join(', ')}) is required.`,
        },
        { status: 400 }
      )
    }

    const allServices = await getExteriorServicesServer()
    const currentService = allServices.find((s) => s.id === serviceId)
    if (!currentService) {
      return NextResponse.json(
        { success: false, error: `Service "${serviceId}" not found.` },
        { status: 404 }
      )
    }

    // If Cloudinary asset exists, delete it
    if (currentService.cloudinaryPublicId) {
      try {
        await deleteExteriorServiceCloudinaryAsset(currentService.cloudinaryPublicId)
      } catch (err) {
        console.warn('Non-fatal: error deleting asset from Cloudinary:', err)
      }
    }

    // Update Firestore to clear image fields
    const updatedService = {
      ...currentService,
      imageUrl: null,
      cloudinaryPublicId: null,
      altText: null,
      imageWidth: null,
      imageHeight: null,
      imageBytes: null,
    }

    await saveExteriorServiceServer(updatedService, auth.admin.email)

    // Record audit log
    await recordAuditLog({
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'delete_exterior_service_image',
      collectionName: 'exteriorServices',
      documentId: serviceId,
      previousData: {
        imageUrl: currentService.imageUrl || null,
        cloudinaryPublicId: currentService.cloudinaryPublicId || null,
      },
      updatedData: {
        imageUrl: null,
        cloudinaryPublicId: null,
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Exterior service image removed successfully.',
      data: updatedService,
    })
  } catch (error) {
    console.error('Error deleting exterior service image:', error)
    const message = error instanceof Error ? error.message : 'Delete failed'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
