import { NextResponse } from 'next/server'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
  SUPER_ADMIN_SESSION_COOKIE,
} from '@/lib/super-admin/auth-server'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authResult = await authenticateSuperAdminRequest(request).catch(() => null)
  if (authResult?.authenticated && authResult.user) {
    await recordSuperAdminAuditLog({
      actorUid: authResult.user.uid,
      actorEmail: authResult.user.email,
      actorRole: authResult.user.role,
      action: 'SUPER_ADMIN_LOGOUT',
      collectionName: 'superAdminUsers',
      documentId: authResult.user.uid,
      request,
    })
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(SUPER_ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return response
}
