import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  authenticateSuperAdminRequest,
  getBootstrapSecret,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { getSuperAdminSettings } from '@/lib/super-admin/crm-server'
import { getSafeAutomationConfigSummary } from '@/lib/super-admin/n8n-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin'
import { getDefaultAppSettings } from '@/lib/settings/server'
import type { SuperAdminSettings } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const updateSettingsSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  defaultResponseSlaHours: z.number().int().min(1).max(168).optional(),
  highValueThresholdInr: z.number().nonnegative().max(1000000000).optional(),
  duplicateDetectionEnabled: z.boolean().optional(),
  autoAssignNewLeads: z.boolean().optional(),
  defaultAssigneeUid: z.string().optional(),
  n8nEnabled: z.boolean().optional(),
  staleLeadDays: z.number().int().min(1).max(90).optional(),
})

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'overview:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  const adminAuth = getAdminAuth()
  const firebaseAdminConfigured = isFirebaseAdminConfigured()
  const cloudinaryConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  )

  let firestoreHealthy = false
  let firestoreLatencyMs: number | null = null
  const collectionCounts: Record<string, number> = {}
  let crmSettings: SuperAdminSettings | null = null
  let failedOutboxCount = 0

  if (db) {
    const start = Date.now()
    try {
      const [
        estSnap,
        custSnap,
        mgmtSnap,
        taskSnap,
        outboxSnap,
        auditSnap,
        teamSnap,
        loadedSettings,
      ] = await Promise.all([
        db.collection('estimates').where('isDeleted', '==', false).count().get(),
        db.collection('customers').count().get(),
        db.collection('leadManagement').count().get(),
        db.collection('followUpTasks').count().get(),
        db.collection('automationEvents').get(),
        db.collection('auditLogs').count().get(),
        db.collection('superAdminUsers').count().get(),
        getSuperAdminSettings(db),
      ])

      firestoreHealthy = true
      firestoreLatencyMs = Date.now() - start
      collectionCounts.estimates = estSnap.data().count
      collectionCounts.customers = custSnap.data().count
      collectionCounts.leadManagement = mgmtSnap.data().count
      collectionCounts.followUpTasks = taskSnap.data().count
      collectionCounts.automationEvents = outboxSnap.size
      collectionCounts.auditLogs = auditSnap.data().count
      collectionCounts.superAdminUsers = teamSnap.data().count
      crmSettings = loadedSettings

      failedOutboxCount = outboxSnap.docs.filter((d) => {
        const st = d.data().status
        return st === 'failed' || st === 'dead_letter'
      }).length
    } catch (err) {
      console.error('System health Firestore probe error:', err)
      firestoreLatencyMs = Date.now() - start
    }
  }

  const appDefaults = getDefaultAppSettings()
  const n8nSummary = getSafeAutomationConfigSummary()

  const integrations = [
    {
      id: 'firebase',
      name: 'Firebase Auth & Cloud Firestore',
      category: 'Database & Auth',
      configured: firebaseAdminConfigured && firestoreHealthy,
      status: firestoreHealthy ? 'Healthy' : firebaseAdminConfigured ? 'Degraded' : 'Not Configured',
      detail: firestoreHealthy
        ? `Connected (${firestoreLatencyMs} ms latency)`
        : 'Firebase Admin SDK credentials missing or unreachable.',
    },
    {
      id: 'cloudinary',
      name: 'Cloudinary Media CDN',
      category: 'Asset Storage',
      configured: cloudinaryConfigured,
      status: cloudinaryConfigured ? 'Configured' : 'Not Configured',
      detail: cloudinaryConfigured
        ? 'Cloud upload credentials present (server-side only).'
        : 'CLOUDINARY_* environment variables not set.',
    },
    {
      id: 'n8n',
      name: 'n8n Workflow Automation',
      category: 'Automation',
      configured: n8nSummary.n8nConfigured,
      status: n8nSummary.n8nConfigured ? 'Ready' : 'Not Configured',
      detail: n8nSummary.n8nConfigured
        ? `Target host: ${n8nSummary.baseHostMasked} · HMAC signing ${
            n8nSummary.hmacConfigured ? 'enabled' : 'missing'
          }`
        : 'N8N_BASE_WEBHOOK_URL not configured. Outbox persists events safely.',
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp Studio Link',
      category: 'Messaging',
      configured: Boolean(appDefaults.whatsappNumber),
      status: 'Click-to-Chat Active',
      detail: `Public WhatsApp routing target configured (+${appDefaults.whatsappNumber}). Direct WhatsApp Cloud API requires n8n/Meta token integration.`,
    },
    {
      id: 'email_smtp',
      name: 'Automated Email / Payment Gateway',
      category: 'Verified Transactions',
      configured: false,
      status: 'Not Configured',
      detail:
        'No SMTP provider or Stripe/Razorpay ledger is connected yet; contract revenue verification remains manual until integrated.',
    },
  ]

  return NextResponse.json({
    success: true,
    data: {
      health: {
        firestoreHealthy,
        firestoreLatencyMs,
        authHealthy: Boolean(adminAuth),
        bootstrapSecretConfigured: Boolean(getBootstrapSecret()),
        sessionSecretConfigured: Boolean(process.env.SUPER_ADMIN_SESSION_SECRET),
        failedOutboxCount,
        collectionCounts,
        runtimeTimestamp: new Date().toISOString(),
        nodeVersion: process.version,
      },
      integrations: hasSuperAdminPermission(auth.user.role, 'integrations:read')
        ? integrations
        : undefined,
      settings: hasSuperAdminPermission(auth.user.role, 'settings:read') ? crmSettings : undefined,
    },
  })
}

export async function PUT(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'settings:manage')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = updateSettingsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    const previous = await getSuperAdminSettings(db)
    const nextSettings: SuperAdminSettings = {
      ...previous,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.user.email,
    }

    await db.collection('superAdminSettings').doc('crm').set(nextSettings)

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_SETTINGS',
      collectionName: 'superAdminSettings',
      documentId: 'crm',
      previousData: previous as unknown as Record<string, unknown>,
      updatedData: nextSettings as unknown as Record<string, unknown>,
      request,
    })

    return NextResponse.json({ success: true, data: nextSettings })
  } catch (error) {
    console.error('Error saving Super Admin settings:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to save settings.' },
      { status: 500 }
    )
  }
}
