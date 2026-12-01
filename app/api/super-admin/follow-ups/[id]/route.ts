import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { isCustomerApprovedForSuperAdmin, recordLeadActivity } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { CustomerRecord, FollowUpTaskRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const updateTaskSchema = z.object({
  status: z.enum(['Pending', 'Completed', 'Cancelled']).optional(),
  dueAt: z.string().min(10).optional(),
  title: z.string().trim().min(2).max(200).optional(),
  priority: z.enum(['High', 'Medium', 'Low']).optional(),
})

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'followups:write')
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
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const parsed = updateTaskSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    const ref = db.collection('followUpTasks').doc(id)
    const snap = await ref.get()
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Task not found.' }, { status: 404 })
    }

    const existing = snap.data() as FollowUpTaskRecord
    if (existing.customerId) {
      const custSnap = await db.collection('customers').doc(existing.customerId).get()
      if (!custSnap.exists || !isCustomerApprovedForSuperAdmin(custSnap.data() as CustomerRecord)) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Customer is not approved for Super Admin CRM.' },
          { status: 403 }
        )
      }
    }
    if (
      !hasSuperAdminPermission(auth.user.role, 'leads:read_all') &&
      existing.assignedToUid !== auth.user.uid
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Task is assigned to another team member.' },
        { status: 403 }
      )
    }

    const now = new Date().toISOString()
    const updates: Partial<FollowUpTaskRecord> = { updatedAt: now }
    if (parsed.data.title !== undefined) updates.title = parsed.data.title
    if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority
    if (parsed.data.dueAt !== undefined) updates.dueAt = new Date(parsed.data.dueAt).toISOString()
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status
      if (parsed.data.status === 'Completed') {
        updates.completedAt = now
        updates.completedByUid = auth.user.uid
      }
    }

    await ref.update(updates)

    if (parsed.data.status === 'Completed' && existing.status !== 'Completed') {
      await recordLeadActivity(db, {
        estimateId: existing.estimateId,
        customerId: existing.customerId,
        type: 'task_completed',
        summary: `Follow-up completed: ${existing.title}`,
        actorUid: auth.user.uid,
        actorName: auth.user.fullName,
        actorEmail: auth.user.email,
        metadata: { taskId: id },
      })
    }

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_FOLLOWUP',
      collectionName: 'followUpTasks',
      documentId: id,
      previousData: { status: existing.status, dueAt: existing.dueAt },
      updatedData: updates as Record<string, unknown>,
      request,
    })

    const updated = (await ref.get()).data()
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Error updating follow-up task:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update follow-up task.' },
      { status: 500 }
    )
  }
}
