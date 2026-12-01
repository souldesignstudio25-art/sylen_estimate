'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Search, Users, AlertTriangle, ArrowUpRight, RefreshCw, Phone, Mail } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch } from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'
import type { CustomerRecord } from '@/types/super-admin'

export default function SuperAdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [duplicatesOnly, setDuplicatesOnly] = useState(false)

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (search.trim()) qs.set('search', search.trim())
      if (duplicatesOnly) qs.set('duplicatesOnly', 'true')
      const res = await superAdminFetch(`/api/super-admin/customers?${qs.toString()}`)
      const json = await res.json()
      if (res.ok && json.success) {
        setCustomers(json.data || [])
      } else {
        toast.error(json.error || 'Failed to load customers.')
      }
    } catch {
      toast.error('Error loading customer profiles.')
    } finally {
      setLoading(false)
    }
  }, [search, duplicatesOnly])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  return (
    <SuperAdminLayout
      title="Customers"
      subtitle="Unified customer records linking repeat enquiries without merging independent estimates"
      requiredPermission="customers:read"
      headerActions={
        <button
          type="button"
          onClick={loadCustomers}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, phone, email..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={duplicatesOnly}
              onChange={(e) => setDuplicatesOnly(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950"
            />
            <span>Possible duplicate matches only</span>
          </label>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              Loading unified customer directory...
            </div>
          ) : customers.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">No customers found</p>
              <p className="text-xs text-slate-500">
                Customer records are created automatically from real Firestore estimator submissions.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4 font-semibold">Customer</th>
                    <th className="py-3 px-4 font-semibold">Contact</th>
                    <th className="py-3 px-4 font-semibold">Enquiries</th>
                    <th className="py-3 px-4 font-semibold">Estimated Total</th>
                    <th className="py-3 px-4 font-semibold">Verified Revenue</th>
                    <th className="py-3 px-4 font-semibold text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {customers.map((c) => (
                    <tr key={c.customerId} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/super-admin/customers/${c.customerId}`}
                            className="font-semibold text-white hover:text-amber-300 no-underline"
                          >
                            {c.fullName}
                          </Link>
                          {(c.duplicateCandidateIds?.length || 0) > 0 && (
                            <span
                              title="Possible name match detected for review"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]"
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Review Match
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{c.country}</p>
                      </td>

                      <td className="py-3 px-4 text-[11px] text-slate-300 space-y-0.5">
                        <p className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-500" /> {c.primaryPhone}
                        </p>
                        {c.primaryEmail && (
                          <p className="flex items-center gap-1 text-slate-400">
                            <Mail className="w-3 h-3 text-slate-500" /> {c.primaryEmail}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-white">{c.totalEnquiries} total</p>
                        <p className="text-[11px] text-slate-400">
                          {c.activeEnquiries} active · {c.convertedEnquiries} converted
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-200">
                          ₹{Math.round(c.totalEstimatedMin || 0).toLocaleString('en-IN')} – ₹
                          {Math.round(c.totalEstimatedMax || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] text-slate-500">Sum of quoted estimates</p>
                      </td>

                      <td className="py-3 px-4">
                        {typeof c.verifiedRevenueAmount === 'number' && c.verifiedRevenueAmount > 0 ? (
                          <span className="font-semibold text-emerald-300">
                            ₹{c.verifiedRevenueAmount.toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-slate-500 text-[11px]">Not verified</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/super-admin/customers/${c.customerId}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium no-underline"
                        >
                          <span>View</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </SuperAdminLayout>
  )
}
