import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { removeLeadsFromCrm, restoreLeadsToCrm } from '@/lib/super-admin/crm-removal'
import { getAdminDb } from '@/lib/firebase/admin'

export const dynamic = 'force-dynamic'

const crmStatusActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('remove'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('restore'),
    restoreStageId: z.string().trim().max(80).optional(),
  }),
])

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = crmStatusActionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    if (parsed.data.action === 'remove') {
      const result = await removeLeadsFromCrm(db, {
        estimateIds: [id],
        actor: auth.user,
        reason: parsed.data.reason,
        request,
      })
      if (result.failedCount > 0 && result.succeededCount === 0 && result.skippedCount === 0) {
        const msg = result.failures[0]?.reason || 'Could not remove lead.'
        return NextResponse.json(
          { success: false, error: msg, data: result },
          { status: msg.startsWith('Forbidden') ? 403 : 400 }
        )
      }
      return NextResponse.json({ success: true, data: result })
    }

    const result = await restoreLeadsToCrm(db, {
      estimateIds: [id],
      actor: auth.user,
      restoreStageId: parsed.data.restoreStageId,
      request,
    })
    if (result.failedCount > 0 && result.succeededCount === 0 && result.skippedCount === 0) {
      const msg = result.failures[0]?.reason || 'Could not restore lead.'
      return NextResponse.json(
        { success: false, error: msg, data: result },
        { status: msg.startsWith('Forbidden') ? 403 : 400 }
      )
    }
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('Error updating lead CRM status:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update lead CRM status.' },
      { status: 500 }
    )
  }
}
