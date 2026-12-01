import { NextResponse } from 'next/server'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { filterAndSortVerificationGroups } from '@/lib/crm/verification-deletion'
import {
  computeVerificationDashboardSummary,
  syncHistoricalEnquiriesToVerificationGroups,
} from '@/lib/crm/verification-gateway'
import {
  buildCustomerSyncSummary,
  getSuperAdminSyncConfig,
  sanitizeSyncError,
  type NormalAdminSyncEventRecord,
} from '@/lib/integrations/super-admin-sync'
import { getAdminDb } from '@/lib/firebase/admin'
import type { CustomerRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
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

  try {
    const url = new URL(request.url)
    const viewParam = url.searchParams.get('view') === 'deleted' ? 'deleted' : 'active'
    if (
      viewParam === 'deleted' &&
      auth.admin.role !== 'Super Admin' &&
      auth.admin.role !== 'Admin'
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Only Admin or Super Admin roles can inspect deleted groups.' },
        { status: 403 }
      )
    }

    const search = (url.searchParams.get('search') || '').trim()
    const verificationStatus = url.searchParams.get('verificationStatus') || ''
    const approvalStatus = url.searchParams.get('approvalStatus') || ''
    const sort = url.searchParams.get('sort') || 'latest' // latest | oldest | enquiries
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10))
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10)))

    // Ensure any ungrouped historical/new estimates appear in Lead Verification as pending review
    await syncHistoricalEnquiriesToVerificationGroups(db, 'system', 'system@sylen.enquiries')

    const [customersSnap, estimatesCountSnap, syncEventsSnap] = await Promise.all([
      db.collection('customers').get(),
      db.collection('estimates').where('isDeleted', '==', false).count().get(),
      db.collection('normalAdminSyncEvents').get(),
    ])

    const allSyncEvents = syncEventsSnap.docs.map(
      (doc: QueryDocumentSnapshot) => doc.data() as NormalAdminSyncEventRecord
    )

    const allCustomers = customersSnap.docs
      .map((doc: QueryDocumentSnapshot) => doc.data() as CustomerRecord)
      .filter((c) => !c.mergedIntoCustomerId)

    const summary = computeVerificationDashboardSummary(
      allCustomers,
      estimatesCountSnap.data().count
    )

    const { groups: filtered, activeCount, deletedCount } = filterAndSortVerificationGroups(
      allCustomers,
      {
        view: viewParam,
        search,
        verificationStatus,
        approvalStatus,
        sort,
      }
    )

    const totalCount = filtered.length
    const totalPages = Math.max(1, Math.ceil(totalCount / limit))
    const offset = (page - 1) * limit
    const paginated = filtered.slice(offset, offset + limit).map((group) => ({
      ...group,
      syncSummary: buildCustomerSyncSummary(group, allSyncEvents),
    }))
    const syncCfg = getSuperAdminSyncConfig()

    return NextResponse.json({
      success: true,
      data: {
        summary,
        groups: paginated,
        syncConfig: {
          configured: syncCfg.configured,
          targetHostMasked: syncCfg.targetHostMasked,
          reason: syncCfg.reason ? sanitizeSyncError(syncCfg.reason) : null,
        },
        counts: {
          activeCount,
          deletedCount,
        },
        pagination: {
          page,
          limit,
          totalCount,
          totalPages,
        },
      },
    })
  } catch (error) {
    console.error('Error loading Lead Verification groups:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load Lead Verification records.' },
      { status: 500 }
    )
  }
}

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

  try {
    const result = await syncHistoricalEnquiriesToVerificationGroups(
      db,
      auth.admin.uid,
      auth.admin.email
    )
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('Error running historical verification sync:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to synchronize historical enquiries.' },
      { status: 500 }
    )
  }
}
