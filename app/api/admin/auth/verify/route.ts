import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  return NextResponse.json({
    success: true,
    data: auth.admin,
  })
}
