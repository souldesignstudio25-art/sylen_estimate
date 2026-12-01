import { NextResponse } from 'next/server'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { getRolePermissions } from '@/lib/super-admin/rbac'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authResult = await authenticateSuperAdminRequest(request)
  if (!authResult.authenticated || !authResult.user) {
    return NextResponse.json(
      { authenticated: false, error: authResult.error },
      { status: authResult.status || 401 }
    )
  }

  return NextResponse.json({
    authenticated: true,
    user: authResult.user,
    permissions: getRolePermissions(authResult.user.role),
    authMethod: authResult.authMethod,
  })
}
