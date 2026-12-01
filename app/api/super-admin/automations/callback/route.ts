import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminDb } from '@/lib/firebase/admin'
import { verifyWebhookSignature } from '@/lib/super-admin/n8n-server'
import { recordLeadActivity } from '@/lib/super-admin/crm-server'
import type { AutomationExecutionRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const callbackSchema = z.object({
  eventId: z.string().min(4).max(120).optional(),
  eventType: z.string().min(2).max(120),
  workflowName: z.string().min(2).max(160),
  estimateId: z.string().min(4).max(120).optional(),
  status: z.enum(['success', 'failed']),
  summary: z.string().max(400).optional(),
  error: z.string().max(400).optional(),
})

export async function POST(request: Request) {
  const callbackSecret = process.env.N8N_CALLBACK_SECRET?.trim()
  if (!callbackSecret) {
    return NextResponse.json(
      { success: false, error: 'N8N_CALLBACK_SECRET is not configured on this server.' },
      { status: 503 }
    )
  }

  const rawBody = await request.text()
  const sigHeader = request.headers.get('x-sylen-signature') || ''
  const tsHeader = request.headers.get('x-sylen-timestamp') || ''

  const verification = verifyWebhookSignature({
    secret: callbackSecret,
    signatureHeader: sigHeader,
    timestampHeader: tsHeader,
    body: rawBody,
  })

  if (!verification.valid) {
    return NextResponse.json(
      { success: false, error: verification.reason || 'Invalid callback signature.' },
      { status: 401 }
    )
  }

  let jsonBody: unknown
  try {
    jsonBody = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const parsed = callbackSchema.safeParse(jsonBody)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 })
  }

  const data = parsed.data
  const now = new Date().toISOString()
  const executionId = `cb_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`

  const execRecord: AutomationExecutionRecord = {
    executionId,
    eventId: data.eventId,
    eventType: data.eventType,
    workflowName: data.workflowName,
    direction: 'inbound_callback',
    status: data.status,
    responseSummary: data.summary,
    error: data.error,
    createdAt: now,
  }

  await db.collection('automationExecutions').doc(executionId).set(execRecord)

  if (data.estimateId) {
    await recordLeadActivity(db, {
      estimateId: data.estimateId,
      type: 'automation',
      summary: `n8n workflow '${data.workflowName}' reported ${data.status}`,
      details: data.summary || data.error,
      actorUid: 'n8n_automation',
      actorName: 'n8n Automation Engine',
      actorEmail: 'automation@sdesign.co.in',
      metadata: { executionId, eventId: data.eventId },
    }).catch(() => {})
  }

  return NextResponse.json({ success: true, data: { executionId } })
}
