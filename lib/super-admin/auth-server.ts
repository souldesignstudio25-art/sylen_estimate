if (typeof window !== 'undefined') {
  throw new Error('Super Admin server auth module cannot run on the client side.')
}

import crypto from 'crypto'
import type { Firestore } from 'firebase-admin/firestore'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import { hasSuperAdminPermission, isValidSuperAdminRole } from '@/lib/super-admin/rbac'
import type {
  SuperAdminAuditEntry,
  SuperAdminPermission,
  SuperAdminRole,
  SuperAdminUser,
} from '@/types/super-admin'

export const SUPER_ADMIN_SESSION_COOKIE = 'sylen_sa_session'
const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60 // 8 hours

export interface SuperAdminAuthContext {
  authenticated: boolean
  user: SuperAdminUser | null
  authMethod?: 'bearer_id_token' | 'session_cookie'
  error?: string
  status?: number
}

interface SessionPayload {
  uid: string
  email: string
  role: SuperAdminRole
  iat: number
  exp: number
  scope: 'super_admin'
}

function getSessionSecret(): string | null {
  const configured = process.env.SUPER_ADMIN_SESSION_SECRET?.trim()
  if (configured && configured.length >= 16) {
    return configured
  }

  // Derive an isolated domain-separated key from server-only Firebase credentials if available.
  // Intentionally distinct from ADMIN_PIN so normal admin PIN tokens can never forge a Super Admin cookie.
  const privateKey = process.env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
  if (privateKey) {
    return crypto
      .createHmac('sha256', 'sylen-super-admin-isolated-session-domain-v1')
      .update(privateKey)
      .digest('hex')
  }

  return null
}

export function createSuperAdminSessionToken(params: {
  uid: string
  email: string
  role: SuperAdminRole
}): string {
  const secret = getSessionSecret()
  if (!secret) {
    throw new Error('Super Admin session secret is not configured on the server.')
  }

  const now = Math.floor(Date.now() / 1000)
  const payload: SessionPayload = {
    uid: params.uid,
    email: params.email,
    role: params.role,
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS,
    scope: 'super_admin',
  }

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`sa.${encodedPayload}`)
    .digest('base64url')

  return `sa.${encodedPayload}.${sig}`
}

export function verifySuperAdminSessionToken(token: string): SessionPayload | null {
  if (!token || !token.startsWith('sa.')) return null
  const secret = getSessionSecret()
  if (!secret) return null

  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'sa') return null

  const [, encodedPayload, signature] = parts
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`sa.${encodedPayload}`)
    .digest('base64url')

  const sigBuf = Buffer.from(signature, 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload
    if (payload.scope !== 'super_admin') return null
    if (!payload.uid || !payload.email || !isValidSuperAdminRole(payload.role)) return null
    const now = Math.floor(Date.now() / 1000)
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null
    return payload
  } catch {
    return null
  }
}

export function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null
  const cookies = cookieHeader.split(';')
  for (const part of cookies) {
    const trimmed = part.trim()
    if (!trimmed.startsWith(`${name}=`)) continue
    return decodeURIComponent(trimmed.slice(name.length + 1))
  }
  return null
}

function isSameOriginMutation(request: Request): boolean {
  const method = request.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true
  }

  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false
  }

  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (origin && host) {
    try {
      const originUrl = new URL(origin)
      if (originUrl.host !== host) {
        return false
      }
    } catch {
      return false
    }
  }

  return true
}

