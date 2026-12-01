if (typeof window !== 'undefined') {
  throw new Error('Normal Admin sync outbox module cannot execute in the browser.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord } from '@/types/super-admin'

export type NormalAdminSyncEventType =
  | 'customer.lead_group_approved'
  | 'customer.new_enquiry_received'
  | 'customer.approval_revoked'
  | 'enquiry.deleted'
  | 'enquiry.restored'

export type SyncOutboxStatus =
  | 'pending'
  | 'processing'
  | 'synchronized'
  | 'retry_scheduled'
  | 'failed'
  | 'skipped_unconfigured'

export interface NormalAdminSyncEventRecord {
  syncEventId: string
  eventType: NormalAdminSyncEventType
  idempotencyKey: string
  entityType: 'customer' | 'enquiry'
  entityId: string
  targetMethod: 'POST'
  targetPath: string
  payload: Record<string, unknown>
  status: SyncOutboxStatus
  attempts: number
  maxAttempts: number
  nextRetryAt?: string
  lastHttpStatus?: number
  lastError?: string
  lastAttemptAt?: string
  synchronizedAt?: string
  createdAt: string
  updatedAt: string
}

export type CustomerSyncDisplayStatus =
  | 'not_approved'
  | 'pending'
  | 'synchronizing'
  | 'synchronized'
  | 'retry_scheduled'
  | 'failed'

export interface CustomerSyncSummary {
  displayStatus: CustomerSyncDisplayStatus
  displayLabel: string
  rawStatus: SyncOutboxStatus | 'none'
  syncEventId: string | null
  attempts: number
  maxAttempts: number
  lastSyncTime: string | null
  synchronizedAt: string | null
  lastAttemptAt: string | null
  nextRetryAt: string | null
  lastErrorSummary: string | null
  externalReference: {
    customerId: string
    superAdminCustomerId: string
    estimateIds: string[]
  }
}

const SYNC_COLLECTION = 'normalAdminSyncEvents'

export function sanitizeSyncError(raw?: string | null): string | null {
  if (!raw) return null
  let text = String(raw).trim()
  if (!text) return null

  // Strip stack traces if any slipped into error messages
  text = text.split(/\r?\n\s+at\s+/)[0] || text
  // Strip HTML tags (e.g. proxy 502 HTML pages)
  text = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  // Redact embedded credentials in URLs or Bearer/HMAC tokens
  text = text.replace(/https?:\/\/[^/\s:@]+:[^/\s@]+@/gi, 'https://[redacted]@')
  text = text.replace(/(v1=)[0-9a-f]{16,}/gi, '$1[redacted]')
  text = text.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]')

  if (text.length > 220) {
    text = `${text.slice(0, 217)}...`
  }
  return text || 'Synchronization error occurred.'
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase()
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local')
  )
}

export function getSuperAdminSyncConfig(): {
  configured: boolean
  baseUrl: string
  secret: string
  targetHostMasked: string | null
  reason?: string
} {
  const rawBaseUrl = (process.env.SUPER_ADMIN_API_BASE_URL || '').trim().replace(/\/+$/, '')
  const secret = (process.env.SUPER_ADMIN_SYNC_SECRET || '').trim()

  if (!rawBaseUrl) {
    return {
      configured: false,
      baseUrl: '',
      secret,
      targetHostMasked: null,
      reason: 'SUPER_ADMIN_API_BASE_URL is not configured.',
    }
  }

  let parsed: URL
  try {
    parsed = new URL(rawBaseUrl)
  } catch {
    return {
      configured: false,
      baseUrl: rawBaseUrl,
      secret,
      targetHostMasked: null,
      reason: 'SUPER_ADMIN_API_BASE_URL is not a valid URL.',
    }
  }

  // Normalize accidental trailing /api/v1 or /api suffix on base URL
  const cleanedPath = parsed.pathname.replace(/\/api(?:\/v1)?\/?$/i, '').replace(/\/+$/, '')
  const normalizedBaseUrl = `${parsed.origin}${cleanedPath}`

  if (process.env.NODE_ENV === 'production') {
    if (isLocalHostname(parsed.hostname)) {
      return {
        configured: false,
        baseUrl: normalizedBaseUrl,
        secret,
        targetHostMasked: `${parsed.protocol}//${parsed.hostname}`,
        reason:
          'SUPER_ADMIN_API_BASE_URL cannot point to localhost in production. Configure the HTTPS URL of the deployed Super Admin backend.',
      }
    }
    if (parsed.protocol !== 'https:') {
      return {
        configured: false,
        baseUrl: normalizedBaseUrl,
        secret,
        targetHostMasked: `${parsed.protocol}//${parsed.hostname}`,
        reason: 'SUPER_ADMIN_API_BASE_URL must use HTTPS in production.',
      }
    }
  }

  if (secret.length < 16) {
    return {
      configured: false,
      baseUrl: normalizedBaseUrl,
      secret,
      targetHostMasked: `${parsed.protocol}//${parsed.host}`,
      reason: 'SUPER_ADMIN_SYNC_SECRET must be at least 16 characters.',
    }
  }

  return {
    configured: true,
    baseUrl: normalizedBaseUrl,
    secret,
    targetHostMasked: `${parsed.protocol}//${parsed.host}`,
  }
}

