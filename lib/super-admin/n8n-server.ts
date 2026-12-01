if (typeof window !== 'undefined') {
  throw new Error('n8n server module cannot be executed on the client side.')
}

import crypto from 'crypto'
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase/admin'
import type {
  AutomationEventRecord,
  AutomationEventType,
  AutomationExecutionRecord,
  AutomationWorkflowSetting,
} from '@/types/super-admin'

export const DEFAULT_AUTOMATION_WORKFLOWS: Omit<AutomationWorkflowSetting, 'updatedAt'>[] = [
  {
    key: 'wf_lead_group_approved',
    name: 'Verified Customer Approved for Super Admin',
    eventType: 'customer.lead_group_approved',
    description: 'Fires once when Normal Admin verifies a customer mobile-number group and clicks Add to Super Admin.',
    enabled: true,
    webhookPath: '/webhook/sylen/lead-group-approved',
    maxRetries: 3,
  },
  {
    key: 'wf_approved_customer_new_enquiry',
    name: 'New Enquiry from Already-Approved Customer',
    eventType: 'customer.new_enquiry_received',
    description: 'Notifies CRM owners when an already-approved customer submits a repeat enquiry under the same mobile number.',
    enabled: true,
    webhookPath: '/webhook/sylen/customer-new-enquiry',
    maxRetries: 3,
  },
  {
    key: 'wf_crm_lead_removed',
    name: 'CRM Lead Removed Notification',
    eventType: 'crm.lead_removed',
    description: 'Fires when a lead is soft-removed from active Super Admin CRM while preserving original records.',
    enabled: true,
    webhookPath: '/webhook/sylen/crm-lead-removed',
    maxRetries: 3,
  },
  {
    key: 'wf_crm_lead_restored',
    name: 'CRM Lead Restored Notification',
    eventType: 'crm.lead_restored',
    description: 'Fires when a removed lead is explicitly restored into active Super Admin CRM.',
    enabled: true,
    webhookPath: '/webhook/sylen/crm-lead-restored',
    maxRetries: 3,
  },
  {
    key: 'wf_new_lead_instant_alert',
    name: 'New Lead Instant Notification (Post-Approval)',
    eventType: 'lead.created',
    description: 'Legacy lead notification trigger — only dispatches for approved customers.',
    enabled: false,
    webhookPath: '/webhook/sylen/lead-created',
    maxRetries: 3,
  },
  {
    key: 'wf_high_value_escalation',
    name: 'High-Value Lead Escalation',
    eventType: 'lead.updated',
    description: 'Escalates leads whose estimated range exceeds studio high-value threshold to management.',
    enabled: true,
    webhookPath: '/webhook/sylen/lead-updated',
    maxRetries: 3,
  },
  {
    key: 'wf_pipeline_stage_sync',
    name: 'Pipeline Stage Change Actions',
    eventType: 'lead.stage_changed',
    description: 'Triggers stage-specific actions when leads move across Kanban columns.',
    enabled: true,
    webhookPath: '/webhook/sylen/lead-stage-changed',
    maxRetries: 3,
  },
  {
    key: 'wf_followup_reminders',
    name: 'Follow-up Due & Overdue Reminders',
    eventType: 'followup.due',
    description: 'Alerts assignees when scheduled calls, WhatsApp messages, or site visits become due.',
    enabled: true,
    webhookPath: '/webhook/sylen/followup-due',
    maxRetries: 3,
  },
  {
    key: 'wf_won_project_onboarding',
    name: 'Won Deal Onboarding Kickoff',
    eventType: 'lead.converted',
    description: 'Initiates onboarding checklists and archive folders when an enquiry converts.',
    enabled: true,
    webhookPath: '/webhook/sylen/lead-converted',
    maxRetries: 3,
  },
  {
    key: 'wf_lost_lead_nurture',
    name: 'Closed / Lost Lead Analytics & Nurture',
    eventType: 'lead.lost',
    description: 'Logs win/loss feedback and schedules optional long-horizon nurture checks.',
    enabled: false,
    webhookPath: '/webhook/sylen/lead-lost',
    maxRetries: 3,
  },
  {
    key: 'wf_daily_executive_digest',
    name: 'Daily Owner Summary Digest',
    eventType: 'analytics.daily_digest',
    description: 'Scheduled daily summary of new enquiries, overdue tasks, and pipeline movement.',
    enabled: false,
    webhookPath: '/webhook/sylen/daily-digest',
    maxRetries: 2,
  },
]

