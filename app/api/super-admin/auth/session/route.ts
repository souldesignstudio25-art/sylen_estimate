import { NextResponse } from 'next/server'
import {
  authenticateSuperAdminRequest,
  createSuperAdminSessionToken,
  recordSuperAdminAuditLog,
  SUPER_ADMIN_SESSION_COOKIE,
  SUPER_ADMIN_SESSION_COOKIE_OPTIONS,
} from '@/lib/super-admin/auth-server'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import { getRolePermissions } from '@/lib/super-admin/rbac'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authResult = await authenticateSuperAdminRequest(request)
  if (!authResult.authenticated || !authResult.user) {
    return NextResponse.json(
      { success: false, error: authResult.error || 'Authentication failed.' },
      { status: authResult.status || 401 }
    )
  }

  const user = authResult.user
  const adminAuth = getAdminAuth()
  const db = getAdminDb()

  // Sync Firebase Custom Claims if Firebase Admin is configured
  if (adminAuth) {
    try {
      await adminAuth.setCustomUserClaims(user.uid, {
        superAdminAccess: true,
        superAdminRole: user.role,
      })
    } catch (claimErr) {
      console.warn('Could not sync Super Admin custom claims:', claimErr)
    }
  }

  const now = new Date().toISOString()
  if (db) {
    await db
      .collection('superAdminUsers')
      .doc(user.uid)
      .update({ lastLoginAt: now, updatedAt: now })
      .catch(() => {})
  }

  await recordSuperAdminAuditLog({
    actorUid: user.uid,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'SUPER_ADMIN_LOGIN',
    collectionName: 'superAdminUsers',
    documentId: user.uid,
    updatedData: { lastLoginAt: now, role: user.role },
    request,
  })

  const token = createSuperAdminSessionToken({
    uid: user.uid,
    email: user.email,
    role: user.role,
  })

  const response = NextResponse.json({
    success: true,
    user: { ...user, lastLoginAt: now },
    permissions: getRolePermissions(user.role),
  })

  response.cookies.set(SUPER_ADMIN_SESSION_COOKIE, token, SUPER_ADMIN_SESSION_COOKIE_OPTIONS)
  return response
}
