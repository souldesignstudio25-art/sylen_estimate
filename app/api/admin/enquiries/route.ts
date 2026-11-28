import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { EstimateRecord } from '@/types'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit') || '15', 10)))
    const search = searchParams.get('search')?.toLowerCase() || ''
    const status = searchParams.get('status') || ''
    const propertyType = searchParams.get('propertyType') || ''
    const finishLevel = searchParams.get('finishLevel') || ''
    const sort = searchParams.get('sort') || 'newest'
    const includeDeleted = searchParams.get('includeDeleted') === 'true'
    const isExport = searchParams.get('export') === 'csv'

    const snapshot = await db.collection('estimates').get()
    let records = snapshot.docs.map((doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }) as unknown as EstimateRecord)

    // Filter deleted
    if (!includeDeleted) {
      records = records.filter((r: EstimateRecord) => !r.isDeleted)
    }

    // Filter by search (name, phone, e164)
    if (search) {
      records = records.filter(
        (r: EstimateRecord) =>
          r.fullName?.toLowerCase().includes(search) ||
          r.mobileNumber?.includes(search) ||
          r.e164PhoneNumber?.includes(search) ||
          r.country?.toLowerCase().includes(search)
      )
    }

    // Filter by lead status
    if (status) {
      records = records.filter((r: EstimateRecord) => r.leadStatus === status)
    }

    // Filter by property type
    if (propertyType) {
      records = records.filter((r: EstimateRecord) => r.propertyType === propertyType)
    }

    // Filter by finish level
    if (finishLevel) {
      records = records.filter((r: EstimateRecord) => r.finishLevel === finishLevel)
    }

    // Sorting
    records.sort((a: EstimateRecord, b: EstimateRecord) => {
      if (sort === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      }
      if (sort === 'budget_high') {
        return (b.estimatedMaxPrice || 0) - (a.estimatedMaxPrice || 0)
      }
      if (sort === 'budget_low') {
        return (a.estimatedMinPrice || 0) - (b.estimatedMinPrice || 0)
      }
      // default newest
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    // CSV Export option
    if (isExport) {
      const csvHeader = [
        'Estimate ID',
        'Customer Name',
        'Country',
        'Mobile Number',
        'E.164 Phone',
        'Property Type',
        'Project Scope',
        'Finish Level',
        'Min Estimate (INR)',
        'Max Estimate (INR)',
        'Lead Status',
        'Contact Status',
        'Assigned To',
        'Admin Notes',
        'Submission Date',
      ].join(',')

      const csvRows = records.map((r: EstimateRecord) =>
        [
          `"${r.estimateId || ''}"`,
          `"${(r.fullName || '').replace(/"/g, '""')}"`,
          `"${r.country || ''}"`,
          `"${r.mobileNumber || ''}"`,
          `"${r.e164PhoneNumber || ''}"`,
          `"${r.propertyType || ''}"`,
          `"${r.projectType || ''}"`,
          `"${r.finishLevel || ''}"`,
          r.estimatedMinPrice || 0,
          r.estimatedMaxPrice || 0,
          `"${r.leadStatus || ''}"`,
          `"${r.contactStatus || ''}"`,
          `"${(r.assignedTo || '').replace(/"/g, '""')}"`,
          `"${(r.adminNotes || '').replace(/"/g, '""')}"`,
          `"${r.createdAt || ''}"`,
        ].join(',')
      )

      const csvContent = [csvHeader, ...csvRows].join('\n')
      return new NextResponse(csvContent, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="sylen-designs-enquiries-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      })
    }

    const total = records.length
    const totalPages = Math.ceil(total / limit)
    const startIndex = (page - 1) * limit
    const paginatedRecords = records.slice(startIndex, startIndex + limit)

    return NextResponse.json({
      success: true,
      data: {
        enquiries: paginatedRecords,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      },
    })
  } catch (error) {
    console.error('Error listing enquiries:', error)
    return NextResponse.json({ success: false, error: 'Failed to list customer enquiries.' }, { status: 500 })
  }
}
