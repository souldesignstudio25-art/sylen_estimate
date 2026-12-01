import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { removeLeadsFromCrm, restoreLeadsToCrm } from '@/lib/super-admin/crm-removal'
import { getAdminDb } from '@/lib/firebase/admin'

export const dynamic = 'force-dynamic'

const bulkCrmSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('remove'),
    estimateIds: z
      .array(z.string().trim().min(3).max(120))
      .min(1, 'Select at least one lead to remove.')
      .max(500, 'Maximum 500 leads per bulk operation.'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('restore'),
    estimateIds: z
      .array(z.string().trim().min(3).max(120))
      .min(1, 'Select at least one removed lead to restore.')
      .max(500),
    restoreStageId: z.string().trim().max(80).optional(),
  }),
])

export async function POST(request: Request) {
  const auth = await authenticateSuperAdminRequest(request)
  if (!auth.authenticated || !auth.user) {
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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = bulkCrmSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    if (parsed.data.action === 'remove') {
      const result = await removeLeadsFromCrm(db, {
        estimateIds: parsed.data.estimateIds,
        actor: auth.user,
        reason: parsed.data.reason,
        request,
      })
      if (result.succeededCount === 0 && result.skippedCount === 0 && result.failedCount > 0) {
        const isForbidden = result.failures.some((f) => f.reason.startsWith('Forbidden'))
        return NextResponse.json(
          { success: false, error: result.failures[0]?.reason, data: result },
          { status: isForbidden ? 403 : 400 }
        )
      }
      return NextResponse.json({ success: true, data: result })
    }

    const result = await restoreLeadsToCrm(db, {
      estimateIds: parsed.data.estimateIds,
      actor: auth.user,
      restoreStageId: parsed.data.restoreStageId,
      request,
    })
    if (result.succeededCount === 0 && result.skippedCount === 0 && result.failedCount > 0) {
      const isForbidden = result.failures.some((f) => f.reason.startsWith('Forbidden'))
      return NextResponse.json(
        { success: false, error: result.failures[0]?.reason, data: result },
        { status: isForbidden ? 403 : 400 }
      )
    }
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('Error processing bulk CRM action:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process bulk CRM action.' },
      { status: 500 }
    )
  }
}
