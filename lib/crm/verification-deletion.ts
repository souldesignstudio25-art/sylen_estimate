if (typeof window !== 'undefined') {
  throw new Error('Verification deletion module cannot run on the client side.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  buildCustomerIdFromEstimate,
  formatEnquiryCategoryLabel,
  provisionCrmForApprovedEstimate,
  recordLeadActivity,
} from '@/lib/super-admin/crm-server'
import {
  queueCustomerApprovedSync,
  queueEnquiryDeletionSync,
} from '@/lib/integrations/super-admin-sync'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord } from '@/types/super-admin'

const BATCH_CHUNK_SIZE = 200

export interface VerificationGroupFilterParams {
  view?: 'active' | 'deleted'
  search?: string
  verificationStatus?: string
  approvalStatus?: string
  sort?: string
}

export interface BulkVerificationItemFailure {
  customerId: string
  reason: string
}

export interface BulkVerificationOperationResult {
  bulkOperationId: string
  actionType: 'soft_delete' | 'restore'
  requestedCount: number
  succeededCount: number
  skippedCount: number
  failedCount: number
  succeededIds: string[]
  skippedIds: string[]
  failures: BulkVerificationItemFailure[]
  affectedEstimateIds: string[]
  approvedGroupsAffected: number
}

export function filterAndSortVerificationGroups(
  rawCustomers: CustomerRecord[],
  params: VerificationGroupFilterParams
): {
  groups: CustomerRecord[]
  activeCount: number
  deletedCount: number
} {
  const nonMerged = rawCustomers.filter((c) => !c.mergedIntoCustomerId)
  const activeCount = nonMerged.filter((c) => !c.isDeleted).length
  const deletedCount = nonMerged.filter((c) => Boolean(c.isDeleted)).length

  const effectiveView = params.view === 'deleted' ? 'deleted' : 'active'

  let groups = nonMerged
    .filter((c) => (effectiveView === 'deleted' ? Boolean(c.isDeleted) : !c.isDeleted))
    .map((c) => ({
      ...c,
      verificationStatus: c.verificationStatus || ('pending' as const),
      superAdminApprovalStatus: c.superAdminApprovalStatus || ('not_approved' as const),
    }))

  if (params.verificationStatus) {
    groups = groups.filter((c) => c.verificationStatus === params.verificationStatus)
  }

  if (params.approvalStatus) {
    groups = groups.filter((c) => c.superAdminApprovalStatus === params.approvalStatus)
  }

  const search = (params.search || '').trim().toLowerCase()
  if (search) {
    const searchDigits = search.replace(/\D/g, '')
    groups = groups.filter(
      (c) =>
        (c.fullName || '').toLowerCase().includes(search) ||
        (c.primaryPhone || '').toLowerCase().includes(search) ||
        (c.originalMobileNumber || '').toLowerCase().includes(search) ||
        (c.primaryEmail || '').toLowerCase().includes(search) ||
        (c.customerId || '').toLowerCase().includes(search) ||
        (searchDigits.length >= 3 && (c.normalizedPhone || '').includes(searchDigits))
    )
  }

  const sort = params.sort || 'latest'
  groups.sort((a, b) => {
    if (sort === 'oldest') {
      return new Date(a.lastEnquiryAt).getTime() - new Date(b.lastEnquiryAt).getTime()
    }
    if (sort === 'enquiries') {
      return (b.totalEnquiries || 0) - (a.totalEnquiries || 0)
    }
    if (effectiveView === 'deleted') {
      return (
        new Date(b.deletedAt || b.updatedAt || b.lastEnquiryAt).getTime() -
        new Date(a.deletedAt || a.updatedAt || a.lastEnquiryAt).getTime()
      )
    }
    return new Date(b.lastEnquiryAt).getTime() - new Date(a.lastEnquiryAt).getTime()
  })

  return { groups, activeCount, deletedCount }
}

async function collectGroupEstimates(
  db: Firestore,
  customer: CustomerRecord
): Promise<EstimateRecord[]> {
  const estSnap = await db.collection('estimates').where('isDeleted', '==', false).get()
  const linkedSet = new Set<string>(customer.linkedEstimateIds || [])
  const result: EstimateRecord[] = []

  estSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
    const est = doc.data() as EstimateRecord
    if (linkedSet.has(est.estimateId) || buildCustomerIdFromEstimate(est) === customer.customerId) {
      result.push(est)
    }
  })

  return result
}

