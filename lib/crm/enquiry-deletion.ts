if (typeof window !== 'undefined') {
  throw new Error('Enquiry deletion module cannot run on the client side.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  buildCustomerIdFromEstimate,
  formatEnquiryCategoryLabel,
} from '@/lib/super-admin/crm-server'
import { queueEnquiryDeletionSync } from '@/lib/integrations/super-admin-sync'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord } from '@/types/super-admin'

const BATCH_CHUNK_SIZE = 200

export interface EnquiryFilterParams {
  search?: string
  status?: string
  propertyType?: string
  finishLevel?: string
  sort?: string
  view?: 'active' | 'trash' | 'all'
  includeDeleted?: boolean
  customerContact?: string
}

export interface BulkOperationItemFailure {
  estimateId: string
  reason: string
}

export interface BulkOperationResult {
  bulkOperationId: string
  actionType: 'soft_delete' | 'restore' | 'permanent_delete'
  requestedCount: number
  succeededCount: number
  skippedCount: number
  failedCount: number
  succeededIds: string[]
  skippedIds: string[]
  failures: BulkOperationItemFailure[]
  affectedCustomerIds: string[]
}

export function filterAndSortEnquiries(
  rawDocs: EstimateRecord[],
  params: EnquiryFilterParams
): { records: EstimateRecord[]; activeCount: number; trashCount: number } {
  const activeCount = rawDocs.filter((r) => !r.isDeleted).length
  const trashCount = rawDocs.filter((r) => Boolean(r.isDeleted)).length

  // Count only non-deleted enquiries for active customer enquiry counters (unless specifically viewing trash)
  const effectiveView =
    params.view || (params.includeDeleted ? 'all' : 'active')

  const contactCountMap = new Map<string, number>()
  rawDocs.forEach((r) => {
    if (r.isDeleted) return
    const keys = new Set<string>()
    if (r.e164PhoneNumber) keys.add(r.e164PhoneNumber.trim())
    if (r.mobileNumber) keys.add(r.mobileNumber.trim())
    if (r.email) keys.add(r.email.trim().toLowerCase())
    keys.forEach((k) => {
      contactCountMap.set(k, (contactCountMap.get(k) || 0) + 1)
    })
  })

  let records = rawDocs.map((r) => {
    const phoneCount = (r.e164PhoneNumber && contactCountMap.get(r.e164PhoneNumber.trim())) || 0
    const mobileCount = (r.mobileNumber && contactCountMap.get(r.mobileNumber.trim())) || 0
    const emailCount = (r.email && contactCountMap.get(r.email.trim().toLowerCase())) || 0
    return {
      ...r,
      customerEnquiryCount: Math.max(phoneCount, mobileCount, emailCount, r.isDeleted ? 0 : 1),
    }
  })

  if (effectiveView === 'active') {
    records = records.filter((r) => !r.isDeleted)
  } else if (effectiveView === 'trash') {
    records = records.filter((r) => Boolean(r.isDeleted))
  }

  const customerContact = params.customerContact?.trim().toLowerCase() || ''
  if (customerContact) {
    records = records.filter(
      (r) =>
        r.e164PhoneNumber?.trim().toLowerCase() === customerContact ||
        r.mobileNumber?.trim().toLowerCase() === customerContact ||
        (r.email && r.email.trim().toLowerCase() === customerContact)
    )
  }

  const search = params.search?.trim().toLowerCase() || ''
  if (search) {
    records = records.filter(
      (r) =>
        r.fullName?.toLowerCase().includes(search) ||
        r.mobileNumber?.toLowerCase().includes(search) ||
        r.e164PhoneNumber?.toLowerCase().includes(search) ||
        (r.email && r.email.toLowerCase().includes(search)) ||
        r.estimateId?.toLowerCase().includes(search) ||
        r.country?.toLowerCase().includes(search)
    )
  }

  if (params.status) {
    records = records.filter((r) => r.leadStatus === params.status)
  }
  if (params.propertyType) {
    records = records.filter((r) => r.propertyType === params.propertyType)
  }
  if (params.finishLevel) {
    records = records.filter(
      (r) => r.finishLevel === params.finishLevel || r.exteriorPackageTier === params.finishLevel
    )
  }

  const sort = params.sort || 'newest'
  records.sort((a, b) => {
    if (sort === 'oldest') {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    }
    if (sort === 'budget_high') {
      return (b.estimatedMaxPrice || 0) - (a.estimatedMaxPrice || 0)
    }
    if (sort === 'budget_low') {
      return (a.estimatedMinPrice || 0) - (b.estimatedMinPrice || 0)
    }
    if (effectiveView === 'trash') {
      return (
        new Date(b.deletedAt || b.updatedAt || b.createdAt).getTime() -
        new Date(a.deletedAt || a.updatedAt || a.createdAt).getTime()
      )
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })

  return { records, activeCount, trashCount }
}

/**
 * Recalculates enquiry counts and estimated aggregates for every affected customer group
 * without deleting customer records, verification states, or Super Admin CRM history.
 */
export async function recalculateCustomerGroups(
  db: Firestore,
  affectedCustomerIds: Set<string>,
  removedEstimateIds?: Set<string>
): Promise<void> {
  if (affectedCustomerIds.size === 0) return

  const estimatesSnap = await db.collection('estimates').get()
  const estimateMap = new Map<string, EstimateRecord>()
  estimatesSnap.docs.forEach((d: QueryDocumentSnapshot) => {
    const est = d.data() as EstimateRecord
    estimateMap.set(est.estimateId || d.id, est)
  })

  const now = new Date().toISOString()

  for (const customerId of affectedCustomerIds) {
    const custRef = db.collection('customers').doc(customerId)
    const custSnap = await custRef.get()
    if (!custSnap.exists) continue

    const customer = custSnap.data() as CustomerRecord
    let linkedIds = Array.isArray(customer.linkedEstimateIds)
      ? [...customer.linkedEstimateIds]
      : []

    if (removedEstimateIds && removedEstimateIds.size > 0) {
      linkedIds = linkedIds.filter((id) => !removedEstimateIds.has(id))
    }

    // Collect every existing estimate associated with this customer group
    const activeEstimates: EstimateRecord[] = []
    for (const estId of linkedIds) {
      const est = estimateMap.get(estId)
      if (est && !est.isDeleted) {
        activeEstimates.push(est)
      }
    }

    const activeEnquiriesCount = activeEstimates.filter(
      (e) => e.leadStatus !== 'Converted' && e.leadStatus !== 'Closed'
    ).length
    const convertedCount = activeEstimates.filter((e) => e.leadStatus === 'Converted').length
    const totalEstimatedMin = activeEstimates.reduce((s, e) => s + (e.estimatedMinPrice || 0), 0)
    const totalEstimatedMax = activeEstimates.reduce((s, e) => s + (e.estimatedMaxPrice || 0), 0)
    const categories = Array.from(
      new Set(activeEstimates.map((e) => formatEnquiryCategoryLabel(e)))
    )

    await custRef.update({
      linkedEstimateIds: linkedIds,
      totalEnquiries: activeEstimates.length,
      activeEnquiries: activeEnquiriesCount,
      convertedEnquiries: convertedCount,
      totalEstimatedMin,
      totalEstimatedMax,
      ...(activeEstimates.length > 0 ? { enquiryCategories: categories } : {}),
      updatedAt: now,
    })
  }
}

async function resolveAffectedCustomerIds(
  db: Firestore,
  estimate: EstimateRecord
): Promise<string[]> {
  const ids = new Set<string>()
  ids.add(buildCustomerIdFromEstimate(estimate))

  const mgmtSnap = await db.collection('leadManagement').doc(estimate.estimateId).get()
  if (mgmtSnap.exists) {
    const cId = mgmtSnap.data()?.customerId
    if (typeof cId === 'string' && cId) ids.add(cId)
  }

  return Array.from(ids)
}

async function writeBulkAuditLog(
  db: Firestore,
  params: {
    actorUid: string
    actorEmail: string
    action: string
    bulkOperationId: string
    result: BulkOperationResult
    reason?: string
    isFilteredBatch?: boolean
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
        collectionName: 'estimates',
        documentId: params.bulkOperationId,
        updatedData: {
          bulkOperationId: params.bulkOperationId,
          actionType: params.result.actionType,
          selectedEstimateIds: [...params.result.succeededIds, ...params.result.skippedIds],
          affectedCount: params.result.succeededCount,
          succeededCount: params.result.succeededCount,
          skippedCount: params.result.skippedCount,
          failedCount: params.result.failedCount,
          failures: params.result.failures,
          affectedCustomerIds: params.result.affectedCustomerIds,
          deletionReason: params.reason || null,
          isFilteredBatch: Boolean(params.isFilteredBatch),
        },
        timestamp: new Date().toISOString(),
      })
  } catch (err) {
    console.error('Failed to write bulk operation audit log:', err)
  }
}

