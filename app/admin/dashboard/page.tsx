'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Users,
  CheckCircle,
  Clock,
  TrendingUp,
  ArrowRight,
  ExternalLink,
  Layers,
  Sparkles,
  AlertCircle,
  Tags,
  CheckCircle2,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { EstimateRecord, FinishLevel, LeadStatus, PropertyType } from '@/types'
import type { PricingCompletenessStats } from '@/lib/pricing/engine'

interface DashboardData {
  totalEnquiries: number
  statusCounts: Record<LeadStatus, number>
  totalEstimatedValue: {
    min: number
    max: number
    currency: string
    label: string
  }
  propertyDistribution: Record<PropertyType, number>
  finishDistribution: Record<FinishLevel, number>
  pricingCompleteness?: PricingCompletenessStats
  recentEnquiries: EstimateRecord[]
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Cr`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function fetchMetrics() {
      try {
        const token = await getAdminIdToken()
        if (!token) return

        const res = await fetch('/api/admin/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const payload = await res.json()
        if (payload.success && payload.data) {
          setData(payload.data)
        } else {
          const msg = payload.error || 'Failed to load dashboard metrics.'
          setError(msg)
          toast.error('Dashboard Error', { description: msg })
        }
      } catch (err) {
        console.error('Failed to load metrics:', err)
        const msg = 'An error occurred while fetching metrics.'
        setError(msg)
        toast.error('Connection Error', { description: msg })
      } finally {
        setLoading(false)
      }
    }
    fetchMetrics()
  }, [])

  return (
    <AdminLayout
      title="Studio Overview"
      subtitle="Executive summary of customer enquiries, pipeline, pricing health and finish preferences"
    >
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-[#575a4f] space-y-3">
          <div className="w-6 h-6 border-2 border-[#242821] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs tracking-wider uppercase font-semibold">Loading studio metrics...</span>
        </div>
      ) : error ? (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      ) : data ? (
        <div className="space-y-8">
          {/* Top Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Total Enquiries */}
            <div className="bg-white border border-[#dcd7cb] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-[#575a4f] mb-2">
                <span className="text-xs uppercase tracking-wider font-bold">Total Enquiries</span>
                <Users className="w-4 h-4 text-[#736046]" />
              </div>
              <p className="text-3xl font-serif font-bold text-[#1f231d]">{data.totalEnquiries}</p>
              <p className="text-xs text-[#575a4f] mt-1">From web estimator</p>
            </div>

            {/* 2. New Leads */}
            <div className="bg-white border border-[#dcd7cb] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-[#575a4f] mb-2">
                <span className="text-xs uppercase tracking-wider font-bold">New Leads</span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
              </div>
              <p className="text-3xl font-serif font-bold text-emerald-900">{data.statusCounts.New || 0}</p>
              <p className="text-xs text-[#575a4f] mt-1">Awaiting studio follow-up</p>
            </div>

            {/* 3. In Progress (Active Pipeline) */}
            <div className="bg-white border border-[#dcd7cb] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-[#575a4f] mb-2">
                <span className="text-xs uppercase tracking-wider font-bold">Active Pipeline</span>
                <Clock className="w-4 h-4 text-[#736046]" />
              </div>
              <p className="text-3xl font-serif font-bold text-[#1f231d]">
                {(data.statusCounts.Contacted || 0) +
                  (data.statusCounts['Follow-up Required'] || 0) +
                  (data.statusCounts['Consultation Scheduled'] || 0) +
                  (data.statusCounts['Proposal Sent'] || 0)}
              </p>
              <p className="text-xs text-[#575a4f] mt-1">In consultation or proposal</p>
            </div>

            {/* 4. Converted */}
            <div className="bg-white border border-[#dcd7cb] p-5 rounded-lg shadow-sm">
              <div className="flex items-center justify-between text-[#575a4f] mb-2">
                <span className="text-xs uppercase tracking-wider font-bold">Converted</span>
                <CheckCircle className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-3xl font-serif font-bold text-emerald-900">{data.statusCounts.Converted || 0}</p>
              <p className="text-xs text-[#575a4f] mt-1">Committed projects</p>
            </div>
          </div>

          {/* Pricing Engine Completeness Indicator */}
          {data.pricingCompleteness && (
            <div className="bg-white border border-[#dcd7cb] rounded-lg p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Tags className="w-4 h-4 text-[#736046]" />
                  <span className="text-xs uppercase tracking-wider font-bold text-[#1f231d]">
                    Pricing Engine Coverage (36 Benchmark Rules)
                  </span>
                  {data.pricingCompleteness.isComplete ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      100% Active
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                      {data.pricingCompleteness.active} / 36 Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#42463b]">
                  Configured in database: <strong>{data.pricingCompleteness.configured}/36</strong> · Active:{' '}
                  <strong className="text-emerald-800">{data.pricingCompleteness.active}</strong> · Inactive Drafts:{' '}
                  <strong className="text-amber-800">{data.pricingCompleteness.inactive}</strong> · Missing:{' '}
                  <strong className="text-rose-800">{data.pricingCompleteness.missing}</strong>
                </p>
              </div>

              <Link
                href="/admin/pricing"
                className="btn-admin-primary inline-flex items-center gap-2 px-3.5 py-2 rounded text-xs font-semibold whitespace-nowrap self-start md:self-auto shadow-sm"
              >
                <span>Manage Pricing Matrix</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Value Banner */}
          <div className="bg-gradient-to-r from-[#1f231d] to-[#343a30] text-white p-6 rounded-lg shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-widest text-[#dedad0] font-bold">
                Estimated Project Pipeline Value (Ballpark)
              </span>
              <p className="text-2xl sm:text-3xl font-serif font-bold tracking-tight mt-1 text-white">
                ₹{formatPriceINR(data.totalEstimatedValue.min)} to ₹{formatPriceINR(data.totalEstimatedValue.max)}
              </p>
              <p className="text-xs text-[#dcd7cb] mt-1">
                * Note: Indicative estimates calculated from active questionnaire entries, not confirmed contract revenue.
              </p>
            </div>
            <Link
              href="/admin/enquiries"
              className="btn-admin-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded text-xs font-bold uppercase tracking-wider whitespace-nowrap self-start md:self-auto shadow"
            >
              <span>Manage Enquiries</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Distributions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Property Distribution */}
            <div className="bg-white border border-[#dcd7cb] p-6 rounded-lg shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs uppercase tracking-wider font-bold text-[#1f231d]">
                  Property Type Distribution
                </h3>
                <Layers className="w-4 h-4 text-[#736046]" />
              </div>
              <div className="space-y-3">
                {(['1 BHK', '2 BHK', '3 BHK', '4 BHK+'] as PropertyType[]).map((prop) => {
                  const count = data.propertyDistribution[prop] || 0
                  const pct = data.totalEnquiries ? Math.round((count / data.totalEnquiries) * 100) : 0
                  return (
                    <div key={prop}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-[#1f231d]">{prop}</span>
                        <span className="text-[#575a4f] font-medium">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-[#f2eee3] h-2.5 rounded-full overflow-hidden">
                        <div className="bg-[#242821] h-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Finish Level Distribution */}
            <div className="bg-white border border-[#dcd7cb] p-6 rounded-lg shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs uppercase tracking-wider font-bold text-[#1f231d]">
                  Finish Level Distribution
                </h3>
                <Sparkles className="w-4 h-4 text-[#736046]" />
              </div>
              <div className="space-y-3">
                {(
                  [
                    { key: 'essential', label: 'Essential (Everyday Quality)' },
                    { key: 'premium', label: 'Premium (Refined Finishes)' },
                    { key: 'luxury', label: 'Luxury (Full Customisation)' },
                  ] as const
                ).map(({ key, label }) => {
                  const count = data.finishDistribution[key] || 0
                  const pct = data.totalEnquiries ? Math.round((count / data.totalEnquiries) * 100) : 0
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-bold text-[#1f231d]">{label}</span>
                        <span className="text-[#575a4f] font-medium">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-[#f2eee3] h-2.5 rounded-full overflow-hidden">
                        <div className="bg-[#736046] h-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Recent Enquiries Table Preview */}
          <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-sm overflow-hidden">
            <div className="p-5 border-b border-[#dedad0] flex items-center justify-between">
              <div>
                <h3 className="text-xs uppercase tracking-wider font-bold text-[#1f231d]">Latest Customer Submissions</h3>
                <p className="text-xs text-[#575a4f]">Most recent estimator submissions</p>
              </div>
              <Link
                href="/admin/enquiries"
                className="text-xs text-[#6e5c43] hover:text-[#1f231d] font-bold inline-flex items-center gap-1"
              >
                <span>View all ({data.totalEnquiries})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.recentEnquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#575a4f]">
                No customer enquiries recorded yet. Submissions from the public estimator will appear here immediately.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#faf9f6] text-[#3d4137] uppercase tracking-wider border-b border-[#dcd7cb] font-bold text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Phone</th>
                      <th className="py-3 px-4">Property</th>
                      <th className="py-3 px-4">Finish</th>
                      <th className="py-3 px-4">Ballpark Estimate</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2eee3]">
                    {data.recentEnquiries.map((enquiry) => (
                      <tr key={enquiry.estimateId} className="hover:bg-[#faf9f6] transition">
                        <td className="py-3 px-4 font-bold text-[#1f231d]">{enquiry.fullName}</td>
                        <td className="py-3 px-4 text-[#42463b] font-medium">{enquiry.e164PhoneNumber || enquiry.mobileNumber}</td>
                        <td className="py-3 px-4 text-[#42463b] font-medium">{enquiry.propertyType}</td>
                        <td className="py-3 px-4 capitalize text-[#42463b] font-medium">{enquiry.finishLevel}</td>
                        <td className="py-3 px-4 font-mono font-bold text-[#1f231d]">
                          {enquiry.pricingConfigured
                            ? `₹${formatPriceINR(enquiry.estimatedMinPrice)} - ${formatPriceINR(enquiry.estimatedMaxPrice)}`
                            : 'Pending Curation'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              enquiry.leadStatus === 'New'
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : enquiry.leadStatus === 'Converted'
                                ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            {enquiry.leadStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#575a4f] text-[11px]">
                          {new Date(enquiry.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </AdminLayout>
  )
}