function isPrivateOrMetadataIp(hostname: string): boolean {
  const lower = hostname.toLowerCase()
  if (lower === '169.254.169.254' || lower === 'metadata.google.internal') {
    return true
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower)
  if (!ipv4Match) return false
  const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])]
  if (a === 169 && b === 254) return true
  if (a === 127 && process.env.NODE_ENV === 'production') return true
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
    // Allow internal RFC1918 only if explicitly listed in N8N_WEBHOOK_ALLOWLIST
    const allowlist = getAllowedWebhookHosts()
    return !allowlist.includes(lower)
  }
  return false
}

export function getAllowedWebhookHosts(): string[] {
  const raw = process.env.N8N_WEBHOOK_ALLOWLIST || ''
  const hosts = raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)

  const baseUrl = process.env.N8N_BASE_WEBHOOK_URL?.trim()
  if (baseUrl) {
    try {
      const parsed = new URL(baseUrl)
      if (parsed.hostname) {
        hosts.push(parsed.hostname.toLowerCase())
      }
    } catch {
      // ignore invalid URL
    }
  }
  return Array.from(new Set(hosts))
}

export function validateWebhookTargetUrl(targetUrl: string): {
  valid: boolean
  reason?: string
  parsed?: URL
} {
  let parsed: URL
  try {
    parsed = new URL(targetUrl)
  } catch {
    return { valid: false, reason: 'Invalid webhook URL format.' }
  }

  const isLocalDev =
    process.env.NODE_ENV !== 'production' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')

  if (parsed.protocol !== 'https:' && !(isLocalDev && parsed.protocol === 'http:')) {
    return { valid: false, reason: 'Webhook URL must use HTTPS.' }
  }

  if (isPrivateOrMetadataIp(parsed.hostname)) {
    return { valid: false, reason: 'Blocked private or metadata webhook hostname.' }
  }

  const allowlist = getAllowedWebhookHosts()
  if (allowlist.length > 0 && !allowlist.includes(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      reason: `Hostname '${parsed.hostname}' is not in N8N_WEBHOOK_ALLOWLIST.`,
    }
  }

  return { valid: true, parsed }
}

export function signWebhookPayload(params: {
  secret: string
  timestamp: string
  body: string
}): string {
  const signedContent = `${params.timestamp}.${params.body}`
  const hmac = crypto.createHmac('sha256', params.secret).update(signedContent).digest('hex')
  return `t=${params.timestamp},v1=${hmac}`
}

export function verifyWebhookSignature(params: {
  secret: string
  signatureHeader: string
  timestampHeader: string
  body: string
  maxAgeSeconds?: number
}): { valid: boolean; reason?: string } {
  const maxAge = params.maxAgeSeconds ?? 300
  const tsNum = Number(params.timestampHeader)
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { valid: false, reason: 'Missing or invalid timestamp header.' }
  }

  const nowSec = Math.floor(Date.now() / 1000)
  if (Math.abs(nowSec - tsNum) > maxAge) {
    return { valid: false, reason: 'Webhook timestamp outside allowed replay window.' }
  }

  const expected = signWebhookPayload({
    secret: params.secret,
    timestamp: params.timestampHeader,
    body: params.body,
  })

  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(params.signatureHeader.trim(), 'utf8')
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'HMAC signature mismatch.' }
  }

  return { valid: true }
}

export function getSafeAutomationConfigSummary() {
  const baseUrl = process.env.N8N_BASE_WEBHOOK_URL?.trim() || ''
  const secretConfigured = Boolean(process.env.N8N_WEBHOOK_SECRET?.trim())
  const callbackConfigured = Boolean(process.env.N8N_CALLBACK_SECRET?.trim())
  const apiKeyConfigured = Boolean(process.env.N8N_API_KEY?.trim())

  let maskedHost: string | null = null
  let baseUrlValid = false
  let validationIssue: string | undefined

  if (baseUrl) {
    const check = validateWebhookTargetUrl(baseUrl)
    baseUrlValid = check.valid
    validationIssue = check.reason
    if (check.parsed) {
      maskedHost = `${check.parsed.protocol}//${check.parsed.hostname}`
    }
  }

  return {
    n8nConfigured: Boolean(baseUrl && baseUrlValid),
    baseHostMasked: maskedHost,
    hmacConfigured: secretConfigured,
    callbackConfigured,
    apiKeyConfigured,
    allowlistHosts: getAllowedWebhookHosts(),
    validationIssue,
  }
}

export async function ensureAutomationWorkflowSettings(
  db: Firestore
): Promise<AutomationWorkflowSetting[]> {
  const snap = await db.collection('automationConfigs').get()
  const existing = new Map<string, AutomationWorkflowSetting>()
  snap.docs.forEach((doc: QueryDocumentSnapshot) => {
    const data = doc.data() as AutomationWorkflowSetting
    existing.set(doc.id, { ...data, key: doc.id })
  })

  const now = new Date().toISOString()
  const results: AutomationWorkflowSetting[] = []

  for (const def of DEFAULT_AUTOMATION_WORKFLOWS) {
    const found = existing.get(def.key)
    if (found) {
      results.push(found)
    } else {
      const record: AutomationWorkflowSetting = { ...def, updatedAt: now, updatedBy: 'system' }
      await db.collection('automationConfigs').doc(def.key).set(record).catch(() => {})
      results.push(record)
    }
  }

  return results
}