export async function softDeleteEnquiries(
  db: Firestore,
  params: {
    estimateIds: string[]
    actorUid: string
    actorEmail: string
    reason?: string
    actionName?: string
    isFilteredBatch?: boolean
  }
): Promise<BulkOperationResult> {
  const uniqueIds = Array.from(new Set(params.estimateIds.filter((id) => typeof id === 'string' && id.trim())))
  const bulkOperationId = `bulk_del_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const now = new Date().toISOString()

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: BulkOperationItemFailure[] = []
  const affectedCustomerIds = new Set<string>()

  for (let i = 0; i < uniqueIds.length; i += BATCH_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_CHUNK_SIZE)
    const batch = db.batch()
    let hasWrites = false

    for (const estimateId of chunk) {
      try {
        const estRef = db.collection('estimates').doc(estimateId)
        const estSnap = await estRef.get()
        if (!estSnap.exists) {
          failures.push({ estimateId, reason: 'Enquiry not found.' })
          continue
        }

        const est = estSnap.data() as EstimateRecord
        if (est.isDeleted) {
          skippedIds.push(estimateId)
          continue
        }

        const custIds = await resolveAffectedCustomerIds(db, est)
        custIds.forEach((cid) => affectedCustomerIds.add(cid))

        batch.update(estRef, {
          isDeleted: true,
          deletedAt: now,
          deletedBy: params.actorEmail,
          ...(params.reason ? { deletionReason: params.reason } : {}),
          updatedAt: now,
        })

        // Mark CRM opportunity archived if present so Super Admin never renders deleted enquiry as active
        const mgmtRef = db.collection('leadManagement').doc(estimateId)
        const mgmtSnap = await mgmtRef.get()
        if (mgmtSnap.exists) {
          batch.update(mgmtRef, {
            isArchived: true,
            archivedReason: params.reason || 'Soft deleted by Normal Admin',
            deletedAt: now,
            updatedAt: now,
            updatedBy: params.actorEmail,
          })
        }

        hasWrites = true
        succeededIds.push(estimateId)
      } catch (err) {
        failures.push({
          estimateId,
          reason: err instanceof Error ? err.message : 'Unexpected soft delete error.',
        })
      }
    }

    if (hasWrites) {
      await batch.commit()
    }
  }

  await recalculateCustomerGroups(db, affectedCustomerIds)

  const result: BulkOperationResult = {
    bulkOperationId,
    actionType: 'soft_delete',
    requestedCount: uniqueIds.length,
    succeededCount: succeededIds.length,
    skippedCount: skippedIds.length,
    failedCount: failures.length,
    succeededIds,
    skippedIds,
    failures,
    affectedCustomerIds: Array.from(affectedCustomerIds),
  }

  await writeBulkAuditLog(db, {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: params.actionName || 'BULK_SOFT_DELETE_ENQUIRIES',
    bulkOperationId,
    result,
    reason: params.reason,
    isFilteredBatch: params.isFilteredBatch,
  })

  if (succeededIds.length > 0) {
    await queueEnquiryDeletionSync(db, {
      estimateIds: succeededIds,
      isDeleted: true,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      reason: params.reason,
      operationId: bulkOperationId,
    }).catch((err) => console.error('Non-blocking Super Admin deletion sync error:', err))
  }

  return result
}

export async function restoreEnquiries(
  db: Firestore,
  params: {
    estimateIds: string[]
    actorUid: string
    actorEmail: string
  }
): Promise<BulkOperationResult> {
  const uniqueIds = Array.from(new Set(params.estimateIds.filter((id) => typeof id === 'string' && id.trim())))
  const bulkOperationId = `bulk_res_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const now = new Date().toISOString()

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: BulkOperationItemFailure[] = []
  const affectedCustomerIds = new Set<string>()

  for (let i = 0; i < uniqueIds.length; i += BATCH_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_CHUNK_SIZE)
    const batch = db.batch()
    let hasWrites = false

    for (const estimateId of chunk) {
      try {
        const estRef = db.collection('estimates').doc(estimateId)
        const estSnap = await estRef.get()
        if (!estSnap.exists) {
          failures.push({ estimateId, reason: 'Enquiry not found.' })
          continue
        }

        const est = estSnap.data() as EstimateRecord
        if (!est.isDeleted) {
          skippedIds.push(estimateId)
          continue
        }

        const custIds = await resolveAffectedCustomerIds(db, est)
        custIds.forEach((cid) => affectedCustomerIds.add(cid))

        batch.update(estRef, {
          isDeleted: false,
          restoredAt: now,
          restoredBy: params.actorEmail,
          updatedAt: now,
        })

        const mgmtRef = db.collection('leadManagement').doc(estimateId)
        const mgmtSnap = await mgmtRef.get()
        if (mgmtSnap.exists) {
          batch.update(mgmtRef, {
            isArchived: false,
            updatedAt: now,
            updatedBy: params.actorEmail,
          })
        }

        hasWrites = true
        succeededIds.push(estimateId)
      } catch (err) {
        failures.push({
          estimateId,
          reason: err instanceof Error ? err.message : 'Unexpected restore error.',
        })
      }
    }

    if (hasWrites) {
      await batch.commit()
    }
  }

  await recalculateCustomerGroups(db, affectedCustomerIds)

  const result: BulkOperationResult = {
    bulkOperationId,
    actionType: 'restore',
    requestedCount: uniqueIds.length,
    succeededCount: succeededIds.length,
    skippedCount: skippedIds.length,
    failedCount: failures.length,
    succeededIds,
    skippedIds,
    failures,
    affectedCustomerIds: Array.from(affectedCustomerIds),
  }

  await writeBulkAuditLog(db, {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'BULK_RESTORE_ENQUIRIES',
    bulkOperationId,
    result,
  })

  if (succeededIds.length > 0) {
    await queueEnquiryDeletionSync(db, {
      estimateIds: succeededIds,
      isDeleted: false,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      operationId: bulkOperationId,
    }).catch((err) => console.error('Non-blocking Super Admin restore sync error:', err))
  }

  return result
}

