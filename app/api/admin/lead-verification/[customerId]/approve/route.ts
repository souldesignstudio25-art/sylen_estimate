import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { approveCustomerGroupForSuperAdmin } from '@/lib/crm/verification-gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { sanitizeOutboxEventForAdmin } from '@/lib/integrations/super-admin-sync'

export const dynamic = 'force-dynamic'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> }
) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status || 401 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database is not initialized.' },
      { status: 503 }
    )
  }

  const { customerId } = await params
  try {
    const result = await approveCustomerGroupForSuperAdmin(db, {
      customerId,
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
    })

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status || 400 }
      )
    }

    return NextResponse.json({
      success: true,
      alreadyApproved: result.alreadyApproved,
      syncedToSuperAdmin: result.syncSummary?.displayStatus === 'synchronized',
      data: result.customer,
      linkedEstimatesCount: result.linkedEstimatesCount,
      syncSummary: result.syncSummary || null,
      syncEvent: result.syncEvent ? sanitizeOutboxEventForAdmin(result.syncEvent) : null,
    })
  } catch (error) {
    console.error('Error approving customer group for Super Admin:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to approve customer group.' },
      { status: 500 }
    )
  }
}
