import { NextResponse } from 'next/server'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateAdminRequest } from '@/lib/auth/server'
import {
  computeVerificationDashboardSummary,
  syncHistoricalEnquiriesToVerificationGroups,
} from '@/lib/crm/verification-gateway'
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
    const search = (url.searchParams.get('search') || '').trim().toLowerCase()
    const verificationStatus = url.searchParams.get('verificationStatus') || ''
    const approvalStatus = url.searchParams.get('approvalStatus') || ''
    const sort = url.searchParams.get('sort') || 'latest' // latest | oldest | enquiries
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10))
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10)))

    // Ensure any ungrouped historical/new estimates appear in Lead Verification as pending review
    await syncHistoricalEnquiriesToVerificationGroups(db, 'system', 'system@sylen.enquiries')

    const [customersSnap, estimatesCountSnap] = await Promise.all([
      db.collection('customers').get(),
      db.collection('estimates').where('isDeleted', '==', false).count().get(),
    ])

    const allCustomers = customersSnap.docs
      .map((doc: QueryDocumentSnapshot) => doc.data() as CustomerRecord)
      .filter((c) => !c.mergedIntoCustomerId)

    const summary = computeVerificationDashboardSummary(
      allCustomers,
      estimatesCountSnap.data().count
    )

    let filtered = allCustomers.map((c) => ({
      ...c,
      verificationStatus: c.verificationStatus || ('pending' as const),
      superAdminApprovalStatus: c.superAdminApprovalStatus || ('not_approved' as const),
    }))

    if (verificationStatus) {
      filtered = filtered.filter((c) => c.verificationStatus === verificationStatus)
    }

    if (approvalStatus) {
      filtered = filtered.filter((c) => c.superAdminApprovalStatus === approvalStatus)
    }

    if (search) {
      const searchDigits = search.replace(/\D/g, '')
      filtered = filtered.filter(
        (c) =>
          c.fullName.toLowerCase().includes(search) ||
          (c.primaryPhone || '').toLowerCase().includes(search) ||
          (c.originalMobileNumber || '').toLowerCase().includes(search) ||
          (c.primaryEmail || '').toLowerCase().includes(search) ||
          (searchDigits.length >= 3 && (c.normalizedPhone || '').includes(searchDigits))
      )
    }

    filtered.sort((a, b) => {
      if (sort === 'oldest') {
        return new Date(a.lastEnquiryAt).getTime() - new Date(b.lastEnquiryAt).getTime()
      }
      if (sort === 'enquiries') {
        return (b.totalEnquiries || 0) - (a.totalEnquiries || 0)
      }
      return new Date(b.lastEnquiryAt).getTime() - new Date(a.lastEnquiryAt).getTime()
    })

    const totalCount = filtered.length
    const totalPages = Math.max(1, Math.ceil(totalCount / limit))
    const offset = (page - 1) * limit
    const paginated = filtered.slice(offset, offset + limit)

    return NextResponse.json({
      success: true,
      data: {
        summary,
        groups: paginated,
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