function getNormalAdminSourceHeaders(): Record<string, string> {
  const headers: Record<string, string> = {}
  const envVal = (process.env.VERCEL_ENV || process.env.NODE_ENV || '').trim().toLowerCase()
  if (envVal === 'production' || envVal === 'development' || envVal === 'preview') {
    headers['X-Sylen-Source-Env'] = envVal
  }
  const explicitOrigin = (process.env.NEXT_PUBLIC_SITE_URL || '').trim()
  const vercelProdHost =
    process.env.VERCEL_ENV === 'production'
      ? (process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim()
      : ''
  const originCandidate = explicitOrigin || (vercelProdHost ? `https://${vercelProdHost}` : '')
  if (originCandidate) {
    try {
      const u = new URL(originCandidate)
      headers['X-Sylen-Source-Origin'] = `${u.protocol}//${u.host}`
    } catch {
      // ignore invalid origin
    }
  }
  return headers
}

export function signNormalAdminSyncRequest(params: {
  secret: string
  timestampSec: string
  method: string
  path: string
  rawBody: string
}): string {
  const canonical = `${params.timestampSec}.${params.method.toUpperCase()}.${params.path}.${params.rawBody}`
  const digest = crypto.createHmac('sha256', params.secret).update(canonical).digest('hex')
  return `t=${params.timestampSec},v1=${digest}`
}

export function buildApprovedCustomerSyncPayload(params: {
  customer: CustomerRecord
  estimates: EstimateRecord[]
  approvedByAdminUid: string
  approvedByAdminEmail: string
  approvedAt?: string
}) {
  const { customer, estimates } = params
  return {
    sourceCustomerId: customer.customerId,
    sourceApplication: 'sylen_enquiries' as const,
    fullName: customer.fullName,
    primaryPhone: customer.primaryPhone,
    normalizedPhone: customer.normalizedPhone,
    country: customer.country,
    countryCode: customer.countryCode,
    ...(customer.whatsappNumber ? { whatsappNumber: customer.whatsappNumber } : {}),
    ...(customer.primaryEmail ? { primaryEmail: customer.primaryEmail } : {}),
    verificationStatus: 'verified' as const,
    superAdminApprovalStatus: 'approved' as const,
    approvedAt: params.approvedAt || customer.approvedAt || new Date().toISOString(),
    approvedByAdminUid: params.approvedByAdminUid,
    approvedByAdminEmail: params.approvedByAdminEmail,
    enquiries: estimates.map((e) => ({
      sourceEstimateId: e.estimateId,
      fullName: e.fullName,
      e164PhoneNumber: e.e164PhoneNumber || e.mobileNumber,
      ...(e.email ? { email: e.email } : {}),
      country: e.country,
      projectCategory: e.projectCategory === 'exterior' ? ('exterior' as const) : ('interior' as const),
      ...(e.exteriorService ? { exteriorService: e.exteriorService } : {}),
      ...(e.exteriorPackageTier ? { exteriorPackageTier: e.exteriorPackageTier } : {}),
      ...(e.finishLevel ? { finishLevel: e.finishLevel } : {}),
      ...(e.propertyType ? { propertyType: e.propertyType } : {}),
      estimatedMinPrice: Number(e.estimatedMinPrice || 0),
      estimatedMaxPrice: Number(e.estimatedMaxPrice || 0),
      currency: e.currency || 'INR',
      pricingConfigured: e.pricingConfigured !== false,
      ...(e.calculationBreakdown?.formulaDescription
        ? { formulaDescription: e.calculationBreakdown.formulaDescription }
        : {}),
      leadStatus: e.leadStatus || 'New',
      isDeleted: Boolean(e.isDeleted),
      createdAt: e.createdAt || new Date().toISOString(),
      ...(e.updatedAt ? { updatedAt: e.updatedAt } : {}),
    })),
  }
}

export async function enqueueSuperAdminSyncEvent(
  db: Firestore,
  params: {
    eventType: NormalAdminSyncEventType
    entityType: 'customer' | 'enquiry'
    entityId: string
    targetPath: string
    payload: Record<string, unknown>
    idempotencyKey?: string
    dispatchImmediately?: boolean
    fetchImpl?: typeof fetch
  }
): Promise<NormalAdminSyncEventRecord> {
  const idempotencyKey =
    params.idempotencyKey || `${params.eventType}:${params.entityId}:${Date.now()}`

  const existingSnap = await db
    .collection(SYNC_COLLECTION)
    .where('idempotencyKey', '==', idempotencyKey)
    .limit(1)
    .get()
  if (!existingSnap.empty) {
    const existingDoc = existingSnap.docs[0]
    const existing = existingDoc.data() as NormalAdminSyncEventRecord
    if (existing.status === 'synchronized') {
      return existing
    }
    const now = new Date().toISOString()
    await db.collection(SYNC_COLLECTION).doc(existing.syncEventId).update({
      payload: params.payload,
      targetPath: params.targetPath,
      updatedAt: now,
    })
    if (params.dispatchImmediately !== false) {
      return dispatchSuperAdminSyncEvent(db, existing.syncEventId, {
        fetchImpl: params.fetchImpl,
      })
    }
    return { ...existing, payload: params.payload, targetPath: params.targetPath, updatedAt: now }
  }

  const now = new Date().toISOString()
  const syncEventId = `sync_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const record: NormalAdminSyncEventRecord = {
    syncEventId,
    eventType: params.eventType,
    idempotencyKey,
    entityType: params.entityType,
    entityId: params.entityId,
    targetMethod: 'POST',
    targetPath: params.targetPath,
    payload: params.payload,
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    createdAt: now,
    updatedAt: now,
  }

  await db.collection(SYNC_COLLECTION).doc(syncEventId).set(record)

  if (params.dispatchImmediately !== false) {
    return dispatchSuperAdminSyncEvent(db, syncEventId, { fetchImpl: params.fetchImpl })
  }
  return record
}

export async function dispatchSuperAdminSyncEvent(
  db: Firestore,
  syncEventId: string,
  options?: { fetchImpl?: typeof fetch }
): Promise<NormalAdminSyncEventRecord> {
  const ref = db.collection(SYNC_COLLECTION).doc(syncEventId)
  const snap = await ref.get()
  if (!snap.exists) {
    throw new Error(`Sync outbox record '${syncEventId}' not found.`)
  }

  const current = snap.data() as NormalAdminSyncEventRecord
  const cfg = getSuperAdminSyncConfig()
  const now = new Date().toISOString()

  if (!cfg.configured) {
    const safeReason =
      sanitizeSyncError(cfg.reason) ||
      'Standalone Super Admin backend URL or secret not configured.'
    const skipped: NormalAdminSyncEventRecord = {
      ...current,
      status: 'skipped_unconfigured',
      lastAttemptAt: now,
      lastError: safeReason,
      updatedAt: now,
    }
    await ref.update({
      status: skipped.status,
      lastAttemptAt: now,
      lastError: safeReason,
      updatedAt: now,
    })
    return skipped
  }

  const attempts = (current.attempts || 0) + 1
  const rawBody = JSON.stringify(current.payload)
  const tsSec = String(Math.floor(Date.now() / 1000))
  const requestId = `na_sync_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const sig = signNormalAdminSyncRequest({
    secret: cfg.secret,
    timestampSec: tsSec,
    method: current.targetMethod,
    path: current.targetPath,
    rawBody,
  })

  await ref.update({
    status: 'processing',
    attempts,
    lastAttemptAt: now,
    updatedAt: now,
  })

  const fullUrl = `${cfg.baseUrl}${current.targetPath}`
  const fetcher = options?.fetchImpl || fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)

  try {
    const res = await fetcher(fullUrl, {
      method: current.targetMethod,
      headers: {
        'Content-Type': 'application/json',
        'X-Sylen-Timestamp': tsSec,
        'X-Sylen-Signature': sig,
        'X-Sylen-Idempotency-Key': current.idempotencyKey,
        'X-Sylen-Request-Id': requestId,
        ...getNormalAdminSourceHeaders(),
      },
      body: rawBody,
      signal: controller.signal,
    })
    clearTimeout(timer)
    const finishedAt = new Date().toISOString()

    if (res.ok) {
      const done: NormalAdminSyncEventRecord = {
        ...current,
        attempts,
        lastAttemptAt: now,
        status: 'synchronized',
        lastHttpStatus: res.status,
        synchronizedAt: finishedAt,
        nextRetryAt: undefined,
        lastError: undefined,
        updatedAt: finishedAt,
      }
      await ref.update({
        attempts,
        lastAttemptAt: now,
        status: 'synchronized',
        lastHttpStatus: res.status,
        synchronizedAt: finishedAt,
        nextRetryAt: null,
        lastError: null,
        updatedAt: finishedAt,
      })
      return done
    }

    const rawErrText = await res.text().catch(() => '')
    const parsedErr = (() => {
      try {
        const j = JSON.parse(rawErrText) as { error?: string }
        return j?.error || rawErrText
      } catch {
        return rawErrText
      }
    })()
    const safeErr =
      sanitizeSyncError(`HTTP ${res.status}: ${parsedErr || 'Remote sync failed'}`) ||
      `HTTP ${res.status}: Remote sync failed`
    const terminal = attempts >= (current.maxAttempts || 5)
    const nextStatus: SyncOutboxStatus = terminal ? 'failed' : 'retry_scheduled'
    const nextRetryAt = terminal
      ? undefined
      : new Date(Date.now() + Math.pow(2, attempts) * 60_000).toISOString()

    await ref.update({
      attempts,
      lastAttemptAt: now,
      status: nextStatus,
      lastHttpStatus: res.status,
      lastError: safeErr,
      ...(nextRetryAt ? { nextRetryAt } : { nextRetryAt: null }),
      updatedAt: finishedAt,
    })

    return {
      ...current,
      attempts,
      lastAttemptAt: now,
      status: nextStatus,
      lastHttpStatus: res.status,
      lastError: safeErr,
      ...(nextRetryAt ? { nextRetryAt } : {}),
      updatedAt: finishedAt,
    }
  } catch (err) {
    clearTimeout(timer)
    const finishedAt = new Date().toISOString()
    const rawMsg =
      err instanceof Error ? err.message : 'Network error calling Super Admin backend'
    const msg = sanitizeSyncError(rawMsg) || 'Network error calling Super Admin backend'
    const terminal = attempts >= (current.maxAttempts || 5)
    const nextStatus: SyncOutboxStatus = terminal ? 'failed' : 'retry_scheduled'
    const nextRetryAt = terminal
      ? undefined
      : new Date(Date.now() + Math.pow(2, attempts) * 60_000).toISOString()

    await ref.update({
      attempts,
      lastAttemptAt: now,
      status: nextStatus,
      lastError: msg,
      ...(nextRetryAt ? { nextRetryAt } : { nextRetryAt: null }),
      updatedAt: finishedAt,
    })

    return {
      ...current,
      attempts,
      lastAttemptAt: now,
      status: nextStatus,
      lastError: msg,
      ...(nextRetryAt ? { nextRetryAt } : {}),
      updatedAt: finishedAt,
    }
  }
}

