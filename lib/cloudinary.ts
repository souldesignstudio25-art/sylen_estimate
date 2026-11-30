import { v2 as cloudinary } from 'cloudinary'
import type { FinishLevel } from '@/types'

/**
 * Checks whether all required Cloudinary environment variables are set.
 * Keeps all checks strictly server-side.
 */
export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  )
}

/**
 * Returns the configured Cloudinary SDK instance.
 * Throws a descriptive error if environment variables are missing.
 */
export function getCloudinaryClient() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME
  const apiKey = process.env.CLOUDINARY_API_KEY
  const apiSecret = process.env.CLOUDINARY_API_SECRET

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary is not configured on this server. Please ensure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set in your environment or Vercel project settings.'
    )
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  })

  return cloudinary
}

export interface CloudinaryUploadResult {
  public_id: string
  secure_url: string
  format: string
  width: number
  height: number
  bytes: number
}

/**
 * Uploads a binary buffer to Cloudinary using the standardized folder hierarchy:
 * sylen-designs/finishes/{finishLevel}
 */
export async function uploadBufferToCloudinary(
  buffer: Buffer,
  finishLevel: FinishLevel,
  options: {
    filename?: string
    publicId?: string
    tags?: string[]
    overwrite?: boolean
  } = {}
): Promise<CloudinaryUploadResult> {
  const client = getCloudinaryClient()
  const folder = `sylen-designs/finishes/${finishLevel}`

  return new Promise((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(
      {
        folder,
        public_id: options.publicId,
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
        transformation: [
          { width: 2400, height: 1800, crop: 'limit', quality: 'auto:good', fetch_format: 'auto' },
        ],
        tags: ['sylen-designs', 'finish-level', finishLevel, ...(options.tags || [])],
        overwrite: options.overwrite ?? true,
      },
      (error, result) => {
        if (error) {
          reject(new Error(`Cloudinary upload failed: ${error.message}`))
          return
        }
        if (!result) {
          reject(new Error('Cloudinary upload returned an empty result.'))
          return
        }

        resolve({
          public_id: result.public_id,
          secure_url: result.secure_url,
          format: result.format,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
        })
      }
    )

    uploadStream.end(buffer)
  })
}

/**
 * Uploads an image from an external HTTP/HTTPS URL directly to Cloudinary.
 * Used for migrating benchmark images or external links safely.
 */
export async function uploadUrlToCloudinary(
  imageUrl: string,
  finishLevel: FinishLevel,
  options: {
    publicId?: string
    tags?: string[]
    overwrite?: boolean
  } = {}
): Promise<CloudinaryUploadResult> {
  const client = getCloudinaryClient()
  const folder = `sylen-designs/finishes/${finishLevel}`

  const result = await client.uploader.upload(imageUrl, {
    folder,
    public_id: options.publicId,
    resource_type: 'image',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
    transformation: [
      { quality: 'auto:good' },
      { fetch_format: 'auto' },
    ],
    tags: ['sylen-designs', 'finish-level', finishLevel, ...(options.tags || [])],
    overwrite: options.overwrite ?? true,
  })

  return {
    public_id: result.public_id,
    secure_url: result.secure_url,
    format: result.format,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
  }
}

/**
 * Safely deletes a Cloudinary asset by public_id.
 * Strict Security Boundary:
 * Enforces that public_id starts with 'sylen-designs/finishes/{finishLevel}/'
 * preventing any administrator or request from deleting external or unauthorized assets.
 */
export async function deleteCloudinaryAsset(
  publicId: string,
  finishLevel?: FinishLevel
): Promise<{ result: string }> {
  // Validate publicId format
  if (!publicId || typeof publicId !== 'string') {
    throw new Error('Valid public_id is required for deletion.')
  }

  // Security boundary check
  const requiredPrefix = finishLevel
    ? `sylen-designs/finishes/${finishLevel}/`
    : 'sylen-designs/finishes/'

  if (!publicId.startsWith(requiredPrefix)) {
    throw new Error(
      `Security Violation: Cannot delete asset "${publicId}". Public ID must start with "${requiredPrefix}".`
    )
  }

  const client = getCloudinaryClient()
  const res = await client.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: 'image',
  })

  if (res.result !== 'ok' && res.result !== 'not found') {
    throw new Error(`Cloudinary asset deletion failed with status: ${res.result}`)
  }

  return res
}

