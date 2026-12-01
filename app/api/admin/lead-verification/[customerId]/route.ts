import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateAdminRequest } from '@/lib/auth/server'
import {
  restoreVerificationGroups,
  softDeleteVerificationGroups,
} from '@/lib/crm/verification-deletion'
import { recordVerificationAudit } from '@/lib/crm/verification-gateway'
import {
  buildCustomerSyncSummary,
  isSyncEventForCustomer,
  queueCustomerApprovalRevokedSync,
  sanitizeOutboxEventForAdmin,
  type NormalAdminSyncEventRecord,
} from '@/lib/integrations/super-admin-sync'
import { buildCustomerIdFromEstimate } from '@/lib/super-admin/crm-server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('log_contact'),
    channel: z.enum(['Phone', 'WhatsApp', 'Email']).default('Phone'),
    notes: z.string().trim().max(1500).optional(),
  }),
  z.object({
    action: z.literal('update_notes'),
    notes: z.string().trim().max(1500),
  }),
  z.object({
    action: z.literal('verify'),
    notes: z.string().trim().max(1500).optional(),
  }),
  z.object({
    action: z.literal('reject'),
    reason: z.string().trim().min(2, 'Please enter a rejection reason.').max(1000),
  }),
  z.object({
    action: z.literal('reopen'),
    notes: z.string().trim().max(1500).optional(),
  }),
  z.object({
    action: z.literal('revoke_approval'),
    reason: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal('soft_delete'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('restore'),
  }),
])

