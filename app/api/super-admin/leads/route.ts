import { NextResponse } from 'next/server'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { loadEnrichedLeads } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'leads:read_assigned')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status || 401 }
    )
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const url = new URL(request.url)
    const search = (url.searchParams.get('search') || '').trim().toLowerCase()
    const category = url.searchParams.get('category') || ''
    const stageId = url.searchParams.get('stageId') || ''
    const priority = url.searchParams.get('priority') || ''
    const assignedToUid = url.searchParams.get('assignedToUid') || ''
    const crmStatusParam = (url.searchParams.get('crmStatus') || 'active') as
      | 'active'
      | 'removed'
      | 'all'
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
    const limit = Math.min(Number(url.searchParams.get('limit')) || 50, 500)

    const { leads, stages, activeCount, removedCount } = await loadEnrichedLeads(db, {
      crmStatus: crmStatusParam,
    })

    const canReadAll = hasSuperAdminPermission(auth.user.role, 'leads:read_all')
    let filtered = canReadAll
      ? leads
      : leads.filter((l) => l.crm.assignedToUid === auth.user!.uid)

    if (category) {
      filtered = filtered.filter((l) => l.projectCategory === category)
    }
    if (stageId) {
      filtered = filtered.filter((l) => l.crm.pipelineStageId === stageId)
    }
    if (priority) {
      filtered = filtered.filter((l) => l.crm.priority === priority)
    }
    if (assignedToUid) {
      filtered =
        assignedToUid === 'unassigned'
          ? filtered.filter((l) => !l.crm.assignedToUid)
          : filtered.filter((l) => l.crm.assignedToUid === assignedToUid)
    }
    if (search) {
      filtered = filtered.filter(
        (l) =>
          l.fullName.toLowerCase().includes(search) ||
          l.estimateId.toLowerCase().includes(search) ||
          (l.e164PhoneNumber || '').toLowerCase().includes(search) ||
          (l.email || '').toLowerCase().includes(search) ||
          (l.country || '').toLowerCase().includes(search)
      )
    }

    const totalCount = filtered.length
    const totalPages = Math.max(1, Math.ceil(totalCount / limit))
    const offset = (page - 1) * limit

    return NextResponse.json({
      success: true,
      data: filtered.slice(offset, offset + limit),
      totalCount,
      counts: {
        active: activeCount,
        removed: removedCount,
      },
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
      },
      stages,
    })
  } catch (error) {
    console.error('Error loading Super Admin leads:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load leads from Firestore.' },
      { status: 500 }
    )
  }
}
