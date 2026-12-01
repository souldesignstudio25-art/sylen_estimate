import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { approveCustomerGroupForSuperAdmin } from '@/lib/crm/verification-gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import {
  dispatchSuperAdminSyncEvent,
  listSuperAdminSyncOutbox,
  sanitizeOutboxEventForAdmin,
  sanitizeSyncError,
  type NormalAdminSyncEventRecord,
} from '@/lib/integrations/super-admin-sync'

export const dynamic = 'force-dynamic'

const retrySchema = z.object({
  syncEventId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  retryAllPending: z.boolean().optional(),
})

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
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

  try {
    const outbox = await listSuperAdminSyncOutbox(db, 60)
    return NextResponse.json({
      success: true,
      data: {
        config: outbox.config,
        events: outbox.events.map(sanitizeOutboxEventForAdmin),
      },
    })
  } catch (err) {
    console.error('Failed to read Super Admin sync outbox:', err)
    return NextResponse.json(
      { success: false, error: 'Failed to inspect Super Admin sync queue.' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status || 401 }
    )
  }

  if (auth.admin.role !== 'Super Admin' && auth.admin.role !== 'Admin') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Only Admin or Super Admin roles can dispatch retries.' },
      { status: 403 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database is not initialized.' },
      { status: 503 }
    )
  }

  try {
    const body = retrySchema.parse(await request.json().catch(() => ({})))

    if (body.customerId) {
      const result = await approveCustomerGroupForSuperAdmin(db, {
        customerId: body.customerId,
        adminUid: auth.admin.uid,
        adminEmail: auth.admin.email,
      })
      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Customer sync retry failed.' },
          { status: result.status || 400 }
        )
      }
      return NextResponse.json({
        success: true,
        syncedToSuperAdmin: result.syncSummary?.displayStatus === 'synchronized',
        data: {
          customer: result.customer,
          syncSummary: result.syncSummary || null,
          event: result.syncEvent ? sanitizeOutboxEventForAdmin(result.syncEvent) : null,
        },
      })
    }

    if (body.syncEventId) {
      const updated = await dispatchSuperAdminSyncEvent(db, body.syncEventId)
      return NextResponse.json({
        success: true,
        syncedToSuperAdmin: updated.status === 'synchronized',
        data: { event: sanitizeOutboxEventForAdmin(updated) },
      })
    }

    const outbox = await listSuperAdminSyncOutbox(db, 100)
    const retried: NormalAdminSyncEventRecord[] = []
    for (const ev of outbox.events) {
      if (
        ev.status === 'pending' ||
        ev.status === 'retry_scheduled' ||
        ev.status === 'failed' ||
        ev.status === 'skipped_unconfigured'
      ) {
        retried.push(await dispatchSuperAdminSyncEvent(db, ev.syncEventId))
      }
    }

    const synchronizedCount = retried.filter((e) => e.status === 'synchronized').length
    const failedCount = retried.filter((e) => e.status !== 'synchronized').length

    return NextResponse.json({
      success: true,
      data: {
        retriedCount: retried.length,
        synchronizedCount,
        failedCount,
        events: retried.map(sanitizeOutboxEventForAdmin),
      },
    })
  } catch (err) {
    console.error('Failed to retry Super Admin sync outbox:', err)
    return NextResponse.json(
      {
        success: false,
        error:
          (err instanceof Error ? sanitizeSyncError(err.message) : null) || 'Retry failed.',
      },
      { status: 500 }
    )
  }
}