export async function queueCustomerApprovedSync(
  db: Firestore,
  params: {
    customer: CustomerRecord
    estimates: EstimateRecord[]
    approvedByAdminUid: string
    approvedByAdminEmail: string
    approvedAt: string
    idempotencyKey?: string
    dispatchImmediately?: boolean
    fetchImpl?: typeof fetch
  }
) {
  const payload = buildApprovedCustomerSyncPayload(params)
  return enqueueSuperAdminSyncEvent(db, {
    eventType: 'customer.lead_group_approved',
    entityType: 'customer',
    entityId: params.customer.customerId,
    targetPath: '/api/v1/integrations/normal-admin/customers/sync',
    idempotencyKey:
      params.idempotencyKey || `approve:${params.customer.customerId}:${params.approvedAt}`,
    payload,
    dispatchImmediately: params.dispatchImmediately,
    fetchImpl: params.fetchImpl,
  })
}

export async function queueApprovedCustomerNewEnquirySync(
  db: Firestore,
  params: {
    customer: CustomerRecord
    estimate: EstimateRecord
    allEstimates?: EstimateRecord[]
    dispatchImmediately?: boolean
    fetchImpl?: typeof fetch
  }
) {
  const estimatesList =
    params.allEstimates && params.allEstimates.length > 0
      ? params.allEstimates
      : [params.estimate]
  const payload = buildApprovedCustomerSyncPayload({
    customer: params.customer,
    estimates: estimatesList,
    approvedByAdminUid: params.customer.approvedByAdminUid || 'system',
    approvedByAdminEmail: params.customer.approvedByAdminEmail || 'system@sylen',
    approvedAt: params.customer.approvedAt || new Date().toISOString(),
  })
  return enqueueSuperAdminSyncEvent(db, {
    eventType: 'customer.new_enquiry_received',
    entityType: 'enquiry',
    entityId: params.estimate.estimateId,
    targetPath: '/api/v1/integrations/normal-admin/enquiries/sync',
    idempotencyKey: `repeat_enq:${params.customer.customerId}:${params.estimate.estimateId}`,
    payload,
    dispatchImmediately: params.dispatchImmediately,
    fetchImpl: params.fetchImpl,
  })
}

