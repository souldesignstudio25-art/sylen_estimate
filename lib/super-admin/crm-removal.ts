if (typeof window !== 'undefined') {
  throw new Error('CRM removal module cannot execute on the client side.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { recordSuperAdminAuditLog } from '@/lib/super-admin/auth-server'
import {
  buildCustomerIdFromEstimate,
  ensurePipelineStages,
  isCustomerApprovedForSuperAdmin,
  provisionCrmForApprovedEstimate,
  recordLeadActivity,
} from '@/lib/super-admin/crm-server'
import { enqueueAutomationEvent } from '@/lib/super-admin/n8n-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import type { EstimateRecord } from '@/types'
import type {
  CustomerRecord,
  FollowUpTaskRecord,
  LeadManagementRecord,
  SuperAdminUser,
} from '@/types/super-admin'

const CHUNK_SIZE = 200

export interface CrmBulkItemFailure {
  estimateId: string
  reason: string
}

export interface CrmRemovalResult {
  bulkOperationId: string
  actionType: 'remove' | 'restore'
  requestedCount: number
  succeededCount: number
  skippedCount: number
  failedCount: number
  succeededIds: string[]
  skippedIds: string[]
  failures: CrmBulkItemFailure[]
  affectedCustomerIds: string[]
}

async function syncCustomerCrmStatusAfterChange(
  db: Firestore,
  customerId: string,
  params: {
    now: string
    actorUid: string
    actorEmail: string
    reason?: string
    mode: 'remove' | 'restore'
  }
): Promise<void> {
  const custRef = db.collection('customers').doc(customerId)
  const custSnap = await custRef.get()
  if (!custSnap.exists) return

  const cust = custSnap.data() as CustomerRecord
  const mgmtSnap = await db
    .collection('leadManagement')
    .where('customerId', '==', customerId)
    .get()

  const activeLeadsCount = mgmtSnap.docs.filter((d: QueryDocumentSnapshot) => {
    const m = d.data() as LeadManagementRecord
    return m.crmStatus !== 'removed' && !m.isArchived
  }).length

  if (params.mode === 'restore') {
    await custRef.update({
      crmStatus: 'active',
      crmRestoredAt: params.now,
      crmRestoredByUid: params.actorUid,
      crmRestoredByEmail: params.actorEmail,
      updatedAt: params.now,
    })
    return
  }

  // Only mark customer crmStatus='removed' when no active CRM leads remain on this customer;
  // Normal Admin verificationStatus & superAdminApprovalStatus stay 100% untouched.
  if (activeLeadsCount === 0) {
    await custRef.update({
      crmStatus: 'removed',
      crmRemovedAt: params.now,
      crmRemovedByUid: params.actorUid,
      crmRemovedByEmail: params.actorEmail,
      ...(params.reason ? { crmRemovalReason: params.reason } : {}),
      updatedAt: params.now,
    })
  } else if (cust.crmStatus === 'removed') {
    await custRef.update({ crmStatus: 'active', updatedAt: params.now })
  }
}

export async function removeLeadsFromCrm(
  db: Firestore,
  params: {
    estimateIds: string[]
    actor: SuperAdminUser
    reason?: string
    request?: Request
  }
): Promise<CrmRemovalResult> {
  const uniqueIds = Array.from(
    new Set(params.estimateIds.filter((id) => typeof id === 'string' && id.trim()))
  )
  const isBulk = uniqueIds.length > 1

  if (isBulk && !hasSuperAdminPermission(params.actor.role, 'leads:bulk_remove')) {
    return {
      bulkOperationId: `crm_rem_${Date.now()}`,
      actionType: 'remove',
      requestedCount: uniqueIds.length,
      succeededCount: 0,
      skippedCount: 0,
      failedCount: uniqueIds.length,
      succeededIds: [],
      skippedIds: [],
      failures: uniqueIds.map((estimateId) => ({
        estimateId,
        reason: `Forbidden: Role '${params.actor.role}' cannot bulk remove leads from CRM.`,
      })),
      affectedCustomerIds: [],
    }
  }

  if (!hasSuperAdminPermission(params.actor.role, 'leads:remove')) {
    return {
      bulkOperationId: `crm_rem_${Date.now()}`,
      actionType: 'remove',
      requestedCount: uniqueIds.length,
      succeededCount: 0,
      skippedCount: 0,
      failedCount: uniqueIds.length,
      succeededIds: [],
      skippedIds: [],
      failures: uniqueIds.map((estimateId) => ({
        estimateId,
        reason: `Forbidden: Role '${params.actor.role}' cannot remove leads from CRM.`,
      })),
      affectedCustomerIds: [],
    }
  }

  const canAccessAll = hasSuperAdminPermission(params.actor.role, 'leads:read_all')
  const bulkOperationId = `crm_rem_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const now = new Date().toISOString()

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: CrmBulkItemFailure[] = []
  const affectedCustomerIds = new Set<string>()
  const removedDetails: Array<{
    estimateId: string
    customerId: string
    customerName: string
    previousStageId: string
  }> = []

  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE)

    for (const estimateId of chunk) {
      try {
        const estSnap = await db.collection('estimates').doc(estimateId).get()
        if (!estSnap.exists) {
          failures.push({ estimateId, reason: 'Enquiry not found.' })
          continue
        }
        const estimate = estSnap.data() as EstimateRecord

        const mgmtRef = db.collection('leadManagement').doc(estimateId)
        const mgmtSnap = await mgmtRef.get()
        let crm: LeadManagementRecord | null = mgmtSnap.exists
          ? (mgmtSnap.data() as LeadManagementRecord)
          : null

        const customerId = crm?.customerId || buildCustomerIdFromEstimate(estimate)
        const custSnap = await db.collection('customers').doc(customerId).get()
        const customer = custSnap.exists ? (custSnap.data() as CustomerRecord) : null

        if (!customer || !isCustomerApprovedForSuperAdmin(customer)) {
          failures.push({
            estimateId,
            reason: 'Enquiry is not an approved Super Admin CRM lead.',
          })
          continue
        }

        if (!crm) {
          crm = await provisionCrmForApprovedEstimate(
            db,
            estimate,
            customer,
            params.actor.email
          )
        }

        if (!canAccessAll && crm.assignedToUid !== params.actor.uid) {
          failures.push({
            estimateId,
            reason: 'Forbidden: Sales Executive can only remove leads assigned to their account.',
          })
          continue
        }

        if (crm.crmStatus === 'removed') {
          skippedIds.push(estimateId)
          continue
        }

        const previousStageId = crm.pipelineStageId
        await mgmtRef.update({
          crmStatus: 'removed',
          removedAt: now,
          removedByUid: params.actor.uid,
          removedByEmail: params.actor.email,
          removalReason: params.reason || 'Removed from active CRM management',
          previousStageIdBeforeRemoval: previousStageId,
          updatedAt: now,
          updatedBy: params.actor.email,
        })

        // Suppress pending follow-up tasks from active queues without deleting completed history
        const tasksSnap = await db
          .collection('followUpTasks')
          .where('estimateId', '==', estimateId)
          .get()
        for (const tDoc of tasksSnap.docs) {
          const task = tDoc.data() as FollowUpTaskRecord
          if (task.status === 'Pending') {
            await tDoc.ref.update({ suppressedByCrmRemoval: true, updatedAt: now })
          }
        }

        await recordLeadActivity(db, {
          estimateId,
          customerId: customer.customerId,
          type: 'note',
          summary: `Lead removed from active Super Admin CRM by ${params.actor.email}`,
          details: params.reason
            ? `Reason: ${params.reason}`
            : 'Removed from active CRM pipeline while preserving customer and enquiry records.',
          actorUid: params.actor.uid,
          actorName: params.actor.fullName,
          actorEmail: params.actor.email,
          metadata: {
            bulkOperationId,
            previousCrmStatus: crm.crmStatus || 'active',
            newCrmStatus: 'removed',
            previousStageId,
          },
        })

        await enqueueAutomationEvent({
          db,
          eventType: 'crm.lead_removed',
          entityType: 'lead',
          entityId: estimateId,
          idempotencyKey: `crm.lead_removed:${estimateId}:${bulkOperationId}`,
          dispatchImmediately: true,
          payload: {
            bulkOperationId,
            estimateId,
            customerId: customer.customerId,
            customerName: customer.fullName,
            previousStageId,
            removalReason: params.reason || null,
            removedByUid: params.actor.uid,
            removedByEmail: params.actor.email,
            removedAt: now,
          },
        })

        affectedCustomerIds.add(customer.customerId)
        removedDetails.push({
          estimateId,
          customerId: customer.customerId,
          customerName: customer.fullName,
          previousStageId,
        })
        succeededIds.push(estimateId)
      } catch (err) {
        failures.push({
          estimateId,
          reason: err instanceof Error ? err.message : 'CRM removal failed.',
        })
      }
    }
  }

  for (const cid of affectedCustomerIds) {
    await syncCustomerCrmStatusAfterChange(db, cid, {
      now,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      reason: params.reason,
      mode: 'remove',
    })
  }

  await recordSuperAdminAuditLog({
    db,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: isBulk ? 'CRM_BULK_REMOVE_LEADS' : 'CRM_REMOVE_LEAD',
    collectionName: 'leadManagement',
    documentId: isBulk ? bulkOperationId : succeededIds[0] || bulkOperationId,
    previousData: { crmStatus: 'active' },
    updatedData: {
      bulkOperationId,
      crmStatus: 'removed',
      relatedEstimateIds: succeededIds,
      affectedCustomerIds: Array.from(affectedCustomerIds),
      removalReason: params.reason || null,
      succeededCount: succeededIds.length,
      skippedCount: skippedIds.length,
      failedCount: failures.length,
      removedDetails,
    },
    request: params.request,
  })

  return {
    bulkOperationId,
    actionType: 'remove',
    requestedCount: uniqueIds.length,
    succeededCount: succeededIds.length,
    skippedCount: skippedIds.length,
    failedCount: failures.length,
    succeededIds,
    skippedIds,
    failures,
    affectedCustomerIds: Array.from(affectedCustomerIds),
  }
}

export async function restoreLeadsToCrm(
  db: Firestore,
  params: {
    estimateIds: string[]
    actor: SuperAdminUser
    restoreStageId?: string
    request?: Request
  }
): Promise<CrmRemovalResult> {
  const uniqueIds = Array.from(
    new Set(params.estimateIds.filter((id) => typeof id === 'string' && id.trim()))
  )

  if (!hasSuperAdminPermission(params.actor.role, 'leads:restore')) {
    return {
      bulkOperationId: `crm_res_${Date.now()}`,
      actionType: 'restore',
      requestedCount: uniqueIds.length,
      succeededCount: 0,
      skippedCount: 0,
      failedCount: uniqueIds.length,
      succeededIds: [],
      skippedIds: [],
      failures: uniqueIds.map((estimateId) => ({
        estimateId,
        reason: `Forbidden: Role '${params.actor.role}' cannot restore removed CRM leads.`,
      })),
      affectedCustomerIds: [],
    }
  }

  const stages = await ensurePipelineStages(db)
  const validStageIds = new Set(stages.map((s) => s.id))
  const bulkOperationId = `crm_res_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const now = new Date().toISOString()

  const succeededIds: string[] = []
  const skippedIds: string[] = []
  const failures: CrmBulkItemFailure[] = []
  const affectedCustomerIds = new Set<string>()

  for (const estimateId of uniqueIds) {
    try {
      const estSnap = await db.collection('estimates').doc(estimateId).get()
      if (!estSnap.exists) {
        failures.push({ estimateId, reason: 'Enquiry not found.' })
        continue
      }
      const estimate = estSnap.data() as EstimateRecord
      if (estimate.isDeleted) {
        failures.push({
          estimateId,
          reason: 'Original enquiry is soft-deleted in Admin Trash and cannot be restored to active CRM.',
        })
        continue
      }

      const mgmtRef = db.collection('leadManagement').doc(estimateId)
      const mgmtSnap = await mgmtRef.get()
      if (!mgmtSnap.exists) {
        failures.push({ estimateId, reason: 'CRM record not found for this enquiry.' })
        continue
      }

      const crm = mgmtSnap.data() as LeadManagementRecord
      const custSnap = await db.collection('customers').doc(crm.customerId).get()
      const customer = custSnap.exists ? (custSnap.data() as CustomerRecord) : null

      // Do not allow CRM restoration if Normal Admin verification or approval was revoked/rejected
      if (!customer || !isCustomerApprovedForSuperAdmin(customer)) {
        failures.push({
          estimateId,
          reason:
            'Cannot restore to CRM: Normal Admin verification or Super Admin approval is no longer active.',
        })
        continue
      }

      if (crm.crmStatus !== 'removed') {
        skippedIds.push(estimateId)
        continue
      }

      const targetStageId =
        params.restoreStageId && validStageIds.has(params.restoreStageId)
          ? params.restoreStageId
          : crm.previousStageIdBeforeRemoval && validStageIds.has(crm.previousStageIdBeforeRemoval)
            ? crm.previousStageIdBeforeRemoval
            : 'new-lead'
      const targetStage = stages.find((s) => s.id === targetStageId) || stages[0]

      await mgmtRef.update({
        crmStatus: 'active',
        pipelineStageId: targetStage.id,
        pipelineStageName: targetStage.name,
        restoredAt: now,
        restoredByUid: params.actor.uid,
        restoredByEmail: params.actor.email,
        updatedAt: now,
        updatedBy: params.actor.email,
      })

      // Un-suppress pending follow-up tasks when restored
      const tasksSnap = await db
        .collection('followUpTasks')
        .where('estimateId', '==', estimateId)
        .get()
      for (const tDoc of tasksSnap.docs) {
        const task = tDoc.data() as FollowUpTaskRecord
        if (task.status === 'Pending' && task.suppressedByCrmRemoval) {
          await tDoc.ref.update({ suppressedByCrmRemoval: false, updatedAt: now })
        }
      }

      await recordLeadActivity(db, {
        estimateId,
        customerId: customer.customerId,
        type: 'note',
        summary: `Lead restored to active Super Admin CRM by ${params.actor.email}`,
        details: `Restored to pipeline stage: ${targetStage.name}`,
        actorUid: params.actor.uid,
        actorName: params.actor.fullName,
        actorEmail: params.actor.email,
        metadata: {
          bulkOperationId,
          previousCrmStatus: 'removed',
          newCrmStatus: 'active',
          restoredStageId: targetStage.id,
        },
      })

      await enqueueAutomationEvent({
        db,
        eventType: 'crm.lead_restored',
        entityType: 'lead',
        entityId: estimateId,
        idempotencyKey: `crm.lead_restored:${estimateId}:${bulkOperationId}`,
        dispatchImmediately: true,
        payload: {
          bulkOperationId,
          estimateId,
          customerId: customer.customerId,
          customerName: customer.fullName,
          restoredStageId: targetStage.id,
          restoredByUid: params.actor.uid,
          restoredByEmail: params.actor.email,
          restoredAt: now,
        },
      })

      affectedCustomerIds.add(customer.customerId)
      succeededIds.push(estimateId)
    } catch (err) {
      failures.push({
        estimateId,
        reason: err instanceof Error ? err.message : 'CRM restoration failed.',
      })
    }
  }

  for (const cid of affectedCustomerIds) {
    await syncCustomerCrmStatusAfterChange(db, cid, {
      now,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      mode: 'restore',
    })
  }

  await recordSuperAdminAuditLog({
    db,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: uniqueIds.length > 1 ? 'CRM_BULK_RESTORE_LEADS' : 'CRM_RESTORE_LEAD',
    collectionName: 'leadManagement',
    documentId: uniqueIds.length > 1 ? bulkOperationId : succeededIds[0] || bulkOperationId,
    previousData: { crmStatus: 'removed' },
    updatedData: {
      bulkOperationId,
      crmStatus: 'active',
      relatedEstimateIds: succeededIds,
      affectedCustomerIds: Array.from(affectedCustomerIds),
      succeededCount: succeededIds.length,
      skippedCount: skippedIds.length,
      failedCount: failures.length,
    },
    request: params.request,
  })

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
    affectedCustomerIds: Array.from(affectedCustomerIds),
  }
}
