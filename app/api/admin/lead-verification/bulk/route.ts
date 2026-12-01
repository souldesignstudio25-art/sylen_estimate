import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateAdminRequest } from '@/lib/auth/server'
import {
  filterAndSortVerificationGroups,
  restoreVerificationGroups,
  softDeleteVerificationGroups,
} from '@/lib/crm/verification-deletion'
import { getAdminDb } from '@/lib/firebase/admin'
import type { CustomerRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const bulkSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('soft_delete'),
    mode: z.literal('selected').default('selected'),
    customerIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Select at least one lead verification group to delete.')
      .max(500),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('soft_delete_filtered'),
    search: z.string().optional(),
    verificationStatus: z.string().optional(),
    approvalStatus: z.string().optional(),
    expectedCount: z.number().int().positive(),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('restore'),
    customerIds: z
      .array(z.string().trim().min(1))
      .min(1, 'Select at least one deleted group to restore.')
      .max(500),
  }),
])

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = bulkSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid bulk request.' },
      { status: 400 }
    )
  }

  const input = parsed.data

  try {
    if (input.action === 'soft_delete') {
      const result = await softDeleteVerificationGroups(db, {
        customerIds: input.customerIds,
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
        reason: input.reason,
      })
      return NextResponse.json({ success: true, data: result })
    }

    if (input.action === 'soft_delete_filtered') {
      const snap = await db.collection('customers').get()
      const allCustomers = snap.docs
        .map((d: QueryDocumentSnapshot) => d.data() as CustomerRecord)
        .filter((c) => !c.mergedIntoCustomerId)

      const { groups: matching } = filterAndSortVerificationGroups(allCustomers, {
        view: 'active',
        search: input.search,
        verificationStatus: input.verificationStatus,
        approvalStatus: input.approvalStatus,
      })

      if (matching.length !== input.expectedCount) {
        return NextResponse.json(
          {
            success: false,
            error: `Filtered group count changed (${matching.length} matching now vs ${input.expectedCount} expected). Please refresh and re-confirm.`,
          },
          { status: 409 }
        )
      }

      const result = await softDeleteVerificationGroups(db, {
        customerIds: matching.map((g) => g.customerId),
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
        reason: input.reason,
        isFilteredBatch: true,
      })
      return NextResponse.json({ success: true, data: result })
    }

    const result = await restoreVerificationGroups(db, {
      customerIds: input.customerIds,
      actorUid: auth.admin.uid,
      actorEmail: auth.admin.email,
    })
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('Lead verification bulk operation failed:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process bulk lead verification operation.' },
      { status: 500 }
    )
  }
}