export async function queueCustomerApprovalRevokedSync(
  db: Firestore,
  params: {
    customerId: string
    actorUid: string
    actorEmail: string
    reason?: string
    dispatchImmediately?: boolean
    fetchImpl?: typeof fetch
  }
) {
  return enqueueSuperAdminSyncEvent(db, {
    eventType: 'customer.approval_revoked',
    entityType: 'customer',
    entityId: params.customerId,
    targetPath: `/api/v1/integrations/normal-admin/customers/${encodeURIComponent(
      params.customerId
    )}/revoke`,
    idempotencyKey: `revoke:${params.customerId}:${Date.now()}`,
    payload: {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      reason: params.reason || 'Revoked in Normal Admin',
    },
    dispatchImmediately: params.dispatchImmediately,
    fetchImpl: params.fetchImpl,
  })
}

export async function queueEnquiryDeletionSync(
  db: Firestore,
  params: {
    estimateIds: string[]
    isDeleted: boolean
    actorUid: string
    actorEmail: string
    reason?: string
    operationId: string
    dispatchImmediately?: boolean
    fetchImpl?: typeof fetch
  }
) {
  if (params.estimateIds.length === 0) return null
  return enqueueSuperAdminSyncEvent(db, {
    eventType: params.isDeleted ? 'enquiry.deleted' : 'enquiry.restored',
    entityType: 'enquiry',
    entityId: params.estimateIds[0],
    targetPath: '/api/v1/integrations/normal-admin/enquiries/deletion-sync',
    idempotencyKey: `del_sync:${params.operationId}:${params.isDeleted ? 'del' : 'res'}`,
    payload: {
      estimateIds: params.estimateIds,
      isDeleted: params.isDeleted,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      ...(params.reason ? { reason: params.reason } : {}),
    },
    dispatchImmediately: params.dispatchImmediately,
    fetchImpl: params.fetchImpl,
  })
}

