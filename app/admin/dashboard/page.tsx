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
      title="Executive Overview"
      subtitle="Real-time intelligence on customer pipeline, enquiry volume, and pricing health"
    >
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center text-slate-500 space-y-3">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs tracking-wider uppercase font-semibold text-slate-500">Loading operations metrics...</span>
        </div>
      ) : error ? (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span className="font-medium">{error}</span>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* Top Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Total Enquiries */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-xl shadow-xs hover:border-slate-300 transition">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-500">Total Enquiries</span>
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold text-slate-900 tracking-tight font-sans">{data.totalEnquiries}</p>
              <p className="text-xs text-slate-500 mt-1">Multi-enquiry records recorded</p>
            </div>

            {/* 2. New Leads */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-xl shadow-xs hover:border-slate-300 transition">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-500">New Leads</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Active
                </span>
              </div>
              <p className="text-3xl font-bold text-emerald-700 tracking-tight font-sans">{data.statusCounts.New || 0}</p>
              <p className="text-xs text-slate-500 mt-1">Awaiting studio follow-up</p>
            </div>

            {/* 3. In Progress (Active Pipeline) */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-xl shadow-xs hover:border-slate-300 transition">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-500">Active Pipeline</span>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold text-slate-900 tracking-tight font-sans">
                {(data.statusCounts.Contacted || 0) +
                  (data.statusCounts['Follow-up Required'] || 0) +
                  (data.statusCounts['Consultation Scheduled'] || 0) +
                  (data.statusCounts['Proposal Sent'] || 0)}
              </p>
              <p className="text-xs text-slate-500 mt-1">In consultation &amp; proposal</p>
            </div>

            {/* 4. Converted */}
            <div className="bg-white border border-slate-200/80 p-5 rounded-xl shadow-xs hover:border-slate-300 transition">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold text-slate-500">Converted</span>
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
                  <CheckCircle className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold text-indigo-700 tracking-tight font-sans">{data.statusCounts.Converted || 0}</p>
              <p className="text-xs text-slate-500 mt-1">Committed projects</p>
            </div>
          </div>

          {/* Pricing Engine Completeness Indicator */}
          {data.pricingCompleteness && (
            <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Tags className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Pricing Coverage Matrix (36 Benchmarks)
                  </span>
                  {data.pricingCompleteness.isComplete ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      100% Active
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                      {data.pricingCompleteness.active} / 36 Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600">
                  Configured: <strong>{data.pricingCompleteness.configured}/36</strong> · Active:{' '}
                  <strong className="text-emerald-700">{data.pricingCompleteness.active}</strong> · Inactive Drafts:{' '}
                  <strong className="text-amber-700">{data.pricingCompleteness.inactive}</strong> · Missing:{' '}
                  <strong className="text-rose-700">{data.pricingCompleteness.missing}</strong>
                </p>
              </div>

              <Link
                href="/admin/interior/pricing"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition shadow-xs self-start md:self-auto"
              >
                <span>Manage Interior Pricing</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Pipeline Value Banner */}
          <div className="bg-slate-900 text-white p-6 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4 border border-slate-800">
            <div>
              <span className="text-[11px] uppercase tracking-wider font-semibold text-indigo-300">
                Estimated Project Pipeline Value (Ballpark)
              </span>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight mt-1 text-white font-sans">
                ₹{formatPriceINR(data.totalEstimatedValue.min)} to ₹{formatPriceINR(data.totalEstimatedValue.max)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Aggregated indicative ballpark estimates from active submissions across all categories.
              </p>
            </div>
            <Link
              href="/admin/enquiries"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition shadow-xs whitespace-nowrap self-start md:self-auto"
            >
              <span>Manage Enquiries</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Distributions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Property Distribution */}
            <div className="bg-white border border-slate-200/80 p-6 rounded-xl shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Property Type Distribution
                </h3>
                <Layers className="w-4 h-4 text-slate-400" />
              </div>
              <div className="space-y-3">
                {(['1 BHK', '2 BHK', '3 BHK', '4 BHK+'] as PropertyType[]).map((prop) => {
                  const count = data.propertyDistribution[prop] || 0
                  const pct = data.totalEnquiries ? Math.round((count / data.totalEnquiries) * 100) : 0
                  return (
                    <div key={prop}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="font-semibold text-slate-800">{prop}</span>
                        <span className="text-slate-500 font-medium">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div className="bg-indigo-600 h-full transition-all rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Finish Level Distribution */}
            <div className="bg-white border border-slate-200/80 p-6 rounded-xl shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Finish Level Distribution
                </h3>
                <Sparkles className="w-4 h-4 text-slate-400" />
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
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="font-semibold text-slate-800">{label}</span>
                        <span className="text-slate-500 font-medium">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div className="bg-slate-900 h-full transition-all rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Recent Enquiries Table Preview */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200/80 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Latest Customer Submissions</h3>
                <p className="text-xs text-slate-500">Most recent customer submissions recorded in SYLEN ENQUIRIES</p>
              </div>
              <Link
                href="/admin/enquiries"
                className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-1 transition"
              >
                <span>View all ({data.totalEnquiries})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {data.recentEnquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No customer enquiries recorded yet. Submissions from the public estimator will appear here immediately.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200 font-semibold text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Phone</th>
                      <th className="py-3 px-4">Category / Property</th>
                      <th className="py-3 px-4">Finish</th>
                      <th className="py-3 px-4">Ballpark Estimate</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentEnquiries.map((enquiry) => (
                      <tr key={enquiry.estimateId} className="hover:bg-slate-50/60 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900">{enquiry.fullName}</td>
                        <td className="py-3 px-4 text-slate-600 font-medium">{enquiry.e164PhoneNumber || enquiry.mobileNumber}</td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {enquiry.projectCategory === 'exterior' ? 'Architecture' : enquiry.propertyType || 'Interior'}
                        </td>
                        <td className="py-3 px-4 capitalize text-slate-600 font-medium">{enquiry.finishLevel}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          {enquiry.pricingConfigured
                            ? `₹${formatPriceINR(enquiry.estimatedMinPrice)} - ${formatPriceINR(enquiry.estimatedMaxPrice)}`
                            : 'Pending Curation'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              enquiry.leadStatus === 'New'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : enquiry.leadStatus === 'Converted'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            {enquiry.leadStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-400 text-[11px]">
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