export async function authenticateSuperAdminRequest(
  request: Request,
  requiredPermission?: SuperAdminPermission
): Promise<SuperAdminAuthContext> {
  const authHeader = request.headers.get('authorization') || ''
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  const sessionCookie = parseCookieValue(request.headers.get('cookie'), SUPER_ADMIN_SESSION_COOKIE)

  // Explicitly reject normal /admin PIN tokens with 403 Forbidden
  if (bearerToken.startsWith('pin.') || bearerToken === 'pin') {
    return {
      authenticated: false,
      user: null,
      status: 403,
      error: 'Normal Admin PIN sessions cannot access the Super Admin platform.',
    }
  }

  if (!bearerToken && !sessionCookie) {
    return {
      authenticated: false,
      user: null,
      status: 401,
      error: 'Super Admin authentication is required.',
    }
  }

  const adminAuth = getAdminAuth()
  const db = getAdminDb()
  if (!adminAuth || !db) {
    return {
      authenticated: false,
      user: null,
      status: 503,
      error: 'Authentication infrastructure is not initialized.',
    }
  }

  let uid: string | null = null
  let authMethod: 'bearer_id_token' | 'session_cookie' | undefined

  if (bearerToken) {
    try {
      const decoded = await adminAuth.verifyIdToken(bearerToken, true)
      uid = decoded.uid
      authMethod = 'bearer_id_token'
    } catch (error) {
      console.error('Super Admin ID token verification failed:', error)
      // Do not silently fall back to cookie if an explicit invalid Bearer token was presented
      return {
        authenticated: false,
        user: null,
        status: 401,
        error: 'Invalid or expired Super Admin credentials.',
      }
    }
  } else if (sessionCookie) {
    if (!isSameOriginMutation(request)) {
      return {
        authenticated: false,
        user: null,
        status: 403,
        error: 'Cross-origin Super Admin mutation blocked.',
      }
    }
    const payload = verifySuperAdminSessionToken(sessionCookie)
    if (!payload) {
      return {
        authenticated: false,
        user: null,
        status: 401,
        error: 'Invalid or expired Super Admin session.',
      }
    }
    uid = payload.uid
    authMethod = 'session_cookie'
  }

  if (!uid) {
    return {
      authenticated: false,
      user: null,
      status: 401,
      error: 'Unable to resolve Super Admin identity.',
    }
  }

  try {
    const userDoc = await db.collection('superAdminUsers').doc(uid).get()
    if (!userDoc.exists) {
      return {
        authenticated: false,
        user: null,
        status: 403,
        error: 'Forbidden: Account does not have Super Admin platform access.',
      }
    }

    const userData = userDoc.data() as SuperAdminUser
    if (!userData.isActive) {
      return {
        authenticated: false,
        user: null,
        status: 403,
        error: 'Forbidden: Super Admin platform access has been disabled.',
      }
    }

    if (!isValidSuperAdminRole(userData.role)) {
      return {
        authenticated: false,
        user: null,
        status: 403,
        error: 'Forbidden: Account holds an unrecognized Super Admin role.',
      }
    }

    if (requiredPermission && !hasSuperAdminPermission(userData.role, requiredPermission)) {
      return {
        authenticated: false,
        user: null,
        status: 403,
        error: `Forbidden: Role '${userData.role}' lacks permission '${requiredPermission}'.`,
      }
    }

    return {
      authenticated: true,
      user: userData,
      authMethod,
    }
  } catch (error) {
    console.error('Error checking Super Admin user record:', error)
    return {
      authenticated: false,
      user: null,
      status: 500,
      error: 'Internal error while verifying Super Admin authorization.',
    }
  }
}

export function extractRequestMetadata(request?: Request): {
  ipAddress?: string
  userAgent?: string
} {
  if (!request) return {}
  const forwarded = request.headers.get('x-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  const rawIp = forwarded ? forwarded.split(',')[0].trim() : realIp?.trim()
  const ua = request.headers.get('user-agent')?.slice(0, 180)
  return {
    ...(rawIp ? { ipAddress: rawIp } : {}),
    ...(ua ? { userAgent: ua } : {}),
  }
}

export async function recordSuperAdminAuditLog(params: {
  actorUid: string
  actorEmail: string
  actorRole?: SuperAdminRole
  action: string
  collectionName: string
  documentId: string
  previousData?: Record<string, unknown> | null
  updatedData?: Record<string, unknown> | null
  request?: Request
  db?: Firestore
}): Promise<void> {
  const db = params.db || getAdminDb()
  if (!db) return

  try {
    const meta = extractRequestMetadata(params.request)
    const docRef = db.collection('auditLogs').doc()
    const entry: Omit<SuperAdminAuditEntry, 'id'> = {
      adminUid: params.actorUid,
      adminEmail: params.actorEmail,
      actorRole: params.actorRole,
      scope: 'super_admin',
      action: params.action,
      collectionName: params.collectionName,
      documentId: params.documentId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      previousData: params.previousData ?? null,
      updatedData: params.updatedData ?? null,
      timestamp: new Date().toISOString(),
    }
    await docRef.set(entry)
  } catch (error) {
    console.error('Failed to record Super Admin audit log:', error)
  }
}

export function getBootstrapSecret(): string | null {
  const secret = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET?.trim()
  return secret && secret.length >= 12 ? secret : null
}

export function verifyBootstrapSecret(candidate: string): boolean {
  const configured = getBootstrapSecret()
  if (!configured || !candidate) return false
  const a = Buffer.from(configured, 'utf8')
  const b = Buffer.from(candidate.trim(), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function isBootstrapEligible(): Promise<{
  eligible: boolean
  secretConfigured: boolean
  existingSuperAdmins: number
  firebaseConfigured: boolean
}> {
  const db = getAdminDb()
  const adminAuth = getAdminAuth()
  const secretConfigured = getBootstrapSecret() !== null

  if (!db || !adminAuth) {
    return {
      eligible: false,
      secretConfigured,
      existingSuperAdmins: 0,
      firebaseConfigured: false,
    }
  }

  try {
    const snap = await db
      .collection('superAdminUsers')
      .where('role', '==', 'Super Admin')
      .limit(1)
      .get()
    return {
      eligible: snap.empty && secretConfigured,
      secretConfigured,
      existingSuperAdmins: snap.size,
      firebaseConfigured: true,
    }
  } catch (error) {
    console.error('Error checking bootstrap eligibility:', error)
    return {
      eligible: false,
      secretConfigured,
      existingSuperAdmins: 0,
      firebaseConfigured: true,
    }
  }
}

export const SUPER_ADMIN_SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_MAX_AGE_SECONDS,
}
