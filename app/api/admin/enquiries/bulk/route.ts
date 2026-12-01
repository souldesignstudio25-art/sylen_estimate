import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateAdminRequest } from '@/lib/auth/server'
import {
  filterAndSortEnquiries,
  permanentlyDeleteEnquiries,
  restoreEnquiries,
  softDeleteEnquiries,
} from '@/lib/crm/enquiry-deletion'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'

export const dynamic = 'force-dynamic'

const bulkSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('soft_delete'),
    estimateIds: z
      .array(z.string().trim().min(3).max(120))
      .min(1, 'At least one enquiry ID must be selected.')
      .max(1000, 'Maximum 1000 enquiries per bulk request.'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('soft_delete_filtered'),
    filters: z.object({
      search: z.string().optional(),
      status: z.string().optional(),
      propertyType: z.string().optional(),
      finishLevel: z.string().optional(),
      sort: z.string().optional(),
    }),
    expectedCount: z.number().int().min(1),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('restore'),
    estimateIds: z
      .array(z.string().trim().min(3).max(120))
      .min(1, 'At least one enquiry ID is required.')
      .max(1000),
  }),
  z.object({
    action: z.literal('permanent_delete'),
    estimateIds: z
      .array(z.string().trim().min(3).max(120))
      .min(1, 'At least one enquiry ID is required.')
      .max(500),
    confirmationText: z.literal('DELETE PERMANENTLY'),
    reason: z.string().trim().max(500).optional(),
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

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { success: false, error: 'Malformed JSON payload.' },
      { status: 400 }
    )
  }

  const parsed = bulkSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid bulk request.' },
      { status: 400 }
    )
  }

  const input = parsed.data
  try {
    if (input.action === 'soft_delete') {
      const result = await softDeleteEnquiries(db, {
        estimateIds: input.estimateIds,
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
        reason: input.reason,
        actionName: 'BULK_SOFT_DELETE_ENQUIRIES',
      })
      return NextResponse.json({ success: true, data: result })
    }

    if (input.action === 'soft_delete_filtered') {
      const snapshot = await db.collection('estimates').get()
      const rawDocs = snapshot.docs.map(
        (doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }) as unknown as EstimateRecord
      )
      const { records } = filterAndSortEnquiries(rawDocs, {
        ...input.filters,
        view: 'active',
      })

      if (records.length === 0) {
        return NextResponse.json(
          { success: false, error: 'No active enquiries match the specified filters.' },
          { status: 400 }
        )
      }

      if (records.length !== input.expectedCount) {
        return NextResponse.json(
          {
            success: false,
            error: `Matching count changed (${records.length} currently match vs ${input.expectedCount} expected). Please refresh filters and confirm again.`,
          },
          { status: 409 }
        )
      }

      const result = await softDeleteEnquiries(db, {
        estimateIds: records.map((r) => r.estimateId),
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
        reason: input.reason || 'Bulk delete all filtered enquiries',
        actionName: 'BULK_SOFT_DELETE_FILTERED_ENQUIRIES',
        isFilteredBatch: true,
      })
      return NextResponse.json({ success: true, data: result })
    }

    if (input.action === 'restore') {
      const result = await restoreEnquiries(db, {
        estimateIds: input.estimateIds,
        actorUid: auth.admin.uid,
        actorEmail: auth.admin.email,
      })
      return NextResponse.json({ success: true, data: result })
    }

    // permanent_delete strictly restricted to Super Admin role
    if (auth.admin.role !== 'Super Admin') {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Only Super Admin role can permanently delete archived enquiries.',
        },
        { status: 403 }
      )
    }

    const result = await permanentlyDeleteEnquiries(db, {
      estimateIds: input.estimateIds,
      actorUid: auth.admin.uid,
      actorEmail: auth.admin.email,
      reason: input.reason,
    })
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('Error processing bulk enquiry operation:', error)
    return NextResponse.json(
      { success: false, error: 'Bulk enquiry operation failed.' },
      { status: 500 }
    )
  }
}
