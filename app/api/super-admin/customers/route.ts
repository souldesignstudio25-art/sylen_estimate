import { NextResponse } from 'next/server'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { findOrCreateCustomerForEstimate } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord, LeadManagementRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'customers:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const url = new URL(request.url)
    const search = (url.searchParams.get('search') || '').trim().toLowerCase()
    const duplicatesOnly = url.searchParams.get('duplicatesOnly') === 'true'

    const [customersSnap, estimatesSnap, mgmtSnap] = await Promise.all([
      db.collection('customers').get(),
      db.collection('estimates').where('isDeleted', '==', false).get(),
      db.collection('leadManagement').get(),
    ])

    const mgmtMap = new Map<string, LeadManagementRecord>()
    mgmtSnap.docs.forEach((doc: QueryDocumentSnapshot) => {
      mgmtMap.set(doc.id, doc.data() as LeadManagementRecord)
    })

    // Ensure historical estimates without CRM records are represented cleanly
    if (customersSnap.empty && !estimatesSnap.empty) {
      for (const estDoc of estimatesSnap.docs) {
        const est = estDoc.data() as EstimateRecord
        if (!mgmtMap.has(est.estimateId)) {
          const cust = await findOrCreateCustomerForEstimate(db, est)
          await db
            .collection('leadManagement')
            .doc(est.estimateId)
            .set({
              estimateId: est.estimateId,
              customerId: cust.customerId,
              pipelineStageId: 'new-lead',
              pipelineStageName: 'New Enquiry',
              priority: 'Warm',
              tags: [est.projectCategory === 'exterior' ? 'Exterior' : 'Interior'],
              source: est.source,
              verifiedContractAmount: null,
              revenueVerified: false,
              isArchived: false,
              createdAt: est.createdAt,
              updatedAt: est.updatedAt || est.createdAt,
            })
            .catch(() => {})
        }
      }
    }

    const refreshedSnap =
      customersSnap.empty && !estimatesSnap.empty
        ? await db.collection('customers').get()
        : customersSnap

    let customers = refreshedSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as CustomerRecord)
      .filter((c) => !c.mergedIntoCustomerId)

    // Sales Executive sees only customers with at least one lead assigned to them
    if (!hasSuperAdminPermission(auth.user.role, 'leads:read_all')) {
      const assignedCustomerIds = new Set<string>()
      mgmtMap.forEach((m) => {
        if (m.assignedToUid === auth.user!.uid) {
          assignedCustomerIds.add(m.customerId)
        }
      })
      customers = customers.filter(
        (c) => assignedCustomerIds.has(c.customerId) || c.leadOwnerUid === auth.user!.uid
      )
    }

    if (duplicatesOnly) {
      customers = customers.filter(
        (c) => (c.duplicateCandidateIds?.length || 0) > 0
      )
    }

    if (search) {
      customers = customers.filter(
        (c) =>
          c.fullName.toLowerCase().includes(search) ||
          (c.primaryPhone || '').toLowerCase().includes(search) ||
          (c.primaryEmail || '').toLowerCase().includes(search) ||
          c.customerId.toLowerCase().includes(search)
      )
    }

    customers.sort(
      (a, b) => new Date(b.lastEnquiryAt).getTime() - new Date(a.lastEnquiryAt).getTime()
    )

    return NextResponse.json({
      success: true,
      data: customers,
      totalCount: customers.length,
    })
  } catch (error) {
    console.error('Error loading Super Admin customers:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load customer records.' },
      { status: 500 }
    )
  }
}
