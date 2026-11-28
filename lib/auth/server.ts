import crypto from 'crypto'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import type { AdminRole, AdminUser } from '@/types'

export interface AuthContext {
  authenticated: boolean
  admin?: AdminUser
  error?: string
  status?: number
}

const PIN_SECRET = process.env.ADMIN_PIN || 'sylen_studio_pin_secret_key_2026'

/**
 * Creates a signed session token for PIN authentication
 */
export function createPinSessionToken(pin: string): string {
  const timestamp = Date.now().toString()
  const payload = `sylen-admin:${pin}:${timestamp}`
  const signature = crypto.createHmac('sha256', PIN_SECRET).update(payload).digest('hex')
  return `pin.${timestamp}.${signature}`
}

/**
 * Verifies a PIN session token
 */
export function verifyPinSessionToken(token: string): boolean {
  if (!token || !token.startsWith('pin.')) return false
  const parts = token.split('.')
  if (parts.length !== 3) return false

  const [, timestampStr, receivedSig] = parts
  const timestamp = parseInt(timestampStr, 10)
  if (isNaN(timestamp)) return false

  // Valid for 7 days
  const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
  if (Date.now() - timestamp > MAX_AGE_MS) return false

  const configuredPin = (process.env.ADMIN_PIN || '789123').trim()
  const payload = `sylen-admin:${configuredPin}:${timestampStr}`
  const expectedSig = crypto.createHmac('sha256', PIN_SECRET).update(payload).digest('hex')

  try {
    return crypto.timingSafeEqual(Buffer.from(receivedSig, 'hex'), Buffer.from(expectedSig, 'hex'))
  } catch {
    return false
  }
}

/**
 * Super Admin user profile returned for valid PIN sessions
 */
export function getPinAdminUser(): AdminUser {
  return {
    uid: 'sylen_pin_admin',
    email: (process.env.NEXT_PUBLIC_OFFICIAL_EMAIL || 'sylen@sdesign.co.in').trim(),
    fullName: 'Studio Administrator',
    role: 'Super Admin',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: new Date().toISOString(),
  }
}

/**
 * Validates request authorization header.
 * Supports both:
 * 1. 6-digit PIN HMAC session tokens (configured via ADMIN_PIN in .env)
 * 2. Firebase Auth ID tokens (if used)
 */
export async function authenticateAdminRequest(
  request: Request,
  requiredRoles: AdminRole[] = ['Super Admin', 'Admin', 'Manager']
): Promise<AuthContext> {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      authenticated: false,
      error: 'Missing or malformed Authorization header.',
      status: 401,
    }
  }

  const token = authHeader.split('Bearer ')[1]?.trim()
  if (!token) {
    return {
      authenticated: false,
      error: 'Empty authentication token.',
      status: 401,
    }
  }

  // 1. Check if token is a valid 6-digit PIN session token
  if (token.startsWith('pin.')) {
    if (verifyPinSessionToken(token)) {
      const pinAdmin = getPinAdminUser()
      if (!requiredRoles.includes(pinAdmin.role)) {
        return {
          authenticated: false,
          error: `Insufficient permissions. Requires: ${requiredRoles.join(' or ')}.`,
          status: 403,
        }
      }
      return {
        authenticated: true,
        admin: pinAdmin,
      }
    } else {
      return {
        authenticated: false,
        error: 'Invalid or expired 6-digit PIN session. Please enter the PIN again.',
        status: 401,
      }
    }
  }

  // 2. Fallback to Firebase Auth ID token verification if not a PIN token
  const adminAuth = getAdminAuth()
  const db = getAdminDb()

  if (!adminAuth || !db) {
    return {
      authenticated: false,
      error: 'Authentication system is not configured on the server.',
      status: 503,
    }
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token)
    const uid = decodedToken.uid

    const adminDoc = await db.collection('admins').doc(uid).get()
    if (!adminDoc.exists) {
      return {
        authenticated: false,
        error: 'No administrator profile found for this authenticated user.',
        status: 403,
      }
    }

    const adminData = adminDoc.data() as AdminUser
    if (!adminData.isActive) {
      return {
        authenticated: false,
        error: 'This administrator account has been deactivated.',
        status: 403,
      }
    }

    if (!requiredRoles.includes(adminData.role)) {
      return {
        authenticated: false,
        error: `Insufficient permissions. Requires: ${requiredRoles.join(' or ')}.`,
        status: 403,
      }
    }

    return {
      authenticated: true,
      admin: adminData,
    }
  } catch (error) {
    console.error('Admin token verification error:', error)
    return {
      authenticated: false,
      error: 'Invalid or expired authentication token. Please log in again.',
      status: 401,
    }
  }
}

/**
 * Creates an immutable audit log entry in Firestore
 */
export async function recordAuditLog(params: {
  adminUid: string
  adminEmail: string
  action: string
  collectionName: string
  documentId: string
  previousData?: Record<string, unknown> | null
  updatedData?: Record<string, unknown> | null
}) {
  const db = getAdminDb()
  if (!db) return

  try {
    await db.collection('auditLogs').add({
      ...params,
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    console.error('Failed to write audit log:', err)
  }
}