export async function GET(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> }
) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status || 401 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database is not initialized.' },
      { status: 503 }
    )
  }

  const { customerId } = await params
  try {
    const custSnap = await db.collection('customers').doc(customerId).get()
    if (!custSnap.exists) {
      return NextResponse.json({ success: false, error: 'Customer group not found.' }, { status: 404 })
    }

    const customer = custSnap.data() as CustomerRecord
    if (
      customer.isDeleted &&
      auth.admin.role !== 'Super Admin' &&
      auth.admin.role !== 'Admin'
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Unauthorized access to deleted group.' },
        { status: 403 }
      )
    }
    const linkedIds = new Set<string>(customer.linkedEstimateIds || [])

    // Also inspect all non-deleted estimates in case any matching phone hasn't been appended yet
    const estSnap = await db.collection('estimates').where('isDeleted', '==', false).get()
    const enquiries: EstimateRecord[] = []
    estSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
      const est = doc.data() as EstimateRecord
      if (linkedIds.has(est.estimateId) || buildCustomerIdFromEstimate(est) === customerId) {
        enquiries.push(est)
      }
    })

    enquiries.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )

    const [auditSnap, syncSnap] = await Promise.all([
      db
        .collection('auditLogs')
        .where('documentId', '==', customerId)
        .get(),
      db.collection('normalAdminSyncEvents').get(),
    ])

    const auditHistory = auditSnap.docs
      .map((d: QueryDocumentSnapshot) => ({ id: d.id, ...d.data() }))
      .sort(
        (a: Record<string, unknown>, b: Record<string, unknown>) =>
          new Date(String(b.timestamp || 0)).getTime() -
          new Date(String(a.timestamp || 0)).getTime()
      )
      .slice(0, 40)

    const normalizedCustomer: CustomerRecord = {
      ...customer,
      verificationStatus: customer.verificationStatus || 'pending',
      superAdminApprovalStatus: customer.superAdminApprovalStatus || 'not_approved',
    }
    const allSyncEvents = syncSnap.docs.map(
      (d: QueryDocumentSnapshot) => d.data() as NormalAdminSyncEventRecord
    )
    const customerSyncEvents = allSyncEvents
      .filter((ev) => isSyncEventForCustomer(ev, normalizedCustomer))
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      )
    const syncSummary = buildCustomerSyncSummary(normalizedCustomer, customerSyncEvents)
    const syncHistory = customerSyncEvents.slice(0, 15).map(sanitizeOutboxEventForAdmin)

    return NextResponse.json({
      success: true,
      data: {
        customer: normalizedCustomer,
        enquiries,
        auditHistory,
        syncSummary,
        syncHistory,
      },
    })
  } catch (error) {
    console.error('Error loading verification dossier:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load customer verification details.' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> }
) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated || !auth.admin) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status || 401 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database is not initialized.' },
      { status: 503 }
    )
  }

  const { customerId } = await params
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = actionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  const input = parsed.data
  const requiresSeniorRole =
    input.action === 'verify' ||
    input.action === 'reject' ||
    input.action === 'reopen' ||
    input.action === 'revoke_approval' ||
    input.action === 'soft_delete' ||
    input.action === 'restore'

  if (requiresSeniorRole && auth.admin.role !== 'Super Admin' && auth.admin.role !== 'Admin') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Only Admin or Super Admin roles can perform this action.' },
      { status: 403 }
    )
  }

  try {
    const custRef = db.collection('customers').doc(customerId)
    const custSnap = await custRef.get()
    if (!custSnap.exists) {
      return NextResponse.json({ success: false, error: 'Customer group not found.' }, { status: 404 })
    }

    const current = custSnap.data() as CustomerRecord
    const now = new Date().toISOString()

    if (input.action === 'soft_delete') {
      const result = await softDeleteVerificationGroups(db, {
        customerIds: [customerId],
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
        reason: input.reason,
      })
      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated, operation: result })
    }

    if (input.action === 'restore') {
      const result = await restoreVerificationGroups(db, {
        customerIds: [customerId],
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
      })
      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated, operation: result })
    }

    if (current.isDeleted) {
      return NextResponse.json(
        { success: false, error: 'Restore this deleted verification group before changing its verification status.' },
        { status: 400 }
      )
    }

    if (input.action === 'log_contact') {
      const nextCount = (current.contactAttemptsCount || 0) + 1
      const combinedNotes = input.notes
        ? current.verificationNotes
          ? `${current.verificationNotes}\n[${new Date(now).toLocaleString('en-IN')} - ${input.channel}]: ${input.notes}`
          : `[${new Date(now).toLocaleString('en-IN')} - ${input.channel}]: ${input.notes}`
        : current.verificationNotes

      const updates: Record<string, unknown> = {
        contactAttemptsCount: nextCount,
        lastContactAttemptAt: now,
        updatedAt: now,
      }
      if (combinedNotes !== undefined) updates.verificationNotes = combinedNotes
      await custRef.update(updates)

      // Update contactStatus on pending estimates softly without altering quotes
      for (const estId of current.linkedEstimateIds || []) {
        await db
          .collection('estimates')
          .doc(estId)
          .update({ contactStatus: 'Contacted', updatedAt: now })
          .catch(() => {})
      }

      await recordVerificationAudit(db, {
        adminUid: auth.admin.uid,
        adminEmail: auth.admin.email,
        action: 'LEAD_CONTACT_ATTEMPT_RECORDED',
        customerId,
        previousData: { contactAttemptsCount: current.contactAttemptsCount || 0 },
        updatedData: { contactAttemptsCount: nextCount, channel: input.channel, notes: input.notes || null },
      })

      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated })
    }

    if (input.action === 'update_notes') {
      await custRef.update({ verificationNotes: input.notes, updatedAt: now })
      await recordVerificationAudit(db, {
        adminUid: auth.admin.uid,
        adminEmail: auth.admin.email,
        action: 'LEAD_VERIFICATION_NOTES_UPDATED',
        customerId,
        previousData: { verificationNotes: current.verificationNotes || null },
        updatedData: { verificationNotes: input.notes },
      })
      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated })
    }

    if (input.action === 'verify') {
      const updates: Partial<CustomerRecord> = {
        verificationStatus: 'verified',
        verifiedAt: now,
        verifiedByAdminUid: auth.admin.uid,
        verifiedByAdminEmail: auth.admin.email,
        rejectionReason: undefined,
        rejectedAt: undefined,
        rejectedByAdminUid: undefined,
        rejectedByAdminEmail: undefined,
        updatedAt: now,
      }
      if (input.notes !== undefined) {
        updates.verificationNotes = input.notes
      }
      const clean = Object.fromEntries(Object.entries(updates).filter(([, v]) => v !== undefined))
      await custRef.update(clean)

      await recordVerificationAudit(db, {
        adminUid: auth.admin.uid,
        adminEmail: auth.admin.email,
        action: 'LEAD_GROUP_VERIFIED',
        customerId,
        previousData: { verificationStatus: current.verificationStatus || 'pending' },
        updatedData: {
          verificationStatus: 'verified',
          verifiedByAdminUid: auth.admin.uid,
          linkedEstimateIds: current.linkedEstimateIds || [],
          notes: input.notes || null,
        },
      })

      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated })
    }

    if (input.action === 'reject') {
      const updates: Record<string, unknown> = {
        verificationStatus: 'rejected',
        rejectedAt: now,
        rejectedByAdminUid: auth.admin.uid,
        rejectedByAdminEmail: auth.admin.email,
        rejectionReason: input.reason,
        // Revoke Super Admin publication immediately if a verified/approved customer is rejected
        superAdminApprovalStatus: 'not_approved',
        updatedAt: now,
      }
      await custRef.update(updates)

      await recordVerificationAudit(db, {
        adminUid: auth.admin.uid,
        adminEmail: auth.admin.email,
        action: 'LEAD_GROUP_REJECTED',
        customerId,
        previousData: {
          verificationStatus: current.verificationStatus || 'pending',
          superAdminApprovalStatus: current.superAdminApprovalStatus || 'not_approved',
        },
        updatedData: {
          verificationStatus: 'rejected',
          superAdminApprovalStatus: 'not_approved',
          reason: input.reason,
          linkedEstimateIds: current.linkedEstimateIds || [],
        },
      })

      if (current.superAdminApprovalStatus === 'approved') {
        await queueCustomerApprovalRevokedSync(db, {
          customerId,
          actorUid: auth.admin.uid,
          actorEmail: auth.admin.email,
          reason: input.reason,
        }).catch((err) => console.error('Non-blocking Super Admin rejection revoke sync failed:', err))
      }

      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated })
    }

    if (input.action === 'reopen') {
      if ((current.verificationStatus || 'pending') !== 'rejected') {
        return NextResponse.json(
          { success: false, error: 'Only rejected lead groups can be reopened.' },
          { status: 400 }
        )
      }
      const updates: Record<string, unknown> = {
        verificationStatus: 'pending',
        superAdminApprovalStatus: 'not_approved',
        updatedAt: now,
      }
      if (input.notes) {
        updates.verificationNotes = current.verificationNotes
          ? `${current.verificationNotes}\n[Reopened ${new Date(now).toLocaleString('en-IN')}]: ${input.notes}`
          : `[Reopened ${new Date(now).toLocaleString('en-IN')}]: ${input.notes}`
      }
      await custRef.update(updates)

      await recordVerificationAudit(db, {
        adminUid: auth.admin.uid,
        adminEmail: auth.admin.email,
        action: 'REJECTED_LEAD_REOPENED',
        customerId,
        previousData: { verificationStatus: 'rejected' },
        updatedData: { verificationStatus: 'pending', notes: input.notes || null },
      })

      const updated = (await custRef.get()).data()
      return NextResponse.json({ success: true, data: updated })
    }

    // revoke_approval
    await custRef.update({
      superAdminApprovalStatus: 'not_approved',
      updatedAt: now,
    })
    await recordVerificationAudit(db, {
      adminUid: auth.admin.uid,
      adminEmail: auth.admin.email,
      action: 'SUPER_ADMIN_APPROVAL_REVOKED',
      customerId,
      previousData: { superAdminApprovalStatus: current.superAdminApprovalStatus || 'approved' },
      updatedData: { superAdminApprovalStatus: 'not_approved', reason: input.reason || null },
    })

    await queueCustomerApprovalRevokedSync(db, {
      customerId,
      actorUid: auth.admin.uid,
      actorEmail: auth.admin.email,
      reason: input.reason,
    }).catch((err) => console.error('Non-blocking Super Admin revoke sync failed:', err))

    const updated = (await custRef.get()).data()
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Error processing verification action:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process verification update.' },
      { status: 500 }
    )
  }
}
