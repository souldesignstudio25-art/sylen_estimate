import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { isCustomerApprovedForSuperAdmin } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'
import type {
  CustomerRecord,
  FollowUpTaskRecord,
  LeadActivityRecord,
  LeadManagementRecord,
} from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const patchCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  notes: z.string().max(2500).optional(),
  mergeFromCustomerId: z.string().min(4).optional(),
})

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'customers:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  const { id } = await params
  try {
    const custSnap = await db.collection('customers').doc(id).get()
    if (!custSnap.exists) {
      return NextResponse.json({ success: false, error: 'Customer not found.' }, { status: 404 })
    }

    const customer = custSnap.data() as CustomerRecord
    if (!isCustomerApprovedForSuperAdmin(customer)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Customer group has not been verified and approved by Normal Admin.',
        },
        { status: 403 }
      )
    }
    const [mgmtSnap, activitiesSnap, tasksSnap] = await Promise.all([
      db.collection('leadManagement').where('customerId', '==', id).get(),
      db.collection('leadActivities').where('customerId', '==', id).get(),
      db.collection('followUpTasks').where('customerId', '==', id).get(),
    ])

    const crmRecords = mgmtSnap.docs.map((d: QueryDocumentSnapshot) => d.data() as LeadManagementRecord)
    if (
      !hasSuperAdminPermission(auth.user.role, 'leads:read_all') &&
      customer.leadOwnerUid !== auth.user.uid &&
      !crmRecords.some((m) => m.assignedToUid === auth.user!.uid)
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Customer is not assigned to you.' },
        { status: 403 }
      )
    }

    const enquiries: Array<{ estimate: EstimateRecord; crm: LeadManagementRecord }> = []
    const seenEstimateIds = new Set<string>()
    for (const crm of crmRecords) {
      const estSnap = await db.collection('estimates').doc(crm.estimateId).get()
      if (estSnap.exists) {
        const est = estSnap.data() as EstimateRecord
        if (!est.isDeleted) {
          seenEstimateIds.add(est.estimateId)
          enquiries.push({ estimate: est, crm })
        }
      }
    }

    // Ensure every linked estimate on the approved customer appears inside the customer dossier
    for (const linkedId of customer.linkedEstimateIds || []) {
      if (seenEstimateIds.has(linkedId)) continue
      const estSnap = await db.collection('estimates').doc(linkedId).get()
      if (estSnap.exists) {
        const est = estSnap.data() as EstimateRecord
        if (!est.isDeleted) {
          const fallbackCrm: LeadManagementRecord = {
            estimateId: est.estimateId,
            customerId: customer.customerId,
            pipelineStageId: 'new-lead',
            pipelineStageName: 'New Enquiry',
            priority: 'Warm',
            tags: [est.projectCategory === 'exterior' ? 'Architecture' : 'Interior'],
            source: est.source,
            verifiedContractAmount: null,
            revenueVerified: false,
            createdAt: est.createdAt,
            updatedAt: est.updatedAt || est.createdAt,
          }
          enquiries.push({ estimate: est, crm: fallbackCrm })
        }
      }
    }

    enquiries.sort(
      (a, b) => new Date(b.estimate.createdAt).getTime() - new Date(a.estimate.createdAt).getTime()
    )

    const activities = activitiesSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as LeadActivityRecord)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    const tasks = tasksSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as FollowUpTaskRecord)
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())

    return NextResponse.json({
      success: true,
      data: {
        customer,
        enquiries,
        activities,
        tasks,
      },
    })
  } catch (error) {
    console.error('Error loading customer detail:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load customer detail.' },
      { status: 500 }
    )
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'customers:write')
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
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = patchCustomerSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    const targetRef = db.collection('customers').doc(id)
    const targetSnap = await targetRef.get()
    if (!targetSnap.exists) {
      return NextResponse.json({ success: false, error: 'Customer not found.' }, { status: 404 })
    }

    const target = targetSnap.data() as CustomerRecord
    if (!isCustomerApprovedForSuperAdmin(target)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Customer is not approved for Super Admin CRM.' },
        { status: 403 }
      )
    }
    const now = new Date().toISOString()

    if (parsed.data.mergeFromCustomerId) {
      if (!hasSuperAdminPermission(auth.user.role, 'customers:merge')) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Your role cannot merge customers.' },
          { status: 403 }
        )
      }
      if (parsed.data.mergeFromCustomerId === id) {
        return NextResponse.json(
          { success: false, error: 'Cannot merge a customer record into itself.' },
          { status: 400 }
        )
      }

      const sourceRef = db.collection('customers').doc(parsed.data.mergeFromCustomerId)
      const sourceSnap = await sourceRef.get()
      if (!sourceSnap.exists) {
        return NextResponse.json(
          { success: false, error: 'Duplicate source customer not found.' },
          { status: 404 }
        )
      }

      const source = sourceSnap.data() as CustomerRecord
      if (!isCustomerApprovedForSuperAdmin(source)) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Only approved customer records can be merged here.' },
          { status: 403 }
        )
      }
      const [srcLeads, srcActs, srcTasks] = await Promise.all([
        db.collection('leadManagement').where('customerId', '==', source.customerId).get(),
        db.collection('leadActivities').where('customerId', '==', source.customerId).get(),
        db.collection('followUpTasks').where('customerId', '==', source.customerId).get(),
      ])

      const batch = db.batch()
      srcLeads.docs.forEach((d) => batch.update(d.ref, { customerId: id, updatedAt: now }))
      srcActs.docs.forEach((d) => batch.update(d.ref, { customerId: id }))
      srcTasks.docs.forEach((d) => batch.update(d.ref, { customerId: id, updatedAt: now }))

      const mergedPhones = Array.from(
        new Set([
          ...(target.additionalPhones || []),
          ...(source.additionalPhones || []),
          ...(source.primaryPhone && source.primaryPhone !== target.primaryPhone
            ? [source.primaryPhone]
            : []),
        ])
      )
      const mergedEmails = Array.from(
        new Set([
          ...(target.additionalEmails || []),
          ...(source.additionalEmails || []),
          ...(source.primaryEmail && source.primaryEmail !== target.primaryEmail
            ? [source.primaryEmail]
            : []),
        ])
      )

      batch.update(targetRef, {
        additionalPhones: mergedPhones,
        additionalEmails: mergedEmails,
        totalEnquiries: (target.totalEnquiries || 0) + (source.totalEnquiries || 0),
        activeEnquiries: (target.activeEnquiries || 0) + (source.activeEnquiries || 0),
        convertedEnquiries: (target.convertedEnquiries || 0) + (source.convertedEnquiries || 0),
        totalEstimatedMin: (target.totalEstimatedMin || 0) + (source.totalEstimatedMin || 0),
        totalEstimatedMax: (target.totalEstimatedMax || 0) + (source.totalEstimatedMax || 0),
        duplicateCandidateIds: (target.duplicateCandidateIds || []).filter(
          (cid) => cid !== source.customerId
        ),
        updatedAt: now,
      })

      batch.update(sourceRef, {
        mergedIntoCustomerId: id,
        updatedAt: now,
      })

      await batch.commit()

      await recordSuperAdminAuditLog({
        actorUid: auth.user.uid,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'SUPER_ADMIN_MERGE_CUSTOMERS',
        collectionName: 'customers',
        documentId: id,
        previousData: { mergedSourceId: source.customerId },
        updatedData: { targetCustomerId: id },
        request,
      })

      const mergedDoc = (await targetRef.get()).data()
      return NextResponse.json({ success: true, data: mergedDoc })
    }

    const updates: Record<string, unknown> = { updatedAt: now }
    if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName
    if (parsed.data.tags !== undefined) updates.tags = parsed.data.tags
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes

    await targetRef.update(updates)
    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_CUSTOMER',
      collectionName: 'customers',
      documentId: id,
      updatedData: updates,
      request,
    })

    const updated = (await targetRef.get()).data()
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Error updating customer:', error)
    return NextResponse.json({ success: false, error: 'Failed to update customer.' }, { status: 500 })
  }
}
