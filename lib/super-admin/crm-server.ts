if (typeof window !== 'undefined') {
  throw new Error('CRM server module cannot execute on the client side.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase/admin'
import { enqueueAutomationEvent } from '@/lib/super-admin/n8n-server'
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

export function normalizePhoneForMatching(phone?: string): string {
  if (!phone) return ''
  const trimmed = phone.trim()
  const digits = trimmed.replace(/\D/g, '')
  return digits
}

export function normalizeEmailForMatching(email?: string): string {
  if (!email) return ''
  return email.trim().toLowerCase()
}

export function normalizeNameForMatching(name?: string): string {
  if (!name) return ''
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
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
  const phoneKey = normalizePhoneForMatching(estimate.e164PhoneNumber || estimate.mobileNumber)
  const emailKey = normalizeEmailForMatching(estimate.email)
  const seed = phoneKey || emailKey || estimate.estimateId
  const hash = crypto.createHash('sha1').update(seed).digest('hex').slice(0, 14)
  return `cust_${hash}`
}

export async function findOrCreateCustomerForEstimate(
  db: Firestore,
  estimate: EstimateRecord
): Promise<CustomerRecord> {
  const normalizedPhone = normalizePhoneForMatching(
    estimate.e164PhoneNumber || estimate.mobileNumber
  )
  const normalizedEmail = normalizeEmailForMatching(estimate.email)
  const normalizedName = normalizeNameForMatching(estimate.fullName)
  const now = estimate.createdAt || new Date().toISOString()

  let matchedDoc: QueryDocumentSnapshot | null = null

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

  if (!matchedDoc && normalizedEmail) {
    const byEmail = await db
      .collection('customers')
      .where('normalizedEmail', '==', normalizedEmail)
      .limit(1)
      .get()
    if (!byEmail.empty) {
      matchedDoc = byEmail.docs[0]
    }
  }

  if (matchedDoc) {
    const existing = matchedDoc.data() as CustomerRecord
    // Resolve merge forwarding chain if previously merged
    if (existing.mergedIntoCustomerId) {
      const targetSnap = await db.collection('customers').doc(existing.mergedIntoCustomerId).get()
      if (targetSnap.exists) {
        return targetSnap.data() as CustomerRecord
      }
    }

    const updated: Partial<CustomerRecord> = {
      totalEnquiries: (existing.totalEnquiries || 0) + 1,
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
      updatedAt: new Date().toISOString(),
    }

    if (
      normalizedEmail &&
      normalizedEmail !== existing.normalizedEmail &&
      !existing.additionalEmails?.includes(normalizedEmail)
    ) {
      updated.additionalEmails = [...(existing.additionalEmails || []), normalizedEmail]
    }
    if (
      normalizedPhone &&
      normalizedPhone !== existing.normalizedPhone &&
      !existing.additionalPhones?.includes(estimate.e164PhoneNumber)
    ) {
      updated.additionalPhones = [...(existing.additionalPhones || []), estimate.e164PhoneNumber]
    }

    await matchedDoc.ref.update(updated)
    return { ...existing, ...updated }
  }

  // Soft duplicate candidate detection by normalized name (flagged for manual review, NOT auto-merged)
  let duplicateCandidateIds: string[] = []
  if (normalizedName) {
    const nameSnap = await db
      .collection('customers')
      .where('normalizedName', '==', normalizedName)
      .limit(5)
      .get()
    duplicateCandidateIds = nameSnap.docs.map((d) => d.id)
  }

  const customerId = buildCustomerIdFromEstimate(estimate)
  const newCustomer: CustomerRecord = {
    customerId,
    fullName: estimate.fullName,
    normalizedName,
    primaryPhone: estimate.e164PhoneNumber || estimate.mobileNumber,
    normalizedPhone,
    additionalPhones: [],
    ...(estimate.email ? { primaryEmail: estimate.email, normalizedEmail } : {}),
    additionalEmails: [],
    country: estimate.country,
    countryCode: estimate.countryCode,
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
    duplicateCandidateIds,
    createdAt: now,
    updatedAt: new Date().toISOString(),
  }

  await db.collection('customers').doc(customerId).set(newCustomer)
  return newCustomer
}

export async function syncLeadOnEstimateCreated(estimate: EstimateRecord): Promise<void> {
  const db = getAdminDb()
  if (!db) return

  try {
    const [stages, settings, customer] = await Promise.all([
      ensurePipelineStages(db),
      getSuperAdminSettings(db),
      findOrCreateCustomerForEstimate(db, estimate),
    ])

    const stageId = mapLeadStatusToStageId(estimate.leadStatus)
    const stageObj = stages.find((s) => s.id === stageId) || stages[0]
    const now = estimate.createdAt || new Date().toISOString()

    const maxEst = estimate.estimatedMaxPrice || 0
    const priority: LeadPriority =
      maxEst >= settings.highValueThresholdInr
        ? 'Hot'
        : maxEst >= settings.highValueThresholdInr * 0.4
          ? 'Warm'
          : 'Cold'

    const slaHours = stageObj?.defaultSlaHours || settings.defaultResponseSlaHours || 4
    const slaDueAt = new Date(new Date(now).getTime() + slaHours * 3600_000).toISOString()

    const crmRecord: LeadManagementRecord = {
      estimateId: estimate.estimateId,
      customerId: customer.customerId,
      pipelineStageId: stageObj.id,
      pipelineStageName: stageObj.name,
      priority,
      tags: [
        estimate.projectCategory === 'exterior' ? 'Exterior' : 'Interior',
        ...(estimate.exteriorService ? [estimate.exteriorService] : []),
      ],
      source: estimate.source || 'SYLEN ENQUIRIES Web Platform',
      slaDueAt,
      firstResponseAt: undefined,
      firstResponseMinutes: null,
      verifiedContractAmount: null,
      revenueVerified: false,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    }

    await db.collection('leadManagement').doc(estimate.estimateId).set(crmRecord)

    await recordLeadActivity(db, {
      estimateId: estimate.estimateId,
      customerId: customer.customerId,
      type: 'customer_linked',
      summary: `Enquiry captured & linked to customer ${customer.fullName}`,
      details: `Category: ${estimate.projectCategory}, Range: INR ${estimate.estimatedMinPrice.toLocaleString('en-IN')} - ${estimate.estimatedMaxPrice.toLocaleString('en-IN')}`,
      actorUid: 'system',
      actorName: 'SYLEN Platform',
      actorEmail: 'system@sdesign.co.in',
      metadata: {
        customerId: customer.customerId,
        stageId: stageObj.id,
        priority,
      },
    })

    // Fire durable n8n outbox events
    await enqueueAutomationEvent({
      eventType: 'lead.created',
      entityType: 'lead',
      entityId: estimate.estimateId,
      idempotencyKey: `lead.created:${estimate.estimateId}`,
      dispatchImmediately: true,
      payload: {
        estimateId: estimate.estimateId,
        customerId: customer.customerId,
        fullName: estimate.fullName,
        phone: estimate.e164PhoneNumber,
        email: estimate.email || null,
        projectCategory: estimate.projectCategory,
        exteriorService: estimate.exteriorService || null,
        estimatedMinPrice: estimate.estimatedMinPrice,
        estimatedMaxPrice: estimate.estimatedMaxPrice,
        currency: estimate.currency,
        priority,
        stageId: stageObj.id,
        createdAt: now,
      },
    })

    if (maxEst >= settings.highValueThresholdInr) {
      await enqueueAutomationEvent({
        eventType: 'lead.updated',
        entityType: 'lead',
        entityId: estimate.estimateId,
        idempotencyKey: `lead.high_value:${estimate.estimateId}`,
        dispatchImmediately: true,
        payload: {
          reason: 'high_value_threshold_exceeded',
          estimateId: estimate.estimateId,
          customerId: customer.customerId,
          fullName: estimate.fullName,
          estimatedMaxPrice: maxEst,
          threshold: settings.highValueThresholdInr,
        },
      })
    }
  } catch (err) {
    console.error('Non-blocking Super Admin CRM sync failed for estimate:', estimate.estimateId, err)
  }
}

export async function ensureLeadCrmForEstimate(
  db: Firestore,
  estimate: EstimateRecord
): Promise<{ crm: LeadManagementRecord; customer: CustomerRecord }> {
  const crmRef = db.collection('leadManagement').doc(estimate.estimateId)
  const crmSnap = await crmRef.get()
  if (crmSnap.exists) {
    const crm = crmSnap.data() as LeadManagementRecord
    const custSnap = await db.collection('customers').doc(crm.customerId).get()
    const customer = custSnap.exists
      ? (custSnap.data() as CustomerRecord)
      : await findOrCreateCustomerForEstimate(db, estimate)
    return { crm, customer }
  }

  // Lazy non-destructive provisioning for historical estimates
  const [stages, settings, customer] = await Promise.all([
    ensurePipelineStages(db),
    getSuperAdminSettings(db),
    findOrCreateCustomerForEstimate(db, estimate),
  ])
  const stageId = mapLeadStatusToStageId(estimate.leadStatus)
  const stageObj = stages.find((s) => s.id === stageId) || stages[0]
  const createdAt = estimate.createdAt || new Date().toISOString()
  const priority: LeadPriority =
    (estimate.estimatedMaxPrice || 0) >= settings.highValueThresholdInr ? 'Hot' : 'Warm'

  const crm: LeadManagementRecord = {
    estimateId: estimate.estimateId,
    customerId: customer.customerId,
    pipelineStageId: stageObj.id,
    pipelineStageName: stageObj.name,
    priority,
    assignedToName: estimate.assignedTo,
    tags: [estimate.projectCategory === 'exterior' ? 'Exterior' : 'Interior'],
    source: estimate.source || 'SYLEN ENQUIRIES Web Platform',
    verifiedContractAmount: null,
    revenueVerified: false,
    isArchived: false,
    createdAt,
    updatedAt: estimate.updatedAt || createdAt,
  }
  await crmRef.set(crm)
  return { crm, customer }
}

export async function loadEnrichedLeads(db: Firestore): Promise<{
  leads: EnrichedLeadRecord[]
  stages: PipelineStage[]
  customersMap: Map<string, CustomerRecord>
}> {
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

  const customersMap = new Map<string, CustomerRecord>()
  customersSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
    customersMap.set(doc.id, doc.data() as CustomerRecord)
  })

  const stageById = new Map(stages.map((s) => [s.id, s]))

  const leads: EnrichedLeadRecord[] = estimatesSnap.docs.map((doc: QueryDocumentSnapshot) => {
    const est = doc.data() as EstimateRecord
    const existingMgmt = mgmtMap.get(est.estimateId)
    const fallbackStageId = mapLeadStatusToStageId(est.leadStatus)
    const fallbackStage = stageById.get(fallbackStageId) || stages[0]
    const inferredCustomerId = existingMgmt?.customerId || buildCustomerIdFromEstimate(est)

    const crm: LeadManagementRecord = existingMgmt || {
      estimateId: est.estimateId,
      customerId: inferredCustomerId,
      pipelineStageId: fallbackStage.id,
      pipelineStageName: fallbackStage.name,
      priority: 'Warm',
      assignedToName: est.assignedTo,
      tags: [est.projectCategory === 'exterior' ? 'Exterior' : 'Interior'],
      source: est.source || 'SYLEN ENQUIRIES Web Platform',
      verifiedContractAmount: null,
      revenueVerified: false,
      isArchived: false,
      createdAt: est.createdAt,
      updatedAt: est.updatedAt || est.createdAt,
    }

    const customer = customersMap.get(crm.customerId) || null

    return {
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
      customer,
    }
  })

  leads.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  return { leads, stages, customersMap }
}
