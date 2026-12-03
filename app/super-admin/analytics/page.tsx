'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch } from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'

interface AnalyticsReport {
  range: string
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
    activeLeads: number
    convertedLeads: number
    lostLeads: number
    conversionRatePercent: number
    averageResponseMinutes: number | null
    estimatedPipeline: {
      min: number
      max: number
      allQuotedMin: number
      allQuotedMax: number
      avgMin: number
      avgMax: number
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
    estimatedMin: number
    estimatedMax: number
  }>
  categoryBreakdown: {
    interior: number
    exterior: number
    exteriorServices: { customization: number; construction: number; design: number }
  }
  dailyTrend: Array<{ date: string; count: number; estimatedMax: number }>
  geography: Array<{ country: string; count: number }>
  teamWorkload: Array<{ name: string; count: number; converted: number }>
}

const RANGES = [
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '90d', label: 'Last 90 Days' },
  { id: 'all', label: 'All Time' },
]

export default function SuperAdminAnalyticsPage() {
  const [range, setRange] = useState('30d')
  const [data, setData] = useState<AnalyticsReport | null>(null)
  const [loading, setLoading] = useState(true)

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch(`/api/super-admin/analytics?range=${range}`)
      const json = await res.json()
      if (res.ok && json.success) {
        setData(json.data)
      } else {
        toast.error(json.error || 'Failed to load analytics.')
      }
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  async function handleExportCsv() {
    const res = await superAdminFetch(`/api/super-admin/analytics?range=${range}&format=csv`)
    if (!res.ok) {
      toast.error('CSV export failed.')
      return
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sylen-analytics-${range}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const maxDailyCount = Math.max(1, ...(data?.dailyTrend.map((d) => d.count) || [1]))

  return (
    <SuperAdminLayout
      title="Business Analytics"
      subtitle="Live Firestore KPIs with explicit separation of estimated quotes and verified revenue"
      requiredPermission="analytics:read"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={loadReport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                range === r.id
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {loading || !data ? (
          <div className="p-12 text-center text-xs text-slate-400">
            Computing analytics from real Firestore collections...
          </div>
        ) : (
          <div className="space-y-6">
            {data.gatewaySummary && (
              <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-[11px]">
                <div>
                  <p className="text-slate-500">Public Enquiries</p>
                  <p className="text-base font-bold text-white">
                    {data.gatewaySummary.totalPublicEnquiries}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Unique Mobile Groups</p>
                  <p className="text-base font-bold text-white">
                    {data.gatewaySummary.totalUniqueMobileGroups}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Pending Review</p>
                  <p className="text-base font-bold text-amber-300">
                    {data.gatewaySummary.pendingVerificationGroups}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Verified Groups</p>
                  <p className="text-base font-bold text-emerald-300">
                    {data.gatewaySummary.verifiedGroups}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Rejected Groups</p>
                  <p className="text-base font-bold text-rose-300">
                    {data.gatewaySummary.rejectedGroups}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Approved Customers</p>
                  <p className="text-base font-bold text-indigo-300">
                    {data.gatewaySummary.approvedSuperAdminCustomers}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Approved Enquiries</p>
                  <p className="text-base font-bold text-amber-300">
                    {data.gatewaySummary.totalApprovedEnquiries}
                  </p>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
                <p className="text-slate-400">Enquiries in Window</p>
                <p className="text-2xl font-bold text-white mt-1">{data.kpis.totalLeads}</p>
                <p className="text-slate-500 mt-1">
                  Win Rate: {data.kpis.conversionRatePercent}% ({data.kpis.convertedLeads} won)
                </p>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
                <p className="text-slate-400">Avg Estimated Quote</p>
                <p className="text-lg font-bold text-white mt-1">
                  ₹{data.kpis.estimatedPipeline.avgMin.toLocaleString('en-IN')} – ₹
                  {data.kpis.estimatedPipeline.avgMax.toLocaleString('en-IN')}
                </p>
                <p className="text-slate-500 mt-1">Estimated quote average</p>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
                <p className="text-slate-400">Total Quoted Range</p>
                <p className="text-lg font-bold text-amber-300 mt-1">
                  ₹{Math.round(data.kpis.estimatedPipeline.allQuotedMin).toLocaleString('en-IN')} – ₹
                  {Math.round(data.kpis.estimatedPipeline.allQuotedMax).toLocaleString('en-IN')}
                </p>
                <p className="text-slate-500 mt-1">Estimated value (not revenue)</p>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
                <p className="text-slate-400">Verified Revenue</p>
                <p className="text-lg font-bold text-emerald-300 mt-1">
                  {data.kpis.verifiedRevenue.available
                    ? `₹${data.kpis.verifiedRevenue.amount.toLocaleString('en-IN')}`
                    : 'Not available'}
                </p>
                <p className="text-slate-500 mt-1">{data.kpis.verifiedRevenue.label}</p>
              </div>
            </div>

            {/* Daily Trend */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <h2 className="text-sm font-semibold text-white">Enquiry Volume Trend</h2>
              {data.dailyTrend.length === 0 ? (
                <p className="text-xs text-slate-500">No enquiries in this period.</p>
              ) : (
                <div className="flex items-end gap-2 h-40 pt-4 overflow-x-auto">
                  {data.dailyTrend.map((d) => (
                    <div key={d.date} className="flex flex-col items-center gap-1.5 min-w-[40px]">
                      <span className="text-[10px] font-semibold text-slate-200">{d.count}</span>
                      <div
                        className="w-6 rounded-t bg-amber-500/80 hover:bg-amber-400 transition-all"
                        style={{ height: `${Math.max(10, Math.round((d.count / maxDailyCount) * 100))}px` }}
                        title={`${d.date}: ${d.count} leads`}
                      />
                      <span className="text-[10px] text-slate-500 rotate-0">
                        {d.date.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
              {/* Category Breakdown */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Category & Service Mix</h3>
                <div className="space-y-2 text-slate-300">
                  <div className="flex justify-between">
                    <span>Interior Projects</span>
                    <strong>{data.categoryBreakdown.interior}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Architecture Total</span>
                    <strong>{data.categoryBreakdown.exterior}</strong>
                  </div>
                  <div className="pl-3 space-y-1 text-[11px] text-slate-400 border-l border-slate-800">
                    <div className="flex justify-between">
                      <span>Customization Cost</span>
                      <span>{data.categoryBreakdown.exteriorServices.customization}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Construction Cost</span>
                      <span>{data.categoryBreakdown.exteriorServices.construction}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Design Cost</span>
                      <span>{data.categoryBreakdown.exteriorServices.design}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Geography */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Country Breakdown</h3>
                {data.geography.length === 0 ? (
                  <p className="text-slate-500">No country data in period.</p>
                ) : (
                  <div className="space-y-2">
                    {data.geography.map((g) => (
                      <div key={g.country} className="flex justify-between text-slate-300">
                        <span>{g.country}</span>
                        <strong>{g.count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Team Workload */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Team Workload</h3>
                {data.teamWorkload.length === 0 ? (
                  <p className="text-slate-500">No assigned leads in period.</p>
                ) : (
                  <div className="space-y-2">
                    {data.teamWorkload.map((w) => (
                      <div key={w.name} className="flex justify-between text-slate-300">
                        <span>{w.name}</span>
                        <span>
                          <strong>{w.count}</strong> ({w.converted} won)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  )
}
