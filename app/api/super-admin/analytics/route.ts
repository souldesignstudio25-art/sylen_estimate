import { NextResponse } from 'next/server'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { isCustomerApprovedForSuperAdmin, loadEnrichedLeads } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { CustomerRecord, FollowUpTaskRecord } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'overview:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const url = new URL(request.url)
    const range = url.searchParams.get('range') || '30d' // 7d | 30d | 90d | all
    const format = url.searchParams.get('format') || 'json'

    const [{ leads: allApprovedLeads, stages, customersMap, removedCount }, tasksSnap, allCustomersSnap, allEstimatesCountSnap] =
      await Promise.all([
        loadEnrichedLeads(db, { crmStatus: 'all' }),
        db.collection('followUpTasks').get(),
        db.collection('customers').get(),
        db.collection('estimates').where('isDeleted', '==', false).count().get(),
      ])

    const canReadAll = hasSuperAdminPermission(auth.user.role, 'leads:read_all')
    const allScopedApproved = canReadAll
      ? allApprovedLeads
      : allApprovedLeads.filter((l) => l.crm.assignedToUid === auth.user!.uid)
    // Active CRM leads only (excludes removed leads from active pipeline counts & funnels)
    const scopedLeads = allScopedApproved.filter((l) => l.crm.crmStatus !== 'removed')

    const nowMs = Date.now()
    const daysMap: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90 }
    const cutoffMs = daysMap[range] ? nowMs - daysMap[range] * 86_400_000 : 0

    const leads = cutoffMs
      ? scopedLeads.filter((l) => new Date(l.createdAt).getTime() >= cutoffMs)
      : scopedLeads
    const historicalAllInWindow = cutoffMs
      ? allScopedApproved.filter((l) => new Date(l.createdAt).getTime() >= cutoffMs)
      : allScopedApproved

    const allCustomerGroups = allCustomersSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as CustomerRecord)
      .filter((c) => !c.mergedIntoCustomerId)
    const gatewaySummary = {
      totalPublicEnquiries: allEstimatesCountSnap.data().count,
      totalUniqueMobileGroups: allCustomerGroups.length,
      pendingVerificationGroups: allCustomerGroups.filter(
        (c) => (c.verificationStatus || 'pending') === 'pending'
      ).length,
      verifiedGroups: allCustomerGroups.filter((c) => c.verificationStatus === 'verified').length,
      rejectedGroups: allCustomerGroups.filter((c) => c.verificationStatus === 'rejected').length,
      approvedSuperAdminCustomers: allCustomerGroups.filter((c) => isCustomerApprovedForSuperAdmin(c))
        .length,
      totalApprovedEnquiries: scopedLeads.length,
      removedCrmLeads: removedCount,
    }

    const activeLeadIdSet = new Set(scopedLeads.map((l) => l.estimateId))

    const tasks = tasksSnap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as FollowUpTaskRecord)
      .filter(
        (t) =>
          !t.suppressedByCrmRemoval &&
          activeLeadIdSet.has(t.estimateId) &&
          (canReadAll || t.assignedToUid === auth.user!.uid)
      )

    if (format === 'csv') {
      if (!hasSuperAdminPermission(auth.user.role, 'analytics:read')) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Role cannot export analytics CSV.' },
          { status: 403 }
        )
      }
      const header = [
        'Estimate ID',
        'Customer Name',
        'Phone',
        'Email',
        'Category',
        'Exterior Service',
        'Pipeline Stage',
        'Priority',
        'Estimated Min (INR)',
        'Estimated Max (INR)',
        'Verified Contract Revenue (INR)',
        'Assigned To',
        'Created At',
      ]
      const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
      const rows = leads.map((l) =>
        [
          l.estimateId,
          l.fullName,
          l.e164PhoneNumber,
          l.email || '',
          l.projectCategory,
          l.exteriorService || '',
          l.crm.pipelineStageName,
          l.crm.priority,
          l.estimatedMinPrice,
          l.estimatedMaxPrice,
          l.crm.revenueVerified && l.crm.verifiedContractAmount != null
            ? l.crm.verifiedContractAmount
            : '',
          l.crm.assignedToName || 'Unassigned',
          l.createdAt,
        ]
          .map(escape)
          .join(',')
      )
      const csv = [header.join(','), ...rows].join('\n')
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="sylen-analytics-${range}.csv"`,
        },
      })
    }

    const activeLeads = leads.filter(
      (l) => l.crm.pipelineStageId !== 'converted' && l.crm.pipelineStageId !== 'lost'
    )
    // Historical won deals & Verified Revenue remain accurate even if a won lead was later archived/removed from active CRM
    const convertedLeads = historicalAllInWindow.filter((l) => l.crm.pipelineStageId === 'converted')
    const lostLeads = leads.filter((l) => l.crm.pipelineStageId === 'lost')

    const totalEstimatedPipelineMin = activeLeads.reduce(
      (sum, l) => sum + (l.estimatedMinPrice || 0),
      0
    )
    const totalEstimatedPipelineMax = activeLeads.reduce(
      (sum, l) => sum + (l.estimatedMaxPrice || 0),
      0
    )

    const allQuotedMin = leads.reduce((sum, l) => sum + (l.estimatedMinPrice || 0), 0)
    const allQuotedMax = leads.reduce((sum, l) => sum + (l.estimatedMaxPrice || 0), 0)

    const verifiedDeals = historicalAllInWindow.filter(
      (l) => l.crm.revenueVerified === true && typeof l.crm.verifiedContractAmount === 'number'
    )
    const verifiedRevenueAmount = verifiedDeals.reduce(
      (sum, l) => sum + (l.crm.verifiedContractAmount || 0),
      0
    )

    const conversionRatePercent =
      leads.length > 0 ? Number(((convertedLeads.length / leads.length) * 100).toFixed(1)) : 0

    const responseTimes = leads
      .map((l) => l.crm.firstResponseMinutes)
      .filter((v): v is number => typeof v === 'number' && v >= 0)
    const averageResponseMinutes =
      responseTimes.length > 0
        ? Math.round(responseTimes.reduce((s, n) => s + n, 0) / responseTimes.length)
        : null

    const todayEnd = new Date()
    todayEnd.setHours(23, 59, 59, 999)
    const followUpsDueToday = tasks.filter(
      (t) => t.status === 'Pending' && new Date(t.dueAt).getTime() <= todayEnd.getTime()
    ).length
    const overdueFollowUps = tasks.filter(
      (t) => t.status === 'Pending' && new Date(t.dueAt).getTime() < nowMs
    ).length

    const funnel = stages.map((st) => {
      const stageLeads = leads.filter((l) => l.crm.pipelineStageId === st.id)
      return {
        stageId: st.id,
        stageName: st.name,
        color: st.color,
        count: stageLeads.length,
        estimatedMin: stageLeads.reduce((s, l) => s + (l.estimatedMinPrice || 0), 0),
        estimatedMax: stageLeads.reduce((s, l) => s + (l.estimatedMaxPrice || 0), 0),
      }
    })

    const interiorCount = leads.filter((l) => l.projectCategory === 'interior').length
    const exteriorCount = leads.filter((l) => l.projectCategory === 'exterior').length
    const exteriorServiceBreakdown = {
      customization: leads.filter((l) => l.exteriorService === 'customization-rooms').length,
      construction: leads.filter((l) => l.exteriorService === 'construction-cost').length,
      design: leads.filter((l) => l.exteriorService === 'design-cost').length,
    }

    const dailyMap = new Map<string, { date: string; count: number; estimatedMax: number }>()
    leads.forEach((l) => {
      const dateKey = (l.createdAt || '').slice(0, 10)
      if (!dateKey) return
      const curr = dailyMap.get(dateKey) || { date: dateKey, count: 0, estimatedMax: 0 }
      curr.count += 1
      curr.estimatedMax += l.estimatedMaxPrice || 0
      dailyMap.set(dateKey, curr)
    })
    const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date))

    const countryMap = new Map<string, number>()
    leads.forEach((l) => {
      const c = l.country || 'Unknown'
      countryMap.set(c, (countryMap.get(c) || 0) + 1)
    })
    const geography = Array.from(countryMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count)

    const assigneeMap = new Map<string, { name: string; count: number; converted: number }>()
    leads.forEach((l) => {
      const key = l.crm.assignedToUid || 'unassigned'
      const name = l.crm.assignedToName || 'Unassigned'
      const curr = assigneeMap.get(key) || { name, count: 0, converted: 0 }
      curr.count += 1
      if (l.crm.pipelineStageId === 'converted') curr.converted += 1
      assigneeMap.set(key, curr)
    })

    return NextResponse.json({
      success: true,
      data: {
        range,
        gatewaySummary,
        kpis: {
          totalLeads: leads.length,
          newLeadsLast7Days: scopedLeads.filter(
            (l) => new Date(l.createdAt).getTime() >= nowMs - 7 * 86_400_000
          ).length,
          activeLeads: activeLeads.length,
          convertedLeads: convertedLeads.length,
          lostLeads: lostLeads.length,
          totalCustomers: customersMap.size,
          conversionRatePercent,
          averageResponseMinutes,
          followUpsDueToday,
          overdueFollowUps,
          estimatedPipeline: {
            min: totalEstimatedPipelineMin,
            max: totalEstimatedPipelineMax,
            allQuotedMin,
            allQuotedMax,
            avgMin: leads.length ? Math.round(allQuotedMin / leads.length) : 0,
            avgMax: leads.length ? Math.round(allQuotedMax / leads.length) : 0,
            label: 'Estimated Quotation Pipeline Value (Not Actual Revenue)',
          },
          verifiedRevenue: {
            available: verifiedDeals.length > 0,
            amount: verifiedRevenueAmount,
            verifiedDealsCount: verifiedDeals.length,
            label:
              verifiedDeals.length > 0
                ? 'Verified Contract Revenue (Owner-Confirmed)'
                : 'Not available — no verified payment/contract receipts recorded',
          },
        },
        funnel,
        categoryBreakdown: {
          interior: interiorCount,
          exterior: exteriorCount,
          exteriorServices: exteriorServiceBreakdown,
        },
        dailyTrend,
        geography,
        teamWorkload: Array.from(assigneeMap.values()).sort((a, b) => b.count - a.count),
        recentLeads: scopedLeads.slice(0, 6),
      },
    })
  } catch (error) {
    console.error('Error computing Super Admin analytics:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to compute analytics metrics.' },
      { status: 500 }
    )
  }
}
