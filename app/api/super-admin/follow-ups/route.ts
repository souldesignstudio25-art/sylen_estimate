import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import {
  ensureLeadCrmForEstimate,
  isCustomerApprovedForSuperAdmin,
  recordLeadActivity,
} from '@/lib/super-admin/crm-server'
import { enqueueAutomationEvent } from '@/lib/super-admin/n8n-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord, FollowUpTaskRecord, SuperAdminUser } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const createFollowUpSchema = z.object({
  estimateId: z.string().min(4),
  title: z.string().trim().min(2, 'Task title is required.').max(200),
  description: z.string().trim().max(1000).optional(),
  channel: z.enum(['Call', 'WhatsApp', 'Email', 'Meeting', 'Proposal', 'Internal']),
  priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
  dueAt: z.string().min(10, 'Valid due date/time is required.'),
  assignedToUid: z.string().optional(),
})

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'followups:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const url = new URL(request.url)
    const scope = url.searchParams.get('scope') || 'all' // today | upcoming | overdue | completed | mine | all
    const [snap, customersSnap, mgmtSnap] = await Promise.all([
      db.collection('followUpTasks').get(),
      db.collection('customers').get(),
      db.collection('leadManagement').get(),
    ])

    const removedLeadIds = new Set<string>()
    mgmtSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
      const m = doc.data()
      if (m.crmStatus === 'removed') {
        removedLeadIds.add(doc.id)
      }
    })

    const approvedCustomerIds = new Set<string>()
    const approvedEstimateIds = new Set<string>()
    customersSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
      const cust = doc.data() as CustomerRecord
      if (isCustomerApprovedForSuperAdmin(cust)) {
        approvedCustomerIds.add(cust.customerId)
        cust.linkedEstimateIds?.forEach((eid) => approvedEstimateIds.add(eid))
      }
    })

    let tasks = snap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as FollowUpTaskRecord)
      .filter((t) => {
        const isApproved =
          (t.customerId && approvedCustomerIds.has(t.customerId)) ||
          approvedEstimateIds.has(t.estimateId)
        if (!isApproved) return false
        // Exclude suppressed or removed-lead pending reminders from active queues, preserving completed history
        const isRemovedLead = removedLeadIds.has(t.estimateId) || t.suppressedByCrmRemoval
        if (isRemovedLead && t.status !== 'Completed') return false
        return true
      })
    const canReadAll = hasSuperAdminPermission(auth.user.role, 'leads:read_all')
    if (!canReadAll) {
      tasks = tasks.filter(
        (t) => t.assignedToUid === auth.user!.uid || t.createdByUid === auth.user!.uid
      )
    }

    const nowMs = Date.now()
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const todayEnd = new Date()
    todayEnd.setHours(23, 59, 59, 999)

    if (scope === 'mine') {
      tasks = tasks.filter((t) => t.assignedToUid === auth.user!.uid && t.status === 'Pending')
    } else if (scope === 'today') {
      tasks = tasks.filter((t) => {
        const ms = new Date(t.dueAt).getTime()
        return t.status === 'Pending' && ms >= todayStart.getTime() && ms <= todayEnd.getTime()
      })
    } else if (scope === 'overdue') {
      tasks = tasks.filter(
        (t) => t.status === 'Pending' && new Date(t.dueAt).getTime() < nowMs
      )
    } else if (scope === 'upcoming') {
      tasks = tasks.filter(
        (t) => t.status === 'Pending' && new Date(t.dueAt).getTime() > todayEnd.getTime()
      )
    } else if (scope === 'completed') {
      tasks = tasks.filter((t) => t.status === 'Completed')
    }

    tasks.sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())

    return NextResponse.json({
      success: true,
      data: tasks,
      counts: {
        total: tasks.length,
      },
    })
  } catch (error) {
    console.error('Error loading follow-up tasks:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load follow-up tasks.' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'followups:write')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const parsed = createFollowUpSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  const data = parsed.data
  if (Number.isNaN(new Date(data.dueAt).getTime())) {
    return NextResponse.json({ success: false, error: 'Invalid dueAt date string.' }, { status: 400 })
  }

  try {
    const estDoc = await db.collection('estimates').doc(data.estimateId).get()
    if (!estDoc.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    const estimate = estDoc.data() as EstimateRecord
    const crmContext = await ensureLeadCrmForEstimate(db, estimate)
    if (!crmContext) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Enquiry customer is not approved for Super Admin.' },
        { status: 403 }
      )
    }
    const { crm, customer } = crmContext
    if (crm.crmStatus === 'removed') {
      return NextResponse.json(
        {
          success: false,
          error: 'Cannot schedule active follow-up reminders on a lead removed from CRM.',
        },
        { status: 409 }
      )
    }

    if (
      !hasSuperAdminPermission(auth.user.role, 'leads:read_all') &&
      crm.assignedToUid !== auth.user.uid
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Cannot schedule tasks on unassigned leads.' },
        { status: 403 }
      )
    }

    let assignedToUid = auth.user.uid
    let assignedToName = auth.user.fullName
    if (data.assignedToUid && data.assignedToUid !== auth.user.uid) {
      if (!hasSuperAdminPermission(auth.user.role, 'leads:assign')) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Your role cannot assign tasks to others.' },
          { status: 403 }
        )
      }
      const assigneeSnap = await db.collection('superAdminUsers').doc(data.assignedToUid).get()
      if (!assigneeSnap.exists) {
        return NextResponse.json({ success: false, error: 'Assignee not found.' }, { status: 404 })
      }
      const assignee = assigneeSnap.data() as SuperAdminUser
      assignedToUid = assignee.uid
      assignedToName = assignee.fullName
    }

    const now = new Date().toISOString()
    const taskId = `tsk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
    const record: FollowUpTaskRecord = {
      taskId,
      estimateId: data.estimateId,
      customerId: customer.customerId,
      customerName: estimate.fullName,
      title: data.title,
      description: data.description,
      channel: data.channel,
      priority: data.priority,
      dueAt: new Date(data.dueAt).toISOString(),
      status: 'Pending',
      assignedToUid,
      assignedToName,
      createdByUid: auth.user.uid,
      createdByName: auth.user.fullName,
      createdAt: now,
      updatedAt: now,
    }

    await db.collection('followUpTasks').doc(taskId).set(record)

    // Keep leadManagement.nextFollowUpAt up to date if earlier or unset
    if (
      !crm.nextFollowUpAt ||
      new Date(record.dueAt).getTime() < new Date(crm.nextFollowUpAt).getTime()
    ) {
      await db
        .collection('leadManagement')
        .doc(data.estimateId)
        .update({ nextFollowUpAt: record.dueAt, updatedAt: now })
    }

    await recordLeadActivity(db, {
      estimateId: data.estimateId,
      customerId: customer.customerId,
      type: 'task_created',
      summary: `Follow-up scheduled: ${record.title} (${record.channel})`,
      details: `Due ${new Date(record.dueAt).toLocaleString('en-IN')} • Assigned to ${assignedToName}`,
      actorUid: auth.user.uid,
      actorName: auth.user.fullName,
      actorEmail: auth.user.email,
      metadata: { taskId, dueAt: record.dueAt },
    })

    await enqueueAutomationEvent({
      eventType: 'followup.due',
      entityType: 'followup',
      entityId: taskId,
      idempotencyKey: `followup.created:${taskId}`,
      payload: {
        taskId,
        estimateId: data.estimateId,
        customerName: estimate.fullName,
        title: record.title,
        channel: record.channel,
        dueAt: record.dueAt,
        assignedToName,
      },
    })

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_CREATE_FOLLOWUP',
      collectionName: 'followUpTasks',
      documentId: taskId,
      updatedData: { title: record.title, dueAt: record.dueAt, estimateId: record.estimateId },
      request,
    })

    return NextResponse.json({ success: true, data: record }, { status: 201 })
  } catch (error) {
    console.error('Error creating follow-up task:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create follow-up task.' },
      { status: 500 }
    )
  }
}