/**
 * Permanently removes soft-deleted estimates ONLY (`isDeleted === true`).
 * Never deletes active enquiries, customers records, leadActivities, followUpTasks, or audit logs.
 */
export async function permanentlyDeleteEnquiries(
  db: Firestore,
  params: {
    estimateIds: string[]
    actorUid: string
    actorEmail: string
    reason?: string
  }
): Promise<BulkOperationResult> {
  const uniqueIds = Array.from(new Set(params.estimateIds.filter((id) => typeof id === 'string' && id.trim())))
  const bulkOperationId = `bulk_perm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: BulkOperationItemFailure[] = []
  const affectedCustomerIds = new Set<string>()
  const removedEstimateIds = new Set<string>()

  for (let i = 0; i < uniqueIds.length; i += BATCH_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_CHUNK_SIZE)
    const batch = db.batch()
    let hasWrites = false

    for (const estimateId of chunk) {
      try {
        const estRef = db.collection('estimates').doc(estimateId)
        const estSnap = await estRef.get()
        if (!estSnap.exists) {
          failures.push({ estimateId, reason: 'Enquiry not found.' })
          continue
        }

        const est = estSnap.data() as EstimateRecord
        if (!est.isDeleted) {
          failures.push({
            estimateId,
            reason: 'Only soft-deleted enquiries in Trash can be permanently deleted.',
          })
          continue
        }

        const custIds = await resolveAffectedCustomerIds(db, est)
        custIds.forEach((cid) => affectedCustomerIds.add(cid))

        batch.delete(estRef)
        removedEstimateIds.add(estimateId)
        hasWrites = true
        succeededIds.push(estimateId)
      } catch (err) {
        failures.push({
          estimateId,
          reason: err instanceof Error ? err.message : 'Permanent delete failed.',
        })
      }
    }

    if (hasWrites) {
      await batch.commit()
    }
  }

  await recalculateCustomerGroups(db, affectedCustomerIds, removedEstimateIds)

  const result: BulkOperationResult = {
    bulkOperationId,
    actionType: 'permanent_delete',
    requestedCount: uniqueIds.length,
    succeededCount: succeededIds.length,
    skippedCount: skippedIds.length,
    failedCount: failures.length,
    succeededIds,
    skippedIds,
    failures,
    affectedCustomerIds: Array.from(affectedCustomerIds),
  }

  await writeBulkAuditLog(db, {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'BULK_PERMANENT_DELETE_ENQUIRIES',
    bulkOperationId,
    result,
    reason: params.reason,
  })

  return result
}
