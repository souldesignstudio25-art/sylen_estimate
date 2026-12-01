import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { ensureLeadCrmForEstimate, recordLeadActivity } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'

export const dynamic = 'force-dynamic'

const activitySchema = z.object({
  type: z.enum(['note', 'call', 'whatsapp', 'email', 'meeting']),
  summary: z.string().trim().min(2, 'Summary is required.').max(240),
  details: z.string().trim().max(2500).optional(),
})

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'leads:write')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  const { id } = await params
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = activitySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    const estSnap = await db.collection('estimates').doc(id).get()
    if (!estSnap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    const estimate = estSnap.data() as EstimateRecord
    const crmContext = await ensureLeadCrmForEstimate(db, estimate)
    if (!crmContext) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Enquiry customer group is not approved for Super Admin CRM.',
        },
        { status: 403 }
      )
    }
    const { crm, customer } = crmContext

    if (
      !hasSuperAdminPermission(auth.user.role, 'leads:read_all') &&
      crm.assignedToUid !== auth.user.uid
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Lead not assigned to you.' },
        { status: 403 }
      )
    }

    const activity = await recordLeadActivity(db, {
      estimateId: id,
      customerId: customer.customerId,
      type: parsed.data.type,
      summary: parsed.data.summary,
      details: parsed.data.details,
      actorUid: auth.user.uid,
      actorName: auth.user.fullName,
      actorEmail: auth.user.email,
    })

    const now = new Date().toISOString()
    if (parsed.data.type !== 'note') {
      const crmUpdates: Record<string, unknown> = {
        lastContactedAt: now,
        updatedAt: now,
        updatedBy: auth.user.email,
      }
      if (!crm.firstResponseAt) {
        crmUpdates.firstResponseAt = now
        const createdMs = new Date(estimate.createdAt).getTime()
        if (!Number.isNaN(createdMs)) {
          crmUpdates.firstResponseMinutes = Math.max(
            1,
            Math.round((Date.now() - createdMs) / 60000)
          )
        }
      }
      await db.collection('leadManagement').doc(id).update(crmUpdates)
      await db
        .collection('estimates')
        .doc(id)
        .update({ contactStatus: 'Contacted', updatedAt: now })
    }

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_LOG_ACTIVITY',
      collectionName: 'leadActivities',
      documentId: activity.activityId,
      updatedData: {
        estimateId: id,
        type: activity.type,
        summary: activity.summary,
      },
      request,
    })

    return NextResponse.json({ success: true, data: activity }, { status: 201 })
  } catch (error) {
    console.error('Error recording lead activity:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to log lead activity.' },
      { status: 500 }
    )
  }
}
