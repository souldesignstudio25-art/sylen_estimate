import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import {
  ensureLeadCrmForEstimate,
  ensurePipelineStages,
  mapStageIdToLeadStatus,
  recordLeadActivity,
} from '@/lib/super-admin/crm-server'
import { enqueueAutomationEvent } from '@/lib/super-admin/n8n-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'
import type {
  FollowUpTaskRecord,
  LeadActivityRecord,
  LeadManagementRecord,
  SuperAdminUser,
} from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const leadPatchSchema = z.object({
  pipelineStageId: z.string().min(1).max(80).optional(),
  priority: z.enum(['Hot', 'Warm', 'Cold']).optional(),
  assignedToUid: z.string().nullable().optional(),
  nextFollowUpAt: z.string().nullable().optional(),
  contactChannel: z.enum(['WhatsApp', 'Email', 'Phone', 'In-Person']).optional(),
  lostReason: z.string().max(400).nullable().optional(),
  adminNotes: z.string().max(2000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  verifiedContractAmount: z.number().nonnegative().nullable().optional(),
  revenueVerified: z.boolean().optional(),
})

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'leads:read_assigned')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  const { id } = await params
  try {
    const estDoc = await db.collection('estimates').doc(id).get()
    if (!estDoc.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    const estimate = estDoc.data() as EstimateRecord
    if (estimate.isDeleted) {
      return NextResponse.json(
        {
          success: false,
          code: 'ENQUIRY_DELETED',
          error: 'This enquiry was deleted in the Admin Panel and archived.',
          deletedAt: estimate.deletedAt || null,
        },
        { status: 410 }
      )
    }
    const crmContext = await ensureLeadCrmForEstimate(db, estimate)
    if (!crmContext) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Enquiry belongs to a customer group pending or rejected in Lead Verification.',
        },
        { status: 403 }
      )
    }
    const { crm, customer } = crmContext

    const canReadAll = hasSuperAdminPermission(auth.user.role, 'leads:read_all')
    if (!canReadAll && crm.assignedToUid !== auth.user.uid) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: This lead is not assigned to your account.' },
        { status: 403 }
      )
    }

    const [activitiesSnap, tasksSnap, stages, siblingMgmtSnap] = await Promise.all([
      db.collection('leadActivities').where('estimateId', '==', id).get(),
      db.collection('followUpTasks').where('estimateId', '==', id).get(),
      ensurePipelineStages(db),
      db.collection('leadManagement').where('customerId', '==', customer.customerId).get(),
    ])

    const activities = activitiesSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as LeadActivityRecord)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    const tasks = tasksSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as FollowUpTaskRecord)
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())

    const siblingIds = siblingMgmtSnap.docs
      .map((d: QueryDocumentSnapshot) => d.id)
      .filter((sibId) => sibId !== id)

    const relatedEnquiries: EstimateRecord[] = []
    for (const sibId of siblingIds.slice(0, 15)) {
      const sDoc = await db.collection('estimates').doc(sibId).get()
      if (sDoc.exists) {
        const sData = sDoc.data() as EstimateRecord
        if (!sData.isDeleted) relatedEnquiries.push(sData)
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        estimate,
        crm,
        customer,
        activities,
        tasks,
        stages,
        relatedEnquiries,
      },
    })
  } catch (error) {
    console.error('Error getting Super Admin lead detail:', error)
    return NextResponse.json({ success: false, error: 'Failed to load lead profile.' }, { status: 500 })
  }
}

