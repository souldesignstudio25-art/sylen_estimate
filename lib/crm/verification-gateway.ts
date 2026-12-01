if (typeof window !== 'undefined') {
  throw new Error('Verification gateway server module cannot execute on the client side.')
}

import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  buildCustomerIdFromEstimate,
  findOrCreateCustomerForEstimate,
  formatEnquiryCategoryLabel,
  isCustomerApprovedForSuperAdmin,
  provisionCrmForApprovedEstimate,
  recordLeadActivity,
} from '@/lib/super-admin/crm-server'
import { enqueueAutomationEvent } from '@/lib/super-admin/n8n-server'
import {
  buildCustomerSyncSummary,
  queueCustomerApprovedSync,
  sanitizeSyncError,
  type CustomerSyncSummary,
  type NormalAdminSyncEventRecord,
} from '@/lib/integrations/super-admin-sync'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord } from '@/types/super-admin'

export interface VerificationSummaryStats {
  totalUniqueLeads: number
  pendingVerification: number
  verifiedLeads: number
  rejectedLeads: number
  approvedForSuperAdmin: number
  totalEnquiries: number
  deletedCount?: number
}

export async function recordVerificationAudit(
  db: Firestore,
  params: {
    adminUid: string
    adminEmail: string
    action: string
    customerId: string
    previousData?: Record<string, unknown> | null
    updatedData?: Record<string, unknown> | null
  }
): Promise<void> {
  try {
    await db
      .collection('auditLogs')
      .doc()
      .set({
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        scope: 'admin',
        action: params.action,
        collectionName: 'customers',
        documentId: params.customerId,
        previousData: params.previousData ?? null,
        updatedData: params.updatedData ?? null,
        timestamp: new Date().toISOString(),
      })
  } catch (error) {
    console.error('Error recording verification audit log:', error)
  }
}

/**
 * Non-destructive grouping/backfill across real `estimates` in Firestore.
 * Groups unlinked estimates by normalized mobile number into `customers` with
 * `verificationStatus: 'pending'` and `superAdminApprovalStatus: 'not_approved'`.
 * Never auto-approves historical enquiries and never deletes or modifies existing `estimates` or `leadManagement` CRM history.
 */
export async function syncHistoricalEnquiriesToVerificationGroups(
  db: Firestore,
  actorUid = 'system',
  actorEmail = 'system@sylen.enquiries'
): Promise<{ processedEstimates: number; createdGroups: number; attachedEstimates: number }> {
  const [estimatesSnap, customersSnap] = await Promise.all([
    db.collection('estimates').where('isDeleted', '==', false).get(),
    db.collection('customers').get(),
  ])

  const linkedEstimateSet = new Set<string>()
  customersSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
    const cust = doc.data() as CustomerRecord
    if (Array.isArray(cust.linkedEstimateIds)) {
      cust.linkedEstimateIds.forEach((id) => linkedEstimateSet.add(id))
    }
  })

  let processedEstimates = 0
  let createdGroups = 0
  let attachedEstimates = 0

  for (const estDoc of estimatesSnap.docs) {
    const est = estDoc.data() as EstimateRecord
    if (linkedEstimateSet.has(est.estimateId)) continue

    processedEstimates++
    const { createdNewGroup, newlyAttached } = await findOrCreateCustomerForEstimate(db, est)
    if (createdNewGroup) createdGroups++
    if (newlyAttached) attachedEstimates++
  }

  if (processedEstimates > 0 && actorUid !== 'system') {
    await recordVerificationAudit(db, {
      adminUid: actorUid,
      adminEmail: actorEmail,
      action: 'HISTORICAL_GROUPS_BACKFILLED',
      customerId: 'bulk_backfill',
      updatedData: { processedEstimates, createdGroups, attachedEstimates },
    })
  }

  return { processedEstimates, createdGroups, attachedEstimates }
}