async function writeGroupAuditLog(
  db: Firestore,
  params: {
    actorUid: string
    actorEmail: string
    action: string
    documentId: string
    previousData?: Record<string, unknown> | null
    updatedData?: Record<string, unknown> | null
  }
): Promise<void> {
  try {
    await db
      .collection('auditLogs')
      .doc()
      .set({
        adminUid: params.actorUid,
        adminEmail: params.actorEmail,
        scope: 'admin',
        action: params.action,
        collectionName: 'customers',
        documentId: params.documentId,
        previousData: params.previousData ?? null,
        updatedData: params.updatedData ?? null,
        timestamp: new Date().toISOString(),
      })
  } catch (err) {
    console.error('Failed to write verification group deletion audit log:', err)
  }
}

/**
 * Soft-deletes one or many Lead Verification groups (`customers/{customerId}`) while strictly preserving:
 * - Original Firestore `estimates` documents and prices
 * - Verification history (`verificationStatus`, `verifiedAt`) & Super Admin approval flags (`superAdminApprovalStatus`)
 * - Historical Super Admin CRM leads, activities, follow-up tasks, and audit logs
 */
export async function softDeleteVerificationGroups(
  db: Firestore,
  params: {
    customerIds: string[]
    actorUid: string
    actorEmail: string
    reason?: string
    actionName?: string
    isFilteredBatch?: boolean
  }
): Promise<BulkVerificationOperationResult> {
  const uniqueIds = Array.from(
    new Set(params.customerIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  )
  const bulkOperationId = `vg_del_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const now = new Date().toISOString()

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: BulkVerificationItemFailure[] = []
  const affectedEstimateIds = new Set<string>()
  const approvedEstimateIdsForSync: string[] = []
  let approvedGroupsAffected = 0

  const perGroupSnapshots: Array<{
    customer: CustomerRecord
    estimateIds: string[]
    wasApproved: boolean
  }> = []

  for (let i = 0; i < uniqueIds.length; i += BATCH_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_CHUNK_SIZE)
    const batch = db.batch()
    let hasWrites = false

    for (const customerId of chunk) {
      try {
        const custRef = db.collection('customers').doc(customerId)
        const custSnap = await custRef.get()
        if (!custSnap.exists) {
          failures.push({ customerId, reason: 'Verification group not found.' })
          continue
        }

        const current = custSnap.data() as CustomerRecord
        if (current.mergedIntoCustomerId) {
          failures.push({
            customerId,
            reason: `Group was merged into ${current.mergedIntoCustomerId}.`,
          })
          continue
        }

        if (current.isDeleted) {
          skippedIds.push(customerId)
          continue
        }

        const estIds = Array.from(new Set(current.linkedEstimateIds || []))
        estIds.forEach((eid) => affectedEstimateIds.add(eid))

        const wasApproved =
          current.verificationStatus === 'verified' &&
          current.superAdminApprovalStatus === 'approved'

        // Never alter verificationStatus or superAdminApprovalStatus: deletion is an independent axis
        batch.update(custRef, {
          isDeleted: true,
          deletedAt: now,
          deletedBy: params.actorEmail,
          deletedByUid: params.actorUid,
          deletedByEmail: params.actorEmail,
          ...(params.reason?.trim() ? { deletionReason: params.reason.trim() } : {}),
          updatedAt: now,
        })

        if (wasApproved) {
          approvedGroupsAffected++
          for (const estId of estIds) {
            approvedEstimateIdsForSync.push(estId)
            const mgmtRef = db.collection('leadManagement').doc(estId)
            const mgmtSnap = await mgmtRef.get()
            if (mgmtSnap.exists) {
              batch.update(mgmtRef, {
                isArchived: true,
                archivedReason:
                  params.reason?.trim() || 'Verification group soft-deleted in Normal Admin',
                updatedAt: now,
                updatedBy: params.actorEmail,
              })
            }
          }
        }

        hasWrites = true
        succeededIds.push(customerId)
        perGroupSnapshots.push({ customer: current, estimateIds: estIds, wasApproved })
      } catch (err) {
        failures.push({
          customerId,
          reason: err instanceof Error ? err.message : 'Unexpected verification deletion error.',
        })
      }
    }

    if (hasWrites) {
      await batch.commit()
    }
  }

  for (const snap of perGroupSnapshots) {
    await writeGroupAuditLog(db, {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'VERIFICATION_GROUP_SOFT_DELETED',
      documentId: snap.customer.customerId,
      previousData: {
        isDeleted: false,
        verificationStatus: snap.customer.verificationStatus || 'pending',
        superAdminApprovalStatus: snap.customer.superAdminApprovalStatus || 'not_approved',
      },
      updatedData: {
        operationType: 'soft_delete',
        isDeleted: true,
        verificationStatus: snap.customer.verificationStatus || 'pending',
        superAdminApprovalStatus: snap.customer.superAdminApprovalStatus || 'not_approved',
        estimateIds: snap.estimateIds,
        deletionReason: params.reason?.trim() || null,
        bulkOperationId,
        deletedAt: now,
      },
    })

    if (snap.wasApproved) {
      for (const estId of snap.estimateIds) {
        await recordLeadActivity(db, {
          estimateId: estId,
          customerId: snap.customer.customerId,
          type: 'customer_linked',
          summary: `Verification group soft-deleted in Normal Admin (${params.actorEmail})`,
          details: `Original estimates and Super Admin CRM history remain preserved.${
            params.reason?.trim() ? ` Reason: ${params.reason.trim()}` : ''
          }`,
          actorUid: params.actorUid,
          actorName: params.actorEmail,
          actorEmail: params.actorEmail,
        })
      }
    }
  }

  if (uniqueIds.length > 1 || params.isFilteredBatch) {
    await writeGroupAuditLog(db, {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action:
        params.actionName ||
        (params.isFilteredBatch
          ? 'FILTERED_SOFT_DELETE_VERIFICATION_GROUPS'
          : 'BULK_SOFT_DELETE_VERIFICATION_GROUPS'),
      documentId: bulkOperationId,
      updatedData: {
        bulkOperationId,
        operationType: 'bulk_soft_delete',
        customerIds: succeededIds,
        skippedIds,
        failures,
        estimateIds: Array.from(affectedEstimateIds),
        approvedGroupsAffected,
        deletionReason: params.reason?.trim() || null,
        isFilteredBatch: Boolean(params.isFilteredBatch),
      },
    })
  }

  if (approvedEstimateIdsForSync.length > 0) {
    await queueEnquiryDeletionSync(db, {
      estimateIds: Array.from(new Set(approvedEstimateIdsForSync)),
      isDeleted: true,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      reason:
        params.reason?.trim() ||
        'Lead Verification group soft-deleted in Normal Admin (records preserved)',
      operationId: bulkOperationId,
    }).catch((err) =>
      console.error('Non-blocking Super Admin verification group delete sync error:', err)
    )
  }

  return {
    bulkOperationId,
    actionType: 'soft_delete',
    requestedCount: uniqueIds.length,
    succeededCount: succeededIds.length,
    skippedCount: skippedIds.length,
    failedCount: failures.length,
    succeededIds,
    skippedIds,
    failures,
    affectedEstimateIds: Array.from(affectedEstimateIds),
    approvedGroupsAffected,
  }
}

/**
 * Restores soft-deleted verification groups, recalculates accurate enquiry counts,
 * preserves verification/approval history, and reconciles approved groups with Super Admin CRM
 * without creating duplicate customer groups or publishing unapproved leads.
 */
export async function restoreVerificationGroups(
  db: Firestore,
  params: {
    customerIds: string[]
    actorUid: string
    actorEmail: string
  }
): Promise<BulkVerificationOperationResult> {
  const uniqueIds = Array.from(
    new Set(params.customerIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  )
  const bulkOperationId = `vg_res_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const now = new Date().toISOString()

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: BulkVerificationItemFailure[] = []
  const affectedEstimateIds = new Set<string>()
  let approvedGroupsAffected = 0

  for (const customerId of uniqueIds) {
    try {
      const custRef = db.collection('customers').doc(customerId)
      const custSnap = await custRef.get()
      if (!custSnap.exists) {
        failures.push({ customerId, reason: 'Verification group not found.' })
        continue
      }

      const current = custSnap.data() as CustomerRecord
      if (!current.isDeleted) {
        skippedIds.push(customerId)
        continue
      }

      const activeEstimates = await collectGroupEstimates(db, current)
      const linkedEstimateIds = activeEstimates.map((e) => e.estimateId)
      linkedEstimateIds.forEach((eid) => affectedEstimateIds.add(eid))

      const activeEnquiriesCount = activeEstimates.filter(
        (e) => e.leadStatus !== 'Converted' && e.leadStatus !== 'Closed'
      ).length
      const convertedEnquiriesCount = activeEstimates.filter(
        (e) => e.leadStatus === 'Converted'
      ).length
      const totalEstimatedMin = activeEstimates.reduce(
        (s, e) => s + (e.estimatedMinPrice || 0),
        0
      )
      const totalEstimatedMax = activeEstimates.reduce(
        (s, e) => s + (e.estimatedMaxPrice || 0),
        0
      )
      const enquiryCategories = Array.from(
        new Set(activeEstimates.map((e) => formatEnquiryCategoryLabel(e)))
      )

      const updates: Partial<CustomerRecord> = {
        isDeleted: false,
        needsDeletionReview: false,
        restoredAt: now,
        restoredBy: params.actorEmail,
        restoredByUid: params.actorUid,
        restoredByEmail: params.actorEmail,
        linkedEstimateIds,
        totalEnquiries: activeEstimates.length,
        activeEnquiries: activeEnquiriesCount,
        convertedEnquiries: convertedEnquiriesCount,
        totalEstimatedMin,
        totalEstimatedMax,
        ...(enquiryCategories.length > 0 ? { enquiryCategories } : {}),
        updatedAt: now,
      }

      await custRef.update(updates)
      const restoredCustomer: CustomerRecord = { ...current, ...updates }

      const isStillApproved =
        restoredCustomer.verificationStatus === 'verified' &&
        restoredCustomer.superAdminApprovalStatus === 'approved' &&
        !restoredCustomer.mergedIntoCustomerId

      if (isStillApproved && activeEstimates.length > 0) {
        approvedGroupsAffected++
        for (const est of activeEstimates) {
          const mgmtRef = db.collection('leadManagement').doc(est.estimateId)
          const mgmtSnap = await mgmtRef.get()
          if (mgmtSnap.exists) {
            await mgmtRef.update({
              isArchived: false,
              updatedAt: now,
              updatedBy: params.actorEmail,
            })
          } else {
            await provisionCrmForApprovedEstimate(
              db,
              est,
              restoredCustomer,
              params.actorEmail
            )
          }

          await recordLeadActivity(db, {
            estimateId: est.estimateId,
            customerId: restoredCustomer.customerId,
            type: 'customer_linked',
            summary: `Verification group restored by ${params.actorEmail} (CRM synchronized)`,
            actorUid: params.actorUid,
            actorName: params.actorEmail,
            actorEmail: params.actorEmail,
          })
        }

        // Reconcile existing Super Admin customer & unarchive leads in standalone backend
        await queueEnquiryDeletionSync(db, {
          estimateIds: linkedEstimateIds,
          isDeleted: false,
          actorUid: params.actorUid,
          actorEmail: params.actorEmail,
          operationId: `${bulkOperationId}_${customerId}`,
        }).catch(() => {})

        await queueCustomerApprovedSync(db, {
          customer: restoredCustomer,
          estimates: activeEstimates,
          approvedByAdminUid: restoredCustomer.approvedByAdminUid || params.actorUid,
          approvedByAdminEmail: restoredCustomer.approvedByAdminEmail || params.actorEmail,
          approvedAt: restoredCustomer.approvedAt || now,
        }).catch((err) =>
          console.error('Non-blocking Super Admin restore reconciliation sync error:', err)
        )
      }

      await writeGroupAuditLog(db, {
        actorUid: params.actorUid,
        actorEmail: params.actorEmail,
        action: 'VERIFICATION_GROUP_RESTORED',
        documentId: customerId,
        previousData: {
          isDeleted: true,
          verificationStatus: current.verificationStatus || 'pending',
          superAdminApprovalStatus: current.superAdminApprovalStatus || 'not_approved',
          deletedAt: current.deletedAt || null,
          deletionReason: current.deletionReason || null,
        },
        updatedData: {
          operationType: 'restore',
          isDeleted: false,
          verificationStatus: restoredCustomer.verificationStatus || 'pending',
          superAdminApprovalStatus: restoredCustomer.superAdminApprovalStatus || 'not_approved',
          estimateIds: linkedEstimateIds,
          reconciledWithSuperAdmin: isStillApproved,
          bulkOperationId,
          restoredAt: now,
        },
      })

      succeededIds.push(customerId)
    } catch (err) {
      failures.push({
        customerId,
        reason: err instanceof Error ? err.message : 'Unexpected verification restore error.',
      })
    }
  }

  if (uniqueIds.length > 1) {
    await writeGroupAuditLog(db, {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'BULK_RESTORE_VERIFICATION_GROUPS',
      documentId: bulkOperationId,
      updatedData: {
        bulkOperationId,
        operationType: 'bulk_restore',
        customerIds: succeededIds,
        skippedIds,
        failures,
        estimateIds: Array.from(affectedEstimateIds),
        approvedGroupsAffected,
      },
    })
  }

  return {
    bulkOperationId,
    actionType: 'restore',
    requestedCount: uniqueIds.length,
    succeededCount: succeededIds.length,
    skippedCount: skippedIds.length,
    failedCount: failures.length,
    succeededIds,
    skippedIds,
    failures,
    affectedEstimateIds: Array.from(affectedEstimateIds),
    approvedGroupsAffected,
  }
}