export function isSyncEventForCustomer(
  ev: NormalAdminSyncEventRecord,
  customer: Pick<CustomerRecord, 'customerId' | 'linkedEstimateIds'>
): boolean {
  if (ev.entityId === customer.customerId) return true
  const payloadCid =
    ev.payload && typeof ev.payload === 'object'
      ? (ev.payload as { sourceCustomerId?: unknown }).sourceCustomerId
      : undefined
  if (payloadCid === customer.customerId) return true
  if (
    ev.entityType === 'enquiry' &&
    Array.isArray(customer.linkedEstimateIds) &&
    customer.linkedEstimateIds.includes(ev.entityId)
  ) {
    return true
  }
  return false
}

export function buildCustomerSyncSummary(
  customer: CustomerRecord,
  events: NormalAdminSyncEventRecord[]
): CustomerSyncSummary {
  const estimateIds = Array.isArray(customer.linkedEstimateIds) ? customer.linkedEstimateIds : []
  const externalReference = {
    customerId: customer.customerId,
    superAdminCustomerId: customer.linkedSuperAdminCustomerId || customer.customerId,
    estimateIds,
  }

  if (customer.superAdminApprovalStatus !== 'approved') {
    return {
      displayStatus: 'not_approved',
      displayLabel: 'Not Approved',
      rawStatus: 'none',
      syncEventId: null,
      attempts: 0,
      maxAttempts: 5,
      lastSyncTime: null,
      synchronizedAt: null,
      lastAttemptAt: null,
      nextRetryAt: null,
      lastErrorSummary: null,
      externalReference,
    }
  }

  const relevant = events
    .filter(
      (ev) =>
        isSyncEventForCustomer(ev, customer) &&
        (ev.eventType === 'customer.lead_group_approved' ||
          ev.eventType === 'customer.new_enquiry_received')
    )
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    )

  const latest = relevant[0]
  if (!latest) {
    return {
      displayStatus: 'pending',
      displayLabel: 'Approved — Synchronization Pending',
      rawStatus: 'none',
      syncEventId: null,
      attempts: 0,
      maxAttempts: 5,
      lastSyncTime: null,
      synchronizedAt: null,
      lastAttemptAt: null,
      nextRetryAt: null,
      lastErrorSummary: null,
      externalReference,
    }
  }

  let displayStatus: CustomerSyncDisplayStatus = 'pending'
  let displayLabel = 'Approved — Synchronization Pending'

  switch (latest.status) {
    case 'synchronized':
      displayStatus = 'synchronized'
      displayLabel = 'Successfully Added to Super Admin'
      break
    case 'processing':
      displayStatus = 'synchronizing'
      displayLabel = 'Synchronizing'
      break
    case 'retry_scheduled':
      displayStatus = 'retry_scheduled'
      displayLabel = 'Retry Scheduled'
      break
    case 'failed':
    case 'skipped_unconfigured':
      displayStatus = 'failed'
      displayLabel = 'Synchronization Failed'
      break
    case 'pending':
    default:
      displayStatus = 'pending'
      displayLabel = 'Approved — Synchronization Pending'
      break
  }

  const lastSyncTime = latest.synchronizedAt || latest.lastAttemptAt || null
  return {
    displayStatus,
    displayLabel,
    rawStatus: latest.status,
    syncEventId: latest.syncEventId,
    attempts: latest.attempts || 0,
    maxAttempts: latest.maxAttempts || 5,
    lastSyncTime,
    synchronizedAt: latest.synchronizedAt || null,
    lastAttemptAt: latest.lastAttemptAt || null,
    nextRetryAt: latest.nextRetryAt || null,
    lastErrorSummary:
      latest.status === 'synchronized' ? null : sanitizeSyncError(latest.lastError),
    externalReference,
  }
}