export async function approveCustomerGroupForSuperAdmin(
  db: Firestore,
  params: {
    customerId: string
    adminUid: string
    adminEmail: string
    fetchImpl?: typeof fetch
  }
): Promise<{
  success: boolean
  alreadyApproved: boolean
  status?: number
  error?: string
  customer?: CustomerRecord
  linkedEstimatesCount?: number
  syncEvent?: NormalAdminSyncEventRecord | null
  syncSummary?: CustomerSyncSummary
}> {
  const custRef = db.collection('customers').doc(params.customerId)
  const now = new Date().toISOString()

  let txCustomer: CustomerRecord | null = null
  let alreadyApproved = false

  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(custRef)
      if (!snap.exists) {
        throw new Error('NOT_FOUND')
      }

      const current = snap.data() as CustomerRecord
      if (current.mergedIntoCustomerId) {
        throw new Error('MERGED_CUSTOMER')
      }
      if (current.isDeleted) {
        throw new Error('DELETED_GROUP')
      }

      const vStatus = current.verificationStatus || 'pending'
      if (vStatus !== 'verified') {
        throw new Error('NOT_VERIFIED')
      }

      if (current.superAdminApprovalStatus === 'approved') {
        alreadyApproved = true
        txCustomer = current
        return
      }

      const updates: Partial<CustomerRecord> = {
        superAdminApprovalStatus: 'approved',
        approvedAt: now,
        approvedByAdminUid: params.adminUid,
        approvedByAdminEmail: params.adminEmail,
        linkedSuperAdminCustomerId: current.customerId,
        updatedAt: now,
      }

      tx.update(custRef, updates)
      txCustomer = { ...current, ...updates }
    })
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') {
        return { success: false, alreadyApproved: false, status: 404, error: 'Customer group not found.' }
      }
      if (err.message === 'DELETED_GROUP') {
        return {
          success: false,
          alreadyApproved: false,
          status: 400,
          error: 'Cannot approve a deleted verification group. Restore it from Recently Deleted first.',
        }
      }
      if (err.message === 'MERGED_CUSTOMER') {
        return {
          success: false,
          alreadyApproved: false,
          status: 400,
          error: 'Customer group was merged into another record.',
        }
      }
      if (err.message === 'NOT_VERIFIED') {
        return {
          success: false,
          alreadyApproved: false,
          status: 400,
          error: 'Only verified customer groups can be added to Super Admin.',
        }
      }
    }
    throw err
  }

  if (!txCustomer) {
    return { success: false, alreadyApproved: false, status: 500, error: 'Approval failed.' }
  }

  const approvedCustomer: CustomerRecord = txCustomer
  const linkedIds = Array.isArray(approvedCustomer.linkedEstimateIds)
    ? approvedCustomer.linkedEstimateIds
    : []

  // Also collect any non-deleted estimates sharing the same canonical normalized phone if not yet listed
  if (approvedCustomer.normalizedPhone) {
    const allEstSnap = await db.collection('estimates').where('isDeleted', '==', false).get()
    const extraIds: string[] = []
    allEstSnap.docs.forEach((doc) => {
      const est = doc.data() as EstimateRecord
      if (!linkedIds.includes(est.estimateId) && buildCustomerIdFromEstimate(est) === approvedCustomer.customerId) {
        extraIds.push(est.estimateId)
      }
    })
    if (extraIds.length > 0) {
      linkedIds.push(...extraIds)
      await custRef.update({ linkedEstimateIds: linkedIds, totalEnquiries: linkedIds.length, updatedAt: now })
    }
  }

  const categoriesSet = new Set<string>(approvedCustomer.enquiryCategories || [])
  const validEstimates: EstimateRecord[] = []

  for (const estId of linkedIds) {
    const estSnap = await db.collection('estimates').doc(estId).get()
    if (!estSnap.exists) continue
    const est = estSnap.data() as EstimateRecord
    if (est.isDeleted) continue
    validEstimates.push(est)
    categoriesSet.add(formatEnquiryCategoryLabel(est))
    await provisionCrmForApprovedEstimate(db, est, approvedCustomer, params.adminEmail)
  }

  const finalCustomer: CustomerRecord = {
    ...approvedCustomer,
    linkedEstimateIds: validEstimates.map((e) => e.estimateId),
    enquiryCategories: Array.from(categoriesSet),
  }

  let syncEvent: NormalAdminSyncEventRecord | null = null

  if (!alreadyApproved) {
    for (const est of validEstimates) {
      await recordLeadActivity(db, {
        estimateId: est.estimateId,
        customerId: approvedCustomer.customerId,
        type: 'customer_linked',
        summary: `Verified & approved for Super Admin CRM by ${params.adminEmail}`,
        details: `Customer group (${approvedCustomer.primaryPhone}) approved with ${validEstimates.length} enquiry/enquiries.`,
        actorUid: params.adminUid,
        actorName: params.adminEmail,
        actorEmail: params.adminEmail,
        metadata: {
          customerId: approvedCustomer.customerId,
          approvedAt: now,
          enquiriesPublished: validEstimates.length,
        },
      })
    }

    await recordVerificationAudit(db, {
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      action: 'ADDED_TO_SUPER_ADMIN',
      customerId: approvedCustomer.customerId,
      previousData: { superAdminApprovalStatus: 'not_approved' },
      updatedData: {
        superAdminApprovalStatus: 'approved',
        linkedEstimateIds: validEstimates.map((e) => e.estimateId),
        approvedAt: now,
      },
    })

    // Fire durable n8n outbox event `customer.lead_group_approved`
    await enqueueAutomationEvent({
      eventType: 'customer.lead_group_approved',
      entityType: 'customer',
      entityId: approvedCustomer.customerId,
      idempotencyKey: `customer.lead_group_approved:${approvedCustomer.customerId}`,
      dispatchImmediately: true,
      payload: {
        customerId: approvedCustomer.customerId,
        normalizedMobileNumber: approvedCustomer.normalizedPhone,
        primaryPhone: approvedCustomer.primaryPhone,
        customerName: approvedCustomer.fullName,
        totalEnquiryCount: validEstimates.length,
        estimateIds: validEstimates.map((e) => e.estimateId),
        enquiryCategories: Array.from(categoriesSet),
        approvedAt: now,
        approvedByAdminUid: params.adminUid,
        approvedByAdminEmail: params.adminEmail,
      },
    })

    // Enqueue & dispatch durable HMAC-signed sync to standalone Super Admin Express/MongoDB backend
    try {
      syncEvent = await queueCustomerApprovedSync(db, {
        customer: finalCustomer,
        estimates: validEstimates,
        approvedByAdminUid: params.adminUid,
        approvedByAdminEmail: params.adminEmail,
        approvedAt: now,
        fetchImpl: params.fetchImpl,
      })
    } catch (err) {
      console.error('Non-blocking Super Admin customer approval sync error:', err)
    }
  } else {
    // Already approved locally: verify whether remote sync already succeeded; if not, retry synchronization
    try {
      const outboxSnap = await db.collection('normalAdminSyncEvents').get()
      const events = outboxSnap.docs.map(
        (d: QueryDocumentSnapshot) => d.data() as NormalAdminSyncEventRecord
      )
      const existingSummary = buildCustomerSyncSummary(finalCustomer, events)
      if (existingSummary.displayStatus !== 'synchronized') {
        syncEvent = await queueCustomerApprovedSync(db, {
          customer: finalCustomer,
          estimates: validEstimates,
          approvedByAdminUid: approvedCustomer.approvedByAdminUid || params.adminUid,
          approvedByAdminEmail: approvedCustomer.approvedByAdminEmail || params.adminEmail,
          approvedAt: approvedCustomer.approvedAt || now,
          fetchImpl: params.fetchImpl,
        })
      } else if (existingSummary.syncEventId) {
        syncEvent =
          events.find((e) => e.syncEventId === existingSummary.syncEventId) || null
      }
    } catch (err) {
      console.error('Non-blocking Super Admin re-sync check error:', err)
    }
  }

  const syncSummary = buildCustomerSyncSummary(
    finalCustomer,
    syncEvent ? [syncEvent] : []
  )
  if (!syncEvent && !alreadyApproved && syncSummary.displayStatus === 'pending') {
    syncSummary.displayStatus = 'failed'
    syncSummary.displayLabel = 'Synchronization Failed'
    syncSummary.lastErrorSummary =
      sanitizeSyncError('Unable to enqueue Super Admin sync event.') ||
      'Unable to enqueue Super Admin sync event.'
  }

  return {
    success: true,
    alreadyApproved,
    customer: finalCustomer,
    linkedEstimatesCount: validEstimates.length,
    syncEvent,
    syncSummary,
  }
}

export function computeVerificationDashboardSummary(
  customers: CustomerRecord[],
  totalNonDeletedEstimates: number
): VerificationSummaryStats {
  const nonMerged = customers.filter((c) => !c.mergedIntoCustomerId)
  const activeGroups = nonMerged.filter((c) => !c.isDeleted)
  const deletedCount = nonMerged.filter((c) => Boolean(c.isDeleted)).length
  let pendingVerification = 0
  let verifiedLeads = 0
  let rejectedLeads = 0
  let approvedForSuperAdmin = 0

  activeGroups.forEach((c) => {
    const status = c.verificationStatus || 'pending'
    if (status === 'verified') verifiedLeads++
    else if (status === 'rejected') rejectedLeads++
    else pendingVerification++

    if (isCustomerApprovedForSuperAdmin(c)) {
      approvedForSuperAdmin++
    }
  })

  return {
    totalUniqueLeads: activeGroups.length,
    pendingVerification,
    verifiedLeads,
    rejectedLeads,
    approvedForSuperAdmin,
    totalEnquiries: totalNonDeletedEstimates,
    deletedCount,
  }
}
