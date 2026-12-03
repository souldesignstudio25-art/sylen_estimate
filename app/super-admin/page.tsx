'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Users,
  TrendingUp,
  CheckCircle2,
  CalendarClock,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  IndianRupee,
} from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch } from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'
import type { EnrichedLeadRecord } from '@/types/super-admin'

interface AnalyticsOverviewData {
  gatewaySummary?: {
    totalPublicEnquiries: number
    totalUniqueMobileGroups: number
    pendingVerificationGroups: number
    verifiedGroups: number
    rejectedGroups: number
    approvedSuperAdminCustomers: number
    totalApprovedEnquiries: number
  }
  kpis: {
    totalLeads: number
    newLeadsLast7Days: number
    activeLeads: number
    convertedLeads: number
    totalCustomers: number
    conversionRatePercent: number
    averageResponseMinutes: number | null
    followUpsDueToday: number
    overdueFollowUps: number
    estimatedPipeline: {
      min: number
      max: number
      label: string
    }
    verifiedRevenue: {
      available: boolean
      amount: number
      verifiedDealsCount: number
      label: string
    }
  }
  funnel: Array<{
    stageId: string
    stageName: string
    color: string
    count: number
    estimatedMax: number
  }>
  categoryBreakdown: {
    interior: number
    exterior: number
  }
  recentLeads: EnrichedLeadRecord[]
}

function formatInr(value: number): string {
  return `₹${Math.round(value || 0).toLocaleString('en-IN')}`
}

export default function SuperAdminOverviewPage() {
  const [data, setData] = useState<AnalyticsOverviewData | null>(null)
  const [loading, setLoading] = useState(true)

  const loadOverview = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/analytics?range=all')
      const json = await res.json()
      if (res.ok && json.success) {
        setData(json.data)
      } else {
        toast.error(json.error || 'Failed to load overview.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  return (
    <SuperAdminLayout
      title="Executive Overview"
      subtitle="Real-time business pulse from Firestore enquiries, CRM funnel, and follow-up SLAs"
      requiredPermission="overview:read"
      headerActions={
        <button
          type="button"
          onClick={loadOverview}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      {loading || !data ? (
        <div className="p-12 text-center text-xs text-slate-400">
          Loading executive KPIs...
        </div>
      ) : (
        <div className="space-y-6">
          {data.gatewaySummary && (
            <div className="rounded-xl bg-slate-900/60 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300">
              <span>
                <strong className="text-amber-300">Approval Gateway:</strong>{' '}
                {data.gatewaySummary.approvedSuperAdminCustomers} approved customer(s) (
                {data.gatewaySummary.totalApprovedEnquiries} enquiries) visible here out of{' '}
                {data.gatewaySummary.totalUniqueMobileGroups} unique mobile groups (
                {data.gatewaySummary.totalPublicEnquiries} total public enquiries).
              </span>
              <span className="text-slate-400">
                Pending verification: {data.gatewaySummary.pendingVerificationGroups} · Verified awaiting approval:{' '}
                {Math.max(
                  0,
                  data.gatewaySummary.verifiedGroups - data.gatewaySummary.approvedSuperAdminCustomers
                )}{' '}
                · Rejected: {data.gatewaySummary.rejectedGroups}
              </span>
            </div>
          )}

          {/* Primary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Real Enquiries</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-white">{data.kpis.totalLeads}</p>
              <p className="text-[11px] text-slate-400">
                {data.kpis.newLeadsLast7Days} in last 7 days · {data.kpis.totalCustomers} unique customers
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Estimated Active Pipeline</span>
                <TrendingUp className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-lg font-bold text-white leading-tight">
                {formatInr(data.kpis.estimatedPipeline.min)} –{' '}
                {formatInr(data.kpis.estimatedPipeline.max)}
              </p>
              <p className="text-[11px] text-amber-300/80">
                Quoted ballpark value across {data.kpis.activeLeads} open leads (not actual cashflow)
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Verified Contract Revenue</span>
                <IndianRupee className="w-4 h-4 text-emerald-400" />
              </div>
              {data.kpis.verifiedRevenue.available ? (
                <>
                  <p className="text-2xl font-bold text-emerald-300">
                    {formatInr(data.kpis.verifiedRevenue.amount)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Across {data.kpis.verifiedRevenue.verifiedDealsCount} owner-verified deals
                  </p>
                </>
              ) : (
                <>
                  <p className="text-lg font-bold text-slate-300">Not available</p>
                  <p className="text-[11px] text-slate-500">
                    Verify signed contracts inside Lead CRM or connect accounting integration
                  </p>
                </>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Conversion & Follow-ups</span>
                <CalendarClock className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl font-bold text-white">{data.kpis.conversionRatePercent}%</p>
              <p className="text-[11px] text-slate-400">
                {data.kpis.convertedLeads} won ·{' '}
                <span className={data.kpis.overdueFollowUps > 0 ? 'text-rose-300 font-semibold' : ''}>
                  {data.kpis.overdueFollowUps} overdue tasks
                </span>
              </p>
            </div>
          </div>

          {data.kpis.overdueFollowUps > 0 && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2 text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  {data.kpis.overdueFollowUps} scheduled customer follow-up task(s) are overdue.
                </span>
              </div>
              <Link
                href="/super-admin/follow-ups"
                className="text-rose-300 font-semibold hover:underline no-underline shrink-0"
              >
                Review Tasks →
              </Link>
            </div>
          )}

          {/* Funnel & Recent Activity Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Pipeline Stage Distribution</h2>
                <Link
                  href="/super-admin/pipeline"
                  className="text-xs text-amber-300 hover:underline no-underline"
                >
                  Open Kanban →
                </Link>
              </div>
              <div className="space-y-3">
                {data.funnel.map((st) => {
                  const pct =
                    data.kpis.totalLeads > 0
                      ? Math.round((st.count / data.kpis.totalLeads) * 100)
                      : 0
                  return (
                    <div key={st.stageId} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-200 font-medium">{st.stageName}</span>
                        <span className="text-slate-400">
                          {st.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: st.color }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent Live Enquiries</h2>
                <Link
                  href="/super-admin/leads"
                  className="text-xs text-amber-300 hover:underline no-underline"
                >
                  View All →
                </Link>
              </div>

              {data.recentLeads.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No enquiries recorded in Firestore yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.recentLeads.map((lead) => (
                    <Link
                      key={lead.estimateId}
                      href={`/super-admin/leads/${lead.estimateId}`}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-amber-500/40 text-xs no-underline"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{lead.fullName}</p>
                        <p className="text-[11px] text-slate-400 capitalize truncate">
                          {lead.projectCategory === 'exterior' ? 'Architecture' : lead.projectCategory} · {lead.crm.pipelineStageName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-semibold text-amber-300">
                          {formatInr(lead.estimatedMaxPrice)}
                        </p>
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                          Open <ArrowUpRight className="w-2.5 h-2.5" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Interior: {data.categoryBreakdown.interior} · Architecture:{' '}
                  {data.categoryBreakdown.exterior}
                </span>
                <span>
                  Avg 1st Response:{' '}
                  {data.kpis.averageResponseMinutes != null
                    ? `${data.kpis.averageResponseMinutes} mins`
                    : 'Not tracked yet'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