export function sanitizeOutboxEventForAdmin(ev: NormalAdminSyncEventRecord) {
  return {
    syncEventId: ev.syncEventId,
    eventType: ev.eventType,
    entityType: ev.entityType,
    entityId: ev.entityId,
    targetMethod: ev.targetMethod,
    targetPath: ev.targetPath,
    status: ev.status,
    attempts: ev.attempts || 0,
    maxAttempts: ev.maxAttempts || 5,
    lastHttpStatus: ev.lastHttpStatus ?? null,
    lastError: ev.status === 'synchronized' ? null : sanitizeSyncError(ev.lastError),
    lastAttemptAt: ev.lastAttemptAt ?? null,
    synchronizedAt: ev.synchronizedAt ?? null,
    nextRetryAt: ev.nextRetryAt ?? null,
    createdAt: ev.createdAt,
    updatedAt: ev.updatedAt,
  }
}

export async function listSuperAdminSyncOutbox(db: Firestore, limit = 50) {
  const snap = await db.collection(SYNC_COLLECTION).get()
  const events = snap.docs
    .map((d: QueryDocumentSnapshot) => d.data() as NormalAdminSyncEventRecord)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit)
  const cfg = getSuperAdminSyncConfig()
  return {
    config: {
      configured: cfg.configured,
      targetHostMasked: cfg.targetHostMasked,
      reason: cfg.reason ? sanitizeSyncError(cfg.reason) : undefined,
    },
    events,
  }
}
