import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import {
  dispatchAutomationEvent,
  enqueueAutomationEvent,
  ensureAutomationWorkflowSettings,
  getSafeAutomationConfigSummary,
} from '@/lib/super-admin/n8n-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type {
  AutomationEventRecord,
  AutomationExecutionRecord,
} from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const patchWorkflowSchema = z.object({
  key: z.string().min(3).max(80),
  enabled: z.boolean().optional(),
  maxRetries: z.number().int().min(1).max(5).optional(),
  webhookPath: z
    .string()
    .trim()
    .regex(/^\/webhook\/[a-zA-Z0-9/_-]+$/, 'Webhook path must start with /webhook/')
    .optional(),
})

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('test_ping') }),
  z.object({ action: z.literal('retry_event'), eventId: z.string().min(4) }),
  z.object({ action: z.literal('process_due_retries') }),
])

function buildSanitizedN8nBlueprint(workflowKey: string, name: string, path: string) {
  return {
    name: `SYLEN — ${name}`,
    nodes: [
      {
        name: 'Webhook Trigger',
        type: 'n8n-nodes-base.webhook',
        typeVersion: 2,
        parameters: {
          httpMethod: 'POST',
          path: path.replace(/^\/webhook\//, ''),
          responseMode: 'responseNode',
        },
      },
      {
        name: 'Verify Signature Header',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        notes: 'Validates X-Sylen-Timestamp replay window and HMAC SHA-256 signature.',
      },
      {
        name: 'Notify Studio / Callback',
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.2,
        onError: 'continueErrorOutput',
        retryOnFail: true,
        maxTries: 3,
        waitBetweenTries: 5000,
        credentials: {
          httpHeaderAuth: {
            name: 'SYLEN Callback Credential (configure in n8n UI)',
          },
        },
      },
      {
        name: 'Respond 200 OK',
        type: 'n8n-nodes-base.respondToWebhook',
        typeVersion: 1.1,
        parameters: {
          respondWith: 'json',
          responseBody: '={{ { success: true, receivedEventId: $json.eventId } }}',
          options: { responseCode: 200 },
        },
      },
    ],
    meta: {
      workflowKey,
      note: 'Import template into n8n and bind encrypted credentials inside n8n UI. No secrets are embedded in this export.',
    },
  }
}

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'automations:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const [workflows, eventsSnap, execSnap] = await Promise.all([
      ensureAutomationWorkflowSettings(db),
      db.collection('automationEvents').get(),
      db.collection('automationExecutions').get(),
    ])

    const events = eventsSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as AutomationEventRecord)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100)

    const executions = execSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as AutomationExecutionRecord)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100)

    return NextResponse.json({
      success: true,
      data: {
        config: getSafeAutomationConfigSummary(),
        workflows: workflows.map((w) => ({
          ...w,
          blueprint: buildSanitizedN8nBlueprint(w.key, w.name, w.webhookPath),
        })),
        events,
        executions,
      },
    })
  } catch (error) {
    console.error('Error loading automations data:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load automation centre.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'automations:manage')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = patchWorkflowSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    await ensureAutomationWorkflowSettings(db)
    const ref = db.collection('automationConfigs').doc(parsed.data.key)
    const snap = await ref.get()
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Workflow key not found.' }, { status: 404 })
    }

    const now = new Date().toISOString()
    const updates: Record<string, unknown> = {
      updatedAt: now,
      updatedBy: auth.user.email,
    }
    if (parsed.data.enabled !== undefined) updates.enabled = parsed.data.enabled
    if (parsed.data.maxRetries !== undefined) updates.maxRetries = parsed.data.maxRetries
    if (parsed.data.webhookPath !== undefined) updates.webhookPath = parsed.data.webhookPath

    await ref.update(updates)

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_AUTOMATION_WORKFLOW',
      collectionName: 'automationConfigs',
      documentId: parsed.data.key,
      updatedData: updates,
      request,
    })

    const updated = (await ref.get()).data()
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Error updating automation workflow:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update workflow configuration.' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'automations:dispatch')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const parsed = actionSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid action payload.' },
      { status: 400 }
    )
  }

  const actionData = parsed.data
  try {
    if (actionData.action === 'test_ping') {
      if (!hasSuperAdminPermission(auth.user.role, 'automations:dispatch')) {
        return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
      }
      const event = await enqueueAutomationEvent({
        eventType: 'system.test_ping',
        entityType: 'system',
        entityId: `ping_${Date.now()}`,
        dispatchImmediately: true,
        payload: {
          triggeredBy: auth.user.email,
          source: 'SYLEN Super Admin Platform',
        },
      })
      await recordSuperAdminAuditLog({
        actorUid: auth.user.uid,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'SUPER_ADMIN_N8N_TEST_PING',
        collectionName: 'automationEvents',
        documentId: event?.eventId || 'test_ping',
        updatedData: { status: event?.status },
        request,
      })
      return NextResponse.json({ success: true, data: event })
    }

    if (actionData.action === 'retry_event') {
      const result = await dispatchAutomationEvent(actionData.eventId)
      if (!result) {
        return NextResponse.json({ success: false, error: 'Outbox event not found.' }, { status: 404 })
      }
      await recordSuperAdminAuditLog({
        actorUid: auth.user.uid,
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        action: 'SUPER_ADMIN_N8N_RETRY_EVENT',
        collectionName: 'automationEvents',
        documentId: actionData.eventId,
        updatedData: { status: result.status, attempts: result.attempts },
        request,
      })
      return NextResponse.json({ success: true, data: result })
    }

    // process_due_retries
    const nowMs = Date.now()
    const pendingSnap = await db
      .collection('automationEvents')
      .where('status', 'in', ['pending', 'failed'])
      .get()

    let processed = 0
    for (const doc of pendingSnap.docs) {
      const ev = doc.data() as AutomationEventRecord
      if (ev.nextRetryAt && new Date(ev.nextRetryAt).getTime() > nowMs) {
        continue
      }
      await dispatchAutomationEvent(ev.eventId)
      processed++
    }

    return NextResponse.json({ success: true, data: { processed } })
  } catch (error) {
    console.error('Error dispatching automation action:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to execute automation action.' },
      { status: 500 }
    )
  }
}
