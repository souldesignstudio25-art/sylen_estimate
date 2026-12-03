if (typeof window !== 'undefined') {
  throw new Error('CRM server module cannot execute on the client side.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase/admin'
import { enqueueAutomationEvent } from '@/lib/super-admin/n8n-server'
import { normalizeCustomerMobileKey } from '@/lib/utils/phone'
import type { EstimateRecord, LeadStatus } from '@/types'
import type {
  CustomerRecord,
  EnrichedLeadRecord,
  LeadActivityRecord,
  LeadActivityType,
  LeadManagementRecord,
  LeadPriority,
  PipelineStage,
  SuperAdminSettings,
} from '@/types/super-admin'

export const DEFAULT_PIPELINE_STAGES: Omit<PipelineStage, 'updatedAt'>[] = [
  {
    id: 'new-lead',
    name: 'New Enquiry',
    slug: 'new-lead',
    order: 1,
    color: '#38bdf8',
    isTerminal: false,
    terminalType: 'none',
    defaultSlaHours: 4,
    isActive: true,
  },
  {
    id: 'contacted',
    name: 'Contacted',
    slug: 'contacted',
    order: 2,
    color: '#818cf8',
    isTerminal: false,
    terminalType: 'none',
    defaultSlaHours: 24,
    isActive: true,
  },
  {
    id: 'qualified',
    name: 'Qualified / Discovery',
    slug: 'qualified',
    order: 3,
    color: '#c084fc',
    isTerminal: false,
    terminalType: 'none',
    defaultSlaHours: 48,
    isActive: true,
  },
  {
    id: 'consultation-scheduled',
    name: 'Consultation Scheduled',
    slug: 'consultation-scheduled',
    order: 4,
    color: '#f59e0b',
    isTerminal: false,
    terminalType: 'none',
    defaultSlaHours: 72,
    isActive: true,
  },
  {
    id: 'proposal-sent',
    name: 'Proposal Sent',
    slug: 'proposal-sent',
    order: 5,
    color: '#fb923c',
    isTerminal: false,
    terminalType: 'none',
    defaultSlaHours: 96,
    isActive: true,
  },
  {
    id: 'converted',
    name: 'Won / Converted',
    slug: 'converted',
    order: 6,
    color: '#10b981',
    isTerminal: true,
    terminalType: 'won',
    defaultSlaHours: 0,
    isActive: true,
  },
  {
    id: 'lost',
    name: 'Closed / Lost',
    slug: 'lost',
    order: 7,
    color: '#f43f5e',
    isTerminal: true,
    terminalType: 'lost',
    defaultSlaHours: 0,
    isActive: true,
  },
]

export const DEFAULT_SUPER_ADMIN_SETTINGS: Omit<SuperAdminSettings, 'updatedAt'> = {
  businessName: 'SYLEN DESIGNS',
  defaultResponseSlaHours: 4,
  highValueThresholdInr: 1500000,
  duplicateDetectionEnabled: true,
  autoAssignNewLeads: false,
  n8nEnabled: false,
  staleLeadDays: 7,
}

export function normalizePhoneForMatching(
  phone?: string,
  countryHint?: string,
  dialCode?: string
): string {
  if (!phone) return ''
  const normalized = normalizeCustomerMobileKey(phone, countryHint, dialCode)
  return normalized.isValid ? normalized.normalizedDigitsKey : ''
}

export function normalizeEmailForMatching(email?: string): string {
  if (!email) return ''
  return email.trim().toLowerCase()
}

export function normalizeNameForMatching(name?: string): string {
  if (!name) return ''
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function formatEnquiryCategoryLabel(estimate: Partial<EstimateRecord>): string {
  if (estimate.projectCategory === 'exterior') {
    if (estimate.exteriorService === 'customization-rooms') return 'Architecture · Customization Cost'
    if (estimate.exteriorService === 'construction-cost') return 'Architecture · Construction Cost'
    if (estimate.exteriorService === 'design-cost') return 'Architecture · Design Cost'
    return 'Architecture'
  }
  return estimate.spaceSelectionMode === 'custom'
    ? 'Interior · Custom Spaces'
    : 'Interior Design'
}

export function isCustomerApprovedForSuperAdmin(
  customer?: CustomerRecord | null
): boolean {
  if (!customer || customer.mergedIntoCustomerId || customer.isDeleted) return false
  return (
    customer.superAdminApprovalStatus === 'approved' &&
    customer.verificationStatus === 'verified'
  )
}

export function mapLeadStatusToStageId(status: LeadStatus | string | undefined): string {
  switch (status) {
    case 'Contacted':
      return 'contacted'
    case 'Follow-up Required':
      return 'qualified'
    case 'Consultation Scheduled':
      return 'consultation-scheduled'
    case 'Proposal Sent':
      return 'proposal-sent'
    case 'Converted':
      return 'converted'
    case 'Closed':
    case 'Not Interested':
      return 'lost'
    case 'New':
    default:
      return 'new-lead'
  }
}

export function mapStageIdToLeadStatus(stageId: string): LeadStatus {
  switch (stageId) {
    case 'contacted':
      return 'Contacted'
    case 'qualified':
      return 'Follow-up Required'
    case 'consultation-scheduled':
      return 'Consultation Scheduled'
    case 'proposal-sent':
      return 'Proposal Sent'
    case 'converted':
      return 'Converted'
    case 'lost':
      return 'Closed'
    case 'new-lead':
    default:
      return 'New'
  }
}

export async function ensurePipelineStages(db: Firestore): Promise<PipelineStage[]> {
  const snap = await db.collection('pipelineStages').get()
  const now = new Date().toISOString()

  if (snap.empty) {
    const batch = db.batch()
    const created: PipelineStage[] = []
    for (const stage of DEFAULT_PIPELINE_STAGES) {
      const full: PipelineStage = { ...stage, updatedAt: now, updatedBy: 'system' }
      batch.set(db.collection('pipelineStages').doc(stage.id), full)
      created.push(full)
    }
    await batch.commit()
    return created.sort((a, b) => a.order - b.order)
  }

  return snap.docs
    .map((doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }) as PipelineStage)
    .filter((s) => s.isActive !== false)
    .sort((a, b) => a.order - b.order)
}

export async function getSuperAdminSettings(db: Firestore): Promise<SuperAdminSettings> {
  const doc = await db.collection('superAdminSettings').doc('crm').get()
  if (!doc.exists) {
    return {
      ...DEFAULT_SUPER_ADMIN_SETTINGS,
      updatedAt: new Date().toISOString(),
    }
  }
  return {
    ...DEFAULT_SUPER_ADMIN_SETTINGS,
    ...(doc.data() as Partial<SuperAdminSettings>),
    updatedAt: (doc.data()?.updatedAt as string) || new Date().toISOString(),
  }
}

export async function recordLeadActivity(
  db: Firestore,
  params: {
    estimateId: string
    customerId?: string
    type: LeadActivityType
    summary: string
    details?: string
    actorUid: string
    actorName: string
    actorEmail: string
    metadata?: Record<string, unknown>
  }
): Promise<LeadActivityRecord> {
  const now = new Date().toISOString()
  const activityId = `act_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const record: LeadActivityRecord = {
    activityId,
    estimateId: params.estimateId,
    customerId: params.customerId,
    type: params.type,
    summary: params.summary,
    details: params.details,
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorEmail: params.actorEmail,
    metadata: params.metadata,
    createdAt: now,
  }
  await db.collection('leadActivities').doc(activityId).set(record)
  return record
}

export function buildCustomerIdFromEstimate(estimate: EstimateRecord): string {
  const norm = normalizeCustomerMobileKey(
    estimate.e164PhoneNumber || estimate.mobileNumber,
    estimate.country,
    estimate.countryCode
  )
  if (norm.isValid && norm.normalizedDigitsKey) {
    const hash = crypto.createHash('sha1').update(norm.normalizedDigitsKey).digest('hex').slice(0, 14)
    return `cust_${hash}`
  }
  // Fallback strictly per-estimate when phone number is invalid so invalid numbers never merge unrelated leads
  const fallbackHash = crypto
    .createHash('sha1')
    .update(`invalid:${estimate.estimateId}`)
    .digest('hex')
    .slice(0, 14)
  return `cust_inv_${fallbackHash}`
}

async function recordGatewayAudit(
  db: Firestore,
  params: {
    adminUid: string
    adminEmail: string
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
        adminUid: params.adminUid,
        adminEmail: params.adminEmail,
        scope: 'admin',
        action: params.action,
        collectionName: 'customers',
        documentId: params.documentId,
        previousData: params.previousData ?? null,
        updatedData: params.updatedData ?? null,
        timestamp: new Date().toISOString(),
      })
  } catch (err) {
    console.error('Failed to record gateway audit log:', err)
  }
}

export async function findOrCreateCustomerForEstimate(
  db: Firestore,
  estimate: EstimateRecord
): Promise<{ customer: CustomerRecord; createdNewGroup: boolean; newlyAttached: boolean }> {
  const phoneNorm = normalizeCustomerMobileKey(
    estimate.e164PhoneNumber || estimate.mobileNumber,
    estimate.country,
    estimate.countryCode
  )
  const normalizedPhone = phoneNorm.isValid ? phoneNorm.normalizedDigitsKey : ''
  const normalizedEmail = normalizeEmailForMatching(estimate.email)
  const normalizedName = normalizeNameForMatching(estimate.fullName)
  const categoryLabel = formatEnquiryCategoryLabel(estimate)
  const now = estimate.createdAt || new Date().toISOString()

  let matchedDoc: QueryDocumentSnapshot | null = null

  // Primary customer grouping key MUST be validated normalized mobile number — never email alone
  if (normalizedPhone) {
    const byPhone = await db
      .collection('customers')
      .where('normalizedPhone', '==', normalizedPhone)
      .limit(1)
      .get()
    if (!byPhone.empty) {
      matchedDoc = byPhone.docs[0]
    }
  }

  if (matchedDoc) {
    let targetRef = matchedDoc.ref
    let existing = matchedDoc.data() as CustomerRecord

    if (existing.mergedIntoCustomerId) {
      const targetSnap = await db.collection('customers').doc(existing.mergedIntoCustomerId).get()
      if (targetSnap.exists) {
        targetRef = targetSnap.ref
        existing = targetSnap.data() as CustomerRecord
      }
    }

    const prevLinked = Array.isArray(existing.linkedEstimateIds)
      ? existing.linkedEstimateIds
      : []
    const alreadyLinked = prevLinked.includes(estimate.estimateId)
    if (alreadyLinked) {
      return { customer: existing, createdNewGroup: false, newlyAttached: false }
    }

    const nextLinked = [...prevLinked, estimate.estimateId]
    const nextCategories = Array.from(
      new Set([...(existing.enquiryCategories || []), categoryLabel])
    )

    const updated: Partial<CustomerRecord> = {
      linkedEstimateIds: nextLinked,
      enquiryCategories: nextCategories,
      totalEnquiries: Math.max((existing.totalEnquiries || 0) + 1, nextLinked.length),
      activeEnquiries:
        (existing.activeEnquiries || 0) +
        (estimate.leadStatus === 'Converted' || estimate.leadStatus === 'Closed' ? 0 : 1),
      convertedEnquiries:
        (existing.convertedEnquiries || 0) + (estimate.leadStatus === 'Converted' ? 1 : 0),
      totalEstimatedMin: (existing.totalEstimatedMin || 0) + (estimate.estimatedMinPrice || 0),
      totalEstimatedMax: (existing.totalEstimatedMax || 0) + (estimate.estimatedMaxPrice || 0),
      lastEnquiryAt:
        new Date(now).getTime() > new Date(existing.lastEnquiryAt || 0).getTime()
          ? now
          : existing.lastEnquiryAt,
      verificationStatus: existing.verificationStatus || 'pending',
      superAdminApprovalStatus: existing.superAdminApprovalStatus || 'not_approved',
      ...(existing.isDeleted
        ? {
            isDeleted: true,
            needsDeletionReview: true,
            lastEnquiryWhileDeletedAt: now,
            lastNewEstimateWhileDeletedId: estimate.estimateId,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    }

    if (
      normalizedEmail &&
      normalizedEmail !== existing.normalizedEmail &&
      !existing.additionalEmails?.includes(normalizedEmail)
    ) {
      updated.additionalEmails = [...(existing.additionalEmails || []), normalizedEmail]
    }

    const displayPhone = phoneNorm.isValid
      ? phoneNorm.canonicalE164
      : estimate.e164PhoneNumber || estimate.mobileNumber
    if (
      displayPhone &&
      displayPhone !== existing.primaryPhone &&
      !existing.additionalPhones?.includes(displayPhone)
    ) {
      updated.additionalPhones = [...(existing.additionalPhones || []), displayPhone]
    }

    await targetRef.update(updated)
    return {
      customer: { ...existing, ...updated },
      createdNewGroup: false,
      newlyAttached: true,
    }
  }

  // Deterministic document ID keyed by normalized mobile hash
  const customerId = buildCustomerIdFromEstimate(estimate)
  const existingById = await db.collection('customers').doc(customerId).get()
  if (existingById.exists) {
    const existing = existingById.data() as CustomerRecord
    const prevLinked = Array.isArray(existing.linkedEstimateIds)
      ? existing.linkedEstimateIds
      : []
    if (!prevLinked.includes(estimate.estimateId)) {
      const nextLinked = [...prevLinked, estimate.estimateId]
      const updated: Partial<CustomerRecord> = {
        linkedEstimateIds: nextLinked,
        enquiryCategories: Array.from(
          new Set([...(existing.enquiryCategories || []), categoryLabel])
        ),
        totalEnquiries: Math.max((existing.totalEnquiries || 0) + 1, nextLinked.length),
        totalEstimatedMin: (existing.totalEstimatedMin || 0) + (estimate.estimatedMinPrice || 0),
        totalEstimatedMax: (existing.totalEstimatedMax || 0) + (estimate.estimatedMaxPrice || 0),
        lastEnquiryAt:
          new Date(now).getTime() > new Date(existing.lastEnquiryAt || 0).getTime()
            ? now
            : existing.lastEnquiryAt,
        ...(existing.isDeleted
          ? {
              isDeleted: true,
              needsDeletionReview: true,
              lastEnquiryWhileDeletedAt: now,
              lastNewEstimateWhileDeletedId: estimate.estimateId,
            }
          : {}),
        updatedAt: new Date().toISOString(),
      }
      await existingById.ref.update(updated)
      return {
        customer: { ...existing, ...updated },
        createdNewGroup: false,
        newlyAttached: true,
      }
    }
    return { customer: existing, createdNewGroup: false, newlyAttached: false }
  }

  const newCustomer: CustomerRecord = {
    customerId,
    fullName: estimate.fullName,
    normalizedName,
    primaryPhone: phoneNorm.isValid
      ? phoneNorm.canonicalE164
      : estimate.e164PhoneNumber || estimate.mobileNumber,
    originalMobileNumber: estimate.mobileNumber || estimate.e164PhoneNumber,
    normalizedPhone,
    ...(phoneNorm.isValid ? { whatsappNumber: phoneNorm.whatsappDigits } : {}),
    additionalPhones: [],
    ...(estimate.email ? { primaryEmail: estimate.email, normalizedEmail } : {}),
    additionalEmails: [],
    country: estimate.country,
    countryCode: estimate.countryCode,
    linkedEstimateIds: [estimate.estimateId],
    enquiryCategories: [categoryLabel],
    tags: [],
    totalEnquiries: 1,
    activeEnquiries:
      estimate.leadStatus === 'Converted' || estimate.leadStatus === 'Closed' ? 0 : 1,
    convertedEnquiries: estimate.leadStatus === 'Converted' ? 1 : 0,
    totalEstimatedMin: estimate.estimatedMinPrice || 0,
    totalEstimatedMax: estimate.estimatedMaxPrice || 0,
    verifiedRevenueAmount: null,
    lastEnquiryAt: now,
    firstEnquiryAt: now,
    verificationStatus: 'pending',
    contactAttemptsCount: 0,
    superAdminApprovalStatus: 'not_approved',
    duplicateCandidateIds: [],
    createdAt: now,
    updatedAt: new Date().toISOString(),
  }

  await db.collection('customers').doc(customerId).set(newCustomer)
  return { customer: newCustomer, createdNewGroup: true, newlyAttached: true }
}

/**
 * Provisions or preserves a Super Admin `leadManagement/{estimateId}` CRM record
 * ONLY when called for an explicitly approved customer group.
 */
export async function provisionCrmForApprovedEstimate(
  db: Firestore,
  estimate: EstimateRecord,
  customer: CustomerRecord,
  actorEmail = 'system'
): Promise<LeadManagementRecord> {
  const crmRef = db.collection('leadManagement').doc(estimate.estimateId)
  const existingSnap = await crmRef.get()
  const now = new Date().toISOString()

  if (existingSnap.exists) {
    const existing = existingSnap.data() as LeadManagementRecord
    if (existing.customerId !== customer.customerId) {
      await crmRef.update({ customerId: customer.customerId, updatedAt: now })
      return { ...existing, customerId: customer.customerId, updatedAt: now }
    }
    return existing
  }

  const [stages, settings] = await Promise.all([
    ensurePipelineStages(db),
    getSuperAdminSettings(db),
  ])

  const stageId = mapLeadStatusToStageId(estimate.leadStatus)
  const stageObj = stages.find((s) => s.id === stageId) || stages[0]
  const createdAt = estimate.createdAt || now
  const maxEst = estimate.estimatedMaxPrice || 0

  const priority: LeadPriority =
    maxEst >= settings.highValueThresholdInr
      ? 'Hot'
      : maxEst >= settings.highValueThresholdInr * 0.4
        ? 'Warm'
        : 'Cold'

  const slaHours = stageObj?.defaultSlaHours || settings.defaultResponseSlaHours || 4
  const slaDueAt = new Date(new Date(createdAt).getTime() + slaHours * 3600_000).toISOString()

  const isHeldRemoved = customer.crmStatus === 'removed'
  const crmRecord: LeadManagementRecord = {
    estimateId: estimate.estimateId,
    customerId: customer.customerId,
    pipelineStageId: stageObj.id,
    pipelineStageName: stageObj.name,
    priority,
    ...(customer.leadOwnerUid ? { assignedToUid: customer.leadOwnerUid, assignedToName: customer.leadOwnerName } : {}),
    tags: [
      estimate.projectCategory === 'exterior' ? 'Architecture' : 'Interior',
      ...(estimate.exteriorService ? [estimate.exteriorService] : []),
    ],
    source: estimate.source || 'SYLEN ENQUIRIES Web Platform',
    slaDueAt,
    firstResponseAt: undefined,
    firstResponseMinutes: null,
    verifiedContractAmount: null,
    revenueVerified: false,
    isArchived: false,
    crmStatus: isHeldRemoved ? 'removed' : 'active',
    ...(isHeldRemoved
      ? {
          removedAt: customer.crmRemovedAt || now,
          removedByUid: customer.crmRemovedByUid,
          removedByEmail: customer.crmRemovedByEmail,
          removalReason:
            customer.crmRemovalReason ||
            'Held in Removed Leads: customer was previously removed from CRM.',
        }
      : {}),
    createdAt,
    updatedAt: now,
    updatedBy: actorEmail,
  }

  await crmRef.set(crmRecord)
  return crmRecord
}

/**
 * Gateway hook executed on public estimate submission (`POST /api/estimates`).
 * NEVER publishes new unapproved enquiries to Super Admin CRM or fires executive n8n events.
 * Only if the matching normalized mobile-number group is ALREADY approved (`superAdminApprovalStatus === 'approved'`)
 * does this automatically attach the new opportunity into the Super Admin dossier and emit `customer.new_enquiry_received`.
 */
export async function syncLeadOnEstimateCreated(estimate: EstimateRecord): Promise<void> {
  const db = getAdminDb()
  if (!db) return

  try {
    const { customer, createdNewGroup, newlyAttached } =
      await findOrCreateCustomerForEstimate(db, estimate)

    if (createdNewGroup) {
      await recordGatewayAudit(db, {
        adminUid: 'public_estimator',
        adminEmail: 'public@sylen.enquiries',
        action: 'CUSTOMER_GROUP_CREATED',
        documentId: customer.customerId,
        updatedData: {
          estimateId: estimate.estimateId,
          normalizedPhone: customer.normalizedPhone,
          verificationStatus: customer.verificationStatus,
          superAdminApprovalStatus: customer.superAdminApprovalStatus,
        },
      })
    } else if (newlyAttached) {
      await recordGatewayAudit(db, {
        adminUid: 'public_estimator',
        adminEmail: 'public@sylen.enquiries',
        action: isCustomerApprovedForSuperAdmin(customer)
          ? 'APPROVED_CUSTOMER_NEW_ENQUIRY_ATTACHED'
          : 'ENQUIRY_ATTACHED_TO_GROUP',
        documentId: customer.customerId,
        updatedData: {
          estimateId: estimate.estimateId,
          totalEnquiries: customer.totalEnquiries,
          superAdminApprovalStatus: customer.superAdminApprovalStatus,
        },
      })
    }

    // GATEWAY CHECK: Stop if customer is pending, verified-not-approved, rejected, or soft-deleted
    if (customer.isDeleted) {
      await recordGatewayAudit(db, {
        adminUid: 'public_estimator',
        adminEmail: 'public@sylen.enquiries',
        action: 'NEW_ENQUIRY_ON_DELETED_VERIFICATION_GROUP',
        documentId: customer.customerId,
        updatedData: {
          estimateId: estimate.estimateId,
          normalizedPhone: customer.normalizedPhone,
          needsDeletionReview: true,
        },
      })
      return
    }
    if (!isCustomerApprovedForSuperAdmin(customer)) {
      return
    }

    // Future enquiry from an ALREADY APPROVED customer:
    // If customer's CRM was previously removed, attach to group & hold in removed state (never silently restore into active CRM).
    const crm = await provisionCrmForApprovedEstimate(
      db,
      estimate,
      customer,
      'system:approved_customer_repeat_enquiry'
    )

    // Sync repeat enquiry from already-approved customer into standalone Super Admin Express backend
    // Include all valid linked estimates so historical references self-heal if an earlier sync was missed
    const allCustomerEstimates: EstimateRecord[] = [estimate]
    const seenEstIds = new Set<string>([estimate.estimateId])
    for (const linkedId of customer.linkedEstimateIds || []) {
      if (seenEstIds.has(linkedId)) continue
      try {
        const linkedSnap = await db.collection('estimates').doc(linkedId).get()
        if (linkedSnap.exists) {
          const linkedEst = linkedSnap.data() as EstimateRecord
          if (!linkedEst.isDeleted) {
            allCustomerEstimates.push(linkedEst)
            seenEstIds.add(linkedId)
          }
        }
      } catch {
        // continue with remaining estimates
      }
    }

    const { queueApprovedCustomerNewEnquirySync } = await import('@/lib/integrations/super-admin-sync')
    await queueApprovedCustomerNewEnquirySync(db, {
      customer,
      estimate,
      allEstimates: allCustomerEstimates,
    }).catch((syncErr) =>
      console.error('Non-blocking Super Admin repeat enquiry sync error:', syncErr)
    )

    if (customer.crmStatus === 'removed') {
      await recordLeadActivity(db, {
        estimateId: estimate.estimateId,
        customerId: customer.customerId,
        type: 'customer_linked',
        summary: `New repeat enquiry attached to removed CRM customer ${customer.fullName} (held in Removed Leads)`,
        details: `Previous removal preserved. Explicitly click 'Restore to CRM' to reactivate.`,
        actorUid: 'system',
        actorName: 'SYLEN Platform',
        actorEmail: 'system@sdesign.co.in',
        metadata: {
          customerId: customer.customerId,
          crmStatus: 'removed',
        },
      })
      await recordGatewayAudit(db, {
        adminUid: 'system',
        adminEmail: 'system@sdesign.co.in',
        action: 'FUTURE_ENQUIRY_HELD_CRM_REMOVED',
        documentId: customer.customerId,
        updatedData: { estimateId: estimate.estimateId, crmStatus: 'removed' },
      })
      return
    }

    await recordLeadActivity(db, {
      estimateId: estimate.estimateId,
      customerId: customer.customerId,
      type: 'customer_linked',
      summary: `New repeat enquiry automatically attached to approved customer ${customer.fullName}`,
      details: `Category: ${estimate.projectCategory}, Range: INR ${(estimate.estimatedMinPrice || 0).toLocaleString('en-IN')} - ${(estimate.estimatedMaxPrice || 0).toLocaleString('en-IN')}`,
      actorUid: 'system',
      actorName: 'SYLEN Platform',
      actorEmail: 'system@sdesign.co.in',
      metadata: {
        customerId: customer.customerId,
        stageId: crm.pipelineStageId,
        priority: crm.priority,
      },
    })

    await enqueueAutomationEvent({
      eventType: 'customer.new_enquiry_received',
      entityType: 'lead',
      entityId: estimate.estimateId,
      idempotencyKey: `customer.new_enquiry_received:${estimate.estimateId}`,
      dispatchImmediately: true,
      payload: {
        customerId: customer.customerId,
        customerName: customer.fullName,
        normalizedPhone: customer.normalizedPhone,
        estimateId: estimate.estimateId,
        category: formatEnquiryCategoryLabel(estimate),
        estimatedMinPrice: estimate.estimatedMinPrice,
        estimatedMaxPrice: estimate.estimatedMaxPrice,
        currency: estimate.currency,
        totalEnquiries: customer.totalEnquiries,
        createdAt: estimate.createdAt,
      },
    })
  } catch (err) {
    console.error(
      'Non-blocking gateway sync failed for estimate:',
      estimate.estimateId,
      err
    )
  }
}

/**
 * Resolves CRM & customer context for a single estimate INSIDE Super Admin endpoints.
 * Strictly returns null if the customer group is NOT approved (`superAdminApprovalStatus !== 'approved'`),
 * ensuring pending or rejected enquiries never leak or get lazily provisioned into Super Admin.
 */
export async function ensureLeadCrmForEstimate(
  db: Firestore,
  estimate: EstimateRecord
): Promise<{ crm: LeadManagementRecord; customer: CustomerRecord } | null> {
  const crmSnap = await db.collection('leadManagement').doc(estimate.estimateId).get()

  let customer: CustomerRecord | null = null
  if (crmSnap.exists) {
    const crmData = crmSnap.data() as LeadManagementRecord
    if (crmData.customerId) {
      const custSnap = await db.collection('customers').doc(crmData.customerId).get()
      if (custSnap.exists) {
        customer = custSnap.data() as CustomerRecord
      }
    }
  }

  if (!customer) {
    const derivedId = buildCustomerIdFromEstimate(estimate)
    const custByIdSnap = await db.collection('customers').doc(derivedId).get()
    if (custByIdSnap.exists) {
      customer = custByIdSnap.data() as CustomerRecord
    }
  }

  if (!isCustomerApprovedForSuperAdmin(customer) || !customer) {
    return null
  }

  const crm = crmSnap.exists
    ? (crmSnap.data() as LeadManagementRecord)
    : await provisionCrmForApprovedEstimate(db, estimate, customer, 'system:sync')

  return { crm, customer }
}

/**
 * Loads ONLY approved Super Admin customers and their associated estimates (`superAdminApprovalStatus === 'approved'`).
 * Pending and rejected customer groups are strictly excluded on the server.
 */
export async function loadEnrichedLeads(
  db: Firestore,
  options?: { crmStatus?: 'active' | 'removed' | 'all' }
): Promise<{
  leads: EnrichedLeadRecord[]
  stages: PipelineStage[]
  customersMap: Map<string, CustomerRecord>
  activeCount: number
  removedCount: number
}> {
  const filterMode = options?.crmStatus ?? 'active'
  const [estimatesSnap, leadMgmtSnap, customersSnap, stages] = await Promise.all([
    db.collection('estimates').where('isDeleted', '==', false).get(),
    db.collection('leadManagement').get(),
    db.collection('customers').get(),
    ensurePipelineStages(db),
  ])

  const mgmtMap = new Map<string, LeadManagementRecord>()
  leadMgmtSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
    mgmtMap.set(doc.id, doc.data() as LeadManagementRecord)
  })

  const approvedCustomersMap = new Map<string, CustomerRecord>()
  const estimateToCustomerMap = new Map<string, CustomerRecord>()

  customersSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
    const cust = doc.data() as CustomerRecord
    if (isCustomerApprovedForSuperAdmin(cust)) {
      approvedCustomersMap.set(cust.customerId, cust)
      if (Array.isArray(cust.linkedEstimateIds)) {
        cust.linkedEstimateIds.forEach((eid) => {
          estimateToCustomerMap.set(eid, cust)
        })
      }
    }
  })

  const stageById = new Map(stages.map((s) => [s.id, s]))

  const allApprovedLeads: EnrichedLeadRecord[] = []
  estimatesSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
    const est = doc.data() as EstimateRecord
    const existingMgmt = mgmtMap.get(est.estimateId)
    const approvedCustomer =
      (existingMgmt?.customerId ? approvedCustomersMap.get(existingMgmt.customerId) : undefined) ||
      estimateToCustomerMap.get(est.estimateId)

    // Strict Super Admin Gateway Enforcement: exclude pending, rejected, or unapproved leads
    if (!approvedCustomer) {
      return
    }

    const fallbackStageId = mapLeadStatusToStageId(est.leadStatus)
    const fallbackStage = stageById.get(fallbackStageId) || stages[0]

    const crm: LeadManagementRecord = existingMgmt || {
      estimateId: est.estimateId,
      customerId: approvedCustomer.customerId,
      pipelineStageId: fallbackStage.id,
      pipelineStageName: fallbackStage.name,
      priority: 'Warm',
      assignedToName: est.assignedTo,
      tags: [est.projectCategory === 'exterior' ? 'Architecture' : 'Interior'],
      source: est.source || 'SYLEN ENQUIRIES Web Platform',
      verifiedContractAmount: null,
      revenueVerified: false,
      isArchived: false,
      crmStatus: approvedCustomer.crmStatus === 'removed' ? 'removed' : 'active',
      createdAt: est.createdAt,
      updatedAt: est.updatedAt || est.createdAt,
    }

    allApprovedLeads.push({
      estimateId: est.estimateId,
      fullName: est.fullName,
      e164PhoneNumber: est.e164PhoneNumber,
      email: est.email,
      country: est.country,
      projectCategory: est.projectCategory,
      exteriorService: est.exteriorService,
      finishLevel: est.finishLevel,
      estimatedMinPrice: est.estimatedMinPrice || 0,
      estimatedMaxPrice: est.estimatedMaxPrice || 0,
      currency: est.currency || 'INR',
      pricingConfigured: est.pricingConfigured ?? true,
      leadStatus: est.leadStatus,
      contactStatus: est.contactStatus || 'Pending',
      createdAt: est.createdAt,
      updatedAt: est.updatedAt || est.createdAt,
      source: est.source || 'SYLEN ENQUIRIES Web Platform',
      adminNotes: est.adminNotes,
      isDeleted: est.isDeleted,
      crm,
      customer: approvedCustomer,
    })
  })

  const activeCount = allApprovedLeads.filter((l) => l.crm.crmStatus !== 'removed').length
  const removedCount = allApprovedLeads.filter((l) => l.crm.crmStatus === 'removed').length

  const leads =
    filterMode === 'all'
      ? allApprovedLeads
      : filterMode === 'removed'
        ? allApprovedLeads.filter((l) => l.crm.crmStatus === 'removed')
        : allApprovedLeads.filter((l) => l.crm.crmStatus !== 'removed')

  leads.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  return { leads, stages, customersMap: approvedCustomersMap, activeCount, removedCount }
}