/**
 * Builds responsive Cloudinary delivery URLs with auto-format (f_auto) and auto-quality (q_auto).
 * If the input is an external non-Cloudinary URL, it is returned unchanged.
 */
export function getOptimizedImageUrl(
  urlOrPublicId: string,
  options: {
    width?: number
    height?: number
    crop?: string
    quality?: string
    format?: string
  } = {}
): string {
  if (!urlOrPublicId) return ''

  // If already a Cloudinary URL, inject transformations
  if (urlOrPublicId.includes('res.cloudinary.com')) {
    const parts = urlOrPublicId.split('/upload/')
    if (parts.length === 2 && parts[0] && parts[1]) {
      const transforms: string[] = ['f_auto', 'q_auto']
      if (options.width) transforms.push(`w_${options.width}`)
      if (options.height) transforms.push(`h_${options.height}`)
      if (options.crop) transforms.push(`c_${options.crop}`)

      const transformStr = transforms.join(',')
      // Avoid duplicate transform segments
      if (parts[1].startsWith('f_auto') || parts[1].includes('/f_auto')) {
        return urlOrPublicId
      }
      return `${parts[0]}/upload/${transformStr}/${parts[1]}`
    }
    return urlOrPublicId
  }

  // If a raw publicId is provided, construct full URL if client is available
  if (!urlOrPublicId.startsWith('http://') && !urlOrPublicId.startsWith('https://') && !urlOrPublicId.startsWith('data:')) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
    if (cloudName) {
      const transforms: string[] = ['f_auto', 'q_auto']
      if (options.width) transforms.push(`w_${options.width}`)
      if (options.height) transforms.push(`h_${options.height}`)
      return `https://res.cloudinary.com/${cloudName}/image/upload/${transforms.join(',')}/${urlOrPublicId}`
    }
  }

  return urlOrPublicId
}

/**
 * Uploads an Exterior Service image to Cloudinary under folder:
 * sylen-enquiries/exterior-services/
 */
export async function uploadExteriorServiceImageToCloudinary(
  buffer: Buffer,
  serviceId: string,
  options: {
    filename?: string
    publicId?: string
    tags?: string[]
  } = {}
): Promise<CloudinaryUploadResult> {
  const client = getCloudinaryClient()
  const folder = 'sylen-enquiries/exterior-services'
  const autoPublicId = `${serviceId}_${Date.now()}`

  return new Promise((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(
      {
        folder,
        public_id: options.publicId || autoPublicId,
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
        transformation: [
          { width: 2400, height: 1600, crop: 'limit', quality: 'auto:good', fetch_format: 'auto' },
        ],
        tags: ['sylen-enquiries', 'exterior-services', serviceId, ...(options.tags || [])],
        overwrite: true,
      },
      (error, result) => {
        if (error) {
          reject(new Error(`Cloudinary upload failed: ${error.message}`))
          return
        }
        if (!result) {
          reject(new Error('Cloudinary upload returned an empty result.'))
          return
        }

        resolve({
          public_id: result.public_id,
          secure_url: result.secure_url,
          format: result.format,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
        })
      }
    )

    uploadStream.end(buffer)
  })
}

/**
 * Safely deletes an Exterior Service asset from Cloudinary.
 * Security Boundary: Enforces that publicId starts with 'sylen-enquiries/exterior-services/' or 'sylen-designs/exterior-services/'
 */
export async function deleteExteriorServiceCloudinaryAsset(
  publicId: string
): Promise<{ result: string }> {
  if (!publicId || typeof publicId !== 'string') {
    throw new Error('Valid public_id is required for deletion.')
  }

  const isAllowed =
    publicId.startsWith('sylen-enquiries/exterior-services/') ||
    publicId.startsWith('sylen-designs/exterior-services/')

  if (!isAllowed) {
    throw new Error(
      `Security Violation: Cannot delete asset "${publicId}". Public ID must start with "sylen-enquiries/exterior-services/".`
    )
  }

  const client = getCloudinaryClient()
  const res = await client.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: 'image',
  })

  if (res.result !== 'ok' && res.result !== 'not found') {
    throw new Error(`Cloudinary asset deletion failed with status: ${res.result}`)
  }

  return res
}

