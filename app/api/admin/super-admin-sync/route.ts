import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import {
  dispatchSuperAdminSyncEvent,
  listSuperAdminSyncOutbox,
  type NormalAdminSyncEventRecord,
} from '@/lib/integrations/super-admin-sync'

export const dynamic = 'force-dynamic'

const retrySchema = z.object({
  syncEventId: z.string().min(1).optional(),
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
    return NextResponse.json({ success: true, data: outbox })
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

    if (body.syncEventId) {
      const updated = await dispatchSuperAdminSyncEvent(db, body.syncEventId)
      return NextResponse.json({ success: true, data: { event: updated } })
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

    return NextResponse.json({
      success: true,
      data: { retriedCount: retried.length, events: retried },
    })
  } catch (err) {
    console.error('Failed to retry Super Admin sync outbox:', err)
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Retry failed.' },
      { status: 500 }
    )
  }
}