export async function enqueueAutomationEvent(params: {
  eventType: AutomationEventType
  entityType: 'lead' | 'customer' | 'followup' | 'system'
  entityId: string
  payload: Record<string, unknown>
  idempotencyKey?: string
  dispatchImmediately?: boolean
  db?: Firestore
}): Promise<AutomationEventRecord | null> {
  const db = params.db || getAdminDb()
  if (!db) return null

  const now = new Date().toISOString()
  const eventId = `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const idempotencyKey =
    params.idempotencyKey || `${params.eventType}:${params.entityId}:${Date.now()}`

  // Deduplicate idempotencyKey if a delivered or pending event already exists
  try {
    const dupSnap = await db
      .collection('automationEvents')
      .where('idempotencyKey', '==', idempotencyKey)
      .limit(1)
      .get()
    if (!dupSnap.empty) {
      return dupSnap.docs[0].data() as AutomationEventRecord
    }
  } catch {
    // continue gracefully
  }

  const record: AutomationEventRecord = {
    eventId,
    eventType: params.eventType,
    idempotencyKey,
    entityType: params.entityType,
    entityId: params.entityId,
    payload: params.payload,
    status: 'pending',
    attempts: 0,
    maxAttempts: 3,
    createdAt: now,
    updatedAt: now,
  }

  await db.collection('automationEvents').doc(eventId).set(record)

  if (params.dispatchImmediately) {
    return dispatchAutomationEvent(eventId, db)
  }

  return record
}

export async function dispatchAutomationEvent(
  eventId: string,
  dbOverride?: Firestore
): Promise<AutomationEventRecord | null> {
  const db = dbOverride || getAdminDb()
  if (!db) return null

  const eventRef = db.collection('automationEvents').doc(eventId)
  const snap = await eventRef.get()
  if (!snap.exists) return null

  const event = snap.data() as AutomationEventRecord
  const workflows = await ensureAutomationWorkflowSettings(db)
  const matchingWorkflow = workflows.find(
    (w) => w.eventType === event.eventType && w.enabled
  )

  const configSummary = getSafeAutomationConfigSummary()
  const now = new Date().toISOString()

  if (!matchingWorkflow && event.eventType !== 'system.test_ping') {
    const skipped: Partial<AutomationEventRecord> = {
      status: 'skipped_unconfigured',
      lastError: `Workflow for '${event.eventType}' is currently disabled.`,
      updatedAt: now,
    }
    await eventRef.update(skipped)
    return { ...event, ...skipped }
  }

  if (!configSummary.n8nConfigured || !process.env.N8N_BASE_WEBHOOK_URL) {
    const skipped: Partial<AutomationEventRecord> = {
      status: 'skipped_unconfigured',
      lastError:
        configSummary.validationIssue ||
        'N8N_BASE_WEBHOOK_URL is not configured on the server.',
      updatedAt: now,
    }
    await eventRef.update(skipped)

    await db
      .collection('automationExecutions')
      .doc()
      .set({
        executionId: `exec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        eventId,
        eventType: event.eventType,
        workflowKey: matchingWorkflow?.key,
        workflowName: matchingWorkflow?.name || event.eventType,
        direction: 'outbound',
        status: 'failed',
        error: skipped.lastError,
        createdAt: now,
      } satisfies AutomationExecutionRecord)
      .catch(() => {})

    return { ...event, ...skipped }
  }

  const baseUrl = process.env.N8N_BASE_WEBHOOK_URL.trim().replace(/\/+$/, '')
  const path = (matchingWorkflow?.webhookPath || '/webhook/sylen/test-ping').replace(
    /^\/?/,
    '/'
  )
  const fullUrl = `${baseUrl}${path}`
  const targetValidation = validateWebhookTargetUrl(fullUrl)
  if (!targetValidation.valid) {
    const blocked: Partial<AutomationEventRecord> = {
      status: 'dead_letter',
      lastError: targetValidation.reason || 'Blocked target webhook URL.',
      updatedAt: now,
    }
    await eventRef.update(blocked)
    return { ...event, ...blocked }
  }

  const maxAttempts = matchingWorkflow?.maxRetries ?? event.maxAttempts ?? 3
  const nextAttempts = (event.attempts || 0) + 1
  await eventRef.update({ status: 'processing', attempts: nextAttempts, lastAttemptAt: now, updatedAt: now })

  const envelope = {
    eventId: event.eventId,
    eventType: event.eventType,
    idempotencyKey: event.idempotencyKey,
    entityType: event.entityType,
    entityId: event.entityId,
    timestamp: now,
    data: event.payload,
  }
  const bodyStr = JSON.stringify(envelope)
  const timestampSec = String(Math.floor(Date.now() / 1000))
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Sylen-Event-Id': event.eventId,
    'X-Sylen-Event-Type': event.eventType,
    'X-Sylen-Idempotency-Key': event.idempotencyKey,
    'X-Sylen-Timestamp': timestampSec,
  }

  const webhookSecret = process.env.N8N_WEBHOOK_SECRET?.trim()
  if (webhookSecret) {
    headers['X-Sylen-Signature'] = signWebhookPayload({
      secret: webhookSecret,
      timestamp: timestampSec,
      body: bodyStr,
    })
  }
  if (process.env.N8N_API_KEY?.trim()) {
    headers['X-Sylen-Api-Key'] = process.env.N8N_API_KEY.trim()
  }

  const startMs = Date.now()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)

  try {
    const res = await fetch(fullUrl, {
      method: 'POST',
      headers,
      body: bodyStr,
      signal: controller.signal,
    })
    clearTimeout(timeout)
    const durationMs = Date.now() - startMs
    const responseText = (await res.text().catch(() => '')).slice(0, 500)
    const finishedAt = new Date().toISOString()

    if (res.ok) {
      const updates: Partial<AutomationEventRecord> = {
        status: 'delivered',
        lastHttpStatus: res.status,
        deliveredAt: finishedAt,
        lastError: undefined,
        updatedAt: finishedAt,
      }
      await eventRef.update(updates)
      await db.collection('automationExecutions').doc().set({
        executionId: `exec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        eventId,
        eventType: event.eventType,
        workflowKey: matchingWorkflow?.key,
        workflowName: matchingWorkflow?.name || event.eventType,
        direction: 'outbound',
        status: 'success',
        httpStatus: res.status,
        durationMs,
        requestSummary: `POST ${path} (${event.entityId})`,
        responseSummary: responseText || `HTTP ${res.status}`,
        createdAt: finishedAt,
      } satisfies AutomationExecutionRecord)
      return { ...event, ...updates, attempts: nextAttempts }
    }

    const backoffMinutes = Math.pow(2, nextAttempts) * 2
    const nextRetryAt = new Date(Date.now() + backoffMinutes * 60_000).toISOString()
    const failedStatus = nextAttempts >= maxAttempts ? 'dead_letter' : 'failed'
    const updates: Partial<AutomationEventRecord> = {
      status: failedStatus,
      lastHttpStatus: res.status,
      lastError: `HTTP ${res.status}: ${responseText || 'Webhook returned error'}`,
      nextRetryAt: failedStatus === 'failed' ? nextRetryAt : undefined,
      updatedAt: finishedAt,
    }
    await eventRef.update(updates)
    await db.collection('automationExecutions').doc().set({
      executionId: `exec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      eventId,
      eventType: event.eventType,
      workflowKey: matchingWorkflow?.key,
      workflowName: matchingWorkflow?.name || event.eventType,
      direction: 'outbound',
      status: 'failed',
      httpStatus: res.status,
      durationMs,
      requestSummary: `POST ${path} (${event.entityId})`,
      error: updates.lastError,
      createdAt: finishedAt,
    } satisfies AutomationExecutionRecord)
    return { ...event, ...updates, attempts: nextAttempts }
  } catch (err) {
    clearTimeout(timeout)
    const durationMs = Date.now() - startMs
    const finishedAt = new Date().toISOString()
    const msg = err instanceof Error ? err.message : 'Outbound webhook dispatch error'
    const backoffMinutes = Math.pow(2, nextAttempts) * 2
    const failedStatus = nextAttempts >= maxAttempts ? 'dead_letter' : 'failed'
    const updates: Partial<AutomationEventRecord> = {
      status: failedStatus,
      lastError: msg,
      nextRetryAt:
        failedStatus === 'failed'
          ? new Date(Date.now() + backoffMinutes * 60_000).toISOString()
          : undefined,
      updatedAt: finishedAt,
    }
    await eventRef.update(updates)
    await db.collection('automationExecutions').doc().set({
      executionId: `exec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      eventId,
      eventType: event.eventType,
      workflowKey: matchingWorkflow?.key,
      workflowName: matchingWorkflow?.name || event.eventType,
      direction: 'outbound',
      status: 'failed',
      durationMs,
      requestSummary: `POST ${path} (${event.entityId})`,
      error: msg,
      createdAt: finishedAt,
    } satisfies AutomationExecutionRecord)
    return { ...event, ...updates, attempts: nextAttempts }
  }
}