export async function PATCH(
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

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Malformed JSON body.' }, { status: 400 })
  }

  const parsed = leadPatchSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid lead update payload.' },
      { status: 400 }
    )
  }

  const body = parsed.data
  try {
    const estRef = db.collection('estimates').doc(id)
    const estSnap = await estRef.get()
    if (!estSnap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    const estimate = estSnap.data() as EstimateRecord
    if (estimate.isDeleted) {
      return NextResponse.json(
        {
          success: false,
          code: 'ENQUIRY_DELETED',
          error: 'Deleted enquiries cannot be modified in active Super Admin CRM.',
        },
        { status: 410 }
      )
    }
    const crmContext = await ensureLeadCrmForEstimate(db, estimate)
    if (!crmContext) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Enquiry belongs to a customer group that is not approved for Super Admin CRM.',
        },
        { status: 403 }
      )
    }
    const { crm, customer } = crmContext

    const canReadAll = hasSuperAdminPermission(auth.user.role, 'leads:read_all')
    if (!canReadAll && crm.assignedToUid !== auth.user.uid) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Only leads assigned to you can be modified.' },
        { status: 403 }
      )
    }

    if (crm.crmStatus === 'removed') {
      return NextResponse.json(
        {
          success: false,
          code: 'CRM_LEAD_REMOVED',
          error:
            'This lead was removed from active CRM management. Restore it to CRM before updating pipeline stage or assigning team members.',
        },
        { status: 409 }
      )
    }

    if (body.assignedToUid !== undefined && !hasSuperAdminPermission(auth.user.role, 'leads:assign')) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Your role cannot reassign leads.' },
        { status: 403 }
      )
    }

    if (
      (body.verifiedContractAmount !== undefined || body.revenueVerified !== undefined) &&
      !hasSuperAdminPermission(auth.user.role, 'analytics:read')
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Your role cannot update verified revenue records.' },
        { status: 403 }
      )
    }

    const now = new Date().toISOString()
    const stages = await ensurePipelineStages(db)
    const crmUpdates: Partial<LeadManagementRecord> = {
      updatedAt: now,
      updatedBy: auth.user.email,
    }
    const estUpdates: Record<string, unknown> = {
      updatedAt: now,
    }

    let stageChangedFrom: string | null = null
    let stageChangedTo: string | null = null
    let targetStageTerminal: 'none' | 'won' | 'lost' = 'none'

    if (body.pipelineStageId && body.pipelineStageId !== crm.pipelineStageId) {
      const targetStage = stages.find((s) => s.id === body.pipelineStageId)
      if (!targetStage) {
        return NextResponse.json(
          { success: false, error: 'Selected pipeline stage does not exist.' },
          { status: 400 }
        )
      }
      stageChangedFrom = crm.pipelineStageName
      stageChangedTo = targetStage.name
      targetStageTerminal = targetStage.terminalType
      crmUpdates.pipelineStageId = targetStage.id
      crmUpdates.pipelineStageName = targetStage.name
      estUpdates.leadStatus = mapStageIdToLeadStatus(targetStage.id)

      if (!crm.firstResponseAt && targetStage.id !== 'new-lead') {
        crmUpdates.firstResponseAt = now
        const createdMs = new Date(estimate.createdAt).getTime()
        if (!Number.isNaN(createdMs)) {
          crmUpdates.firstResponseMinutes = Math.max(1, Math.round((Date.now() - createdMs) / 60000))
        }
        estUpdates.contactStatus = 'Contacted'
      }

      if (targetStage.terminalType === 'won') {
        crmUpdates.wonAt = now
      }
    }

    if (body.priority !== undefined) {
      crmUpdates.priority = body.priority
    }
    if (body.nextFollowUpAt !== undefined) {
      crmUpdates.nextFollowUpAt = body.nextFollowUpAt ?? undefined
    }
    if (body.contactChannel !== undefined) {
      crmUpdates.contactChannel = body.contactChannel
      crmUpdates.lastContactedAt = now
      estUpdates.contactStatus = 'Contacted'
    }
    if (body.lostReason !== undefined) {
      crmUpdates.lostReason = body.lostReason ?? undefined
    }
    if (body.tags !== undefined) {
      crmUpdates.tags = body.tags
    }
    if (body.adminNotes !== undefined) {
      estUpdates.adminNotes = body.adminNotes
    }

    let assigneeChanged = false
    if (body.assignedToUid !== undefined) {
      assigneeChanged = body.assignedToUid !== (crm.assignedToUid ?? null)
      if (body.assignedToUid === null || body.assignedToUid === '') {
        crmUpdates.assignedToUid = undefined
        crmUpdates.assignedToName = undefined
        crmUpdates.assignedToEmail = undefined
        estUpdates.assignedTo = ''
      } else {
        const memberDoc = await db.collection('superAdminUsers').doc(body.assignedToUid).get()
        if (!memberDoc.exists) {
          return NextResponse.json(
            { success: false, error: 'Selected assignee is not in Super Admin team.' },
            { status: 400 }
          )
        }
        const member = memberDoc.data() as SuperAdminUser
        if (!member.isActive) {
          return NextResponse.json(
            { success: false, error: 'Cannot assign lead to a disabled team member.' },
            { status: 400 }
          )
        }
        crmUpdates.assignedToUid = member.uid
        crmUpdates.assignedToName = member.fullName
        crmUpdates.assignedToEmail = member.email
        estUpdates.assignedTo = member.fullName
      }
    }

    if (body.verifiedContractAmount !== undefined) {
      if (!hasSuperAdminPermission(auth.user.role, 'settings:manage') && auth.user.role !== 'Business Manager') {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Only Super Admin or Business Manager can record verified revenue.' },
          { status: 403 }
        )
      }
      crmUpdates.verifiedContractAmount = body.verifiedContractAmount
      crmUpdates.revenueVerified =
        body.revenueVerified !== undefined
          ? body.revenueVerified
          : body.verifiedContractAmount !== null && body.verifiedContractAmount > 0
    } else if (body.revenueVerified !== undefined) {
      if (!hasSuperAdminPermission(auth.user.role, 'settings:manage') && auth.user.role !== 'Business Manager') {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Only Super Admin or Business Manager can verify revenue.' },
          { status: 403 }
        )
      }
      crmUpdates.revenueVerified = body.revenueVerified
    }

    const cleanCrmUpdates = Object.fromEntries(
      Object.entries(crmUpdates).filter(([, v]) => v !== undefined)
    )
    const cleanEstUpdates = Object.fromEntries(
      Object.entries(estUpdates).filter(([, v]) => v !== undefined)
    )

    await Promise.all([
      db.collection('leadManagement').doc(id).update(cleanCrmUpdates),
      estRef.update(cleanEstUpdates),
    ])

    // Recompute verified revenue or converted/active count on customer when stage or verified contract changes
    if (stageChangedTo || body.verifiedContractAmount !== undefined || body.revenueVerified !== undefined) {
      const custLeadsSnap = await db
        .collection('leadManagement')
        .where('customerId', '==', customer.customerId)
        .get()
      let convertedCount = 0
      let activeCount = 0
      let verifiedRevenueSum = 0
      let hasVerifiedRevenue = false
      custLeadsSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
        const d = doc.data() as LeadManagementRecord
        if (d.pipelineStageId === 'converted') convertedCount++
        else if (d.pipelineStageId !== 'lost') activeCount++
        if (d.revenueVerified && typeof d.verifiedContractAmount === 'number') {
          verifiedRevenueSum += d.verifiedContractAmount
          hasVerifiedRevenue = true
        }
      })
      await db
        .collection('customers')
        .doc(customer.customerId)
        .update({
          convertedEnquiries: convertedCount,
          activeEnquiries: activeCount,
          verifiedRevenueAmount: hasVerifiedRevenue ? verifiedRevenueSum : null,
          updatedAt: now,
        })
    }

    if (stageChangedTo) {
      await recordLeadActivity(db, {
        estimateId: id,
        customerId: customer.customerId,
        type: 'stage_change',
        summary: `Stage moved from ${stageChangedFrom} to ${stageChangedTo}`,
        details: body.lostReason ? `Reason: ${body.lostReason}` : undefined,
        actorUid: auth.user.uid,
        actorName: auth.user.fullName,
        actorEmail: auth.user.email,
        metadata: { from: stageChangedFrom, to: stageChangedTo, stageId: crmUpdates.pipelineStageId },
      })

      await enqueueAutomationEvent({
        eventType:
          targetStageTerminal === 'won'
            ? 'lead.converted'
            : targetStageTerminal === 'lost'
              ? 'lead.lost'
              : 'lead.stage_changed',
        entityType: 'lead',
        entityId: id,
        dispatchImmediately: true,
        payload: {
          estimateId: id,
          customerId: customer.customerId,
          fullName: estimate.fullName,
          fromStage: stageChangedFrom,
          toStage: stageChangedTo,
          stageId: crmUpdates.pipelineStageId,
          lostReason: body.lostReason || null,
          actorEmail: auth.user.email,
        },
      })
    }

    if (assigneeChanged) {
      await recordLeadActivity(db, {
        estimateId: id,
        customerId: customer.customerId,
        type: 'assignment',
        summary: crmUpdates.assignedToName
          ? `Lead assigned to ${crmUpdates.assignedToName}`
          : 'Lead unassigned',
        actorUid: auth.user.uid,
        actorName: auth.user.fullName,
        actorEmail: auth.user.email,
        metadata: {
          assignedToUid: crmUpdates.assignedToUid || null,
          assignedToName: crmUpdates.assignedToName || null,
        },
      })

      await enqueueAutomationEvent({
        eventType: 'lead.assigned',
        entityType: 'lead',
        entityId: id,
        dispatchImmediately: true,
        payload: {
          estimateId: id,
          fullName: estimate.fullName,
          assignedToUid: crmUpdates.assignedToUid || null,
          assignedToEmail: crmUpdates.assignedToEmail || null,
          assignedToName: crmUpdates.assignedToName || null,
        },
      })
    }

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_LEAD',
      collectionName: 'leadManagement',
      documentId: id,
      previousData: {
        pipelineStageId: crm.pipelineStageId,
        priority: crm.priority,
        assignedToUid: crm.assignedToUid || null,
      },
      updatedData: cleanCrmUpdates,
      request,
    })

    const updatedCrm = (await db.collection('leadManagement').doc(id).get()).data()
    const updatedEst = (await estRef.get()).data()

    return NextResponse.json({
      success: true,
      data: { estimate: updatedEst, crm: updatedCrm },
    })
  } catch (error) {
    console.error('Error updating Super Admin lead:', error)
    return NextResponse.json({ success: false, error: 'Failed to update lead.' }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'leads:delete')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  const { id } = await params
  try {
    const estRef = db.collection('estimates').doc(id)
    const snap = await estRef.get()
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    const now = new Date().toISOString()
    await estRef.update({ isDeleted: true, deletedAt: now, updatedAt: now })
    await db
      .collection('leadManagement')
      .doc(id)
      .update({ isArchived: true, updatedAt: now, updatedBy: auth.user.email })
      .catch(() => {})

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_SOFT_DELETE_LEAD',
      collectionName: 'estimates',
      documentId: id,
      updatedData: { isDeleted: true, deletedAt: now },
      request,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error archiving lead:', error)
    return NextResponse.json({ success: false, error: 'Failed to archive lead.' }, { status: 500 })
  }
}
