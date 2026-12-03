'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, GitMerge, Phone, Mail, FileText, Save } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { EstimateRecord } from '@/types'
import type {
  CustomerRecord,
  FollowUpTaskRecord,
  LeadActivityRecord,
  LeadManagementRecord,
} from '@/types/super-admin'

interface CustomerDetailResponse {
  customer: CustomerRecord
  enquiries: Array<{ estimate: EstimateRecord; crm: LeadManagementRecord }>
  activities: LeadActivityRecord[]
  tasks: FollowUpTaskRecord[]
}

export default function SuperAdminCustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useSuperAdminAuth()
  const [data, setData] = useState<CustomerDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [notes, setNotes] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [saving, setSaving] = useState(false)

  const loadCustomer = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const res = await superAdminFetch(`/api/super-admin/customers/${id}`)
      const json = await res.json()
      if (res.ok && json.success) {
        setData(json.data)
        setNotes(json.data.customer.notes || '')
        setTagsText((json.data.customer.tags || []).join(', '))
      } else {
        toast.error(json.error || 'Failed to load customer.')
      }
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadCustomer()
  }, [loadCustomer])

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const res = await superAdminFetch(`/api/super-admin/customers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes, tags }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        toast.success('Customer profile updated')
        loadCustomer()
      } else {
        toast.error(json.error || 'Failed to update customer.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleMergeCandidate(sourceCustomerId: string) {
    if (
      !window.confirm(
        `Merge duplicate profile ${sourceCustomerId} into this customer? All independent enquiries will remain intact under one profile.`
      )
    ) {
      return
    }
    const res = await superAdminFetch(`/api/super-admin/customers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mergeFromCustomerId: sourceCustomerId }),
    })
    const json = await res.json()
    if (res.ok && json.success) {
      toast.success('Duplicate profile merged safely')
      loadCustomer()
    } else {
      toast.error(json.error || 'Merge failed.')
    }
  }

  const canWrite = profile ? hasSuperAdminPermission(profile.role, 'customers:write') : false
  const canMerge = profile ? hasSuperAdminPermission(profile.role, 'customers:merge') : false

  return (
    <SuperAdminLayout
      title={data ? data.customer.fullName : 'Customer Profile'}
      subtitle={data ? `Unified profile ${data.customer.customerId}` : 'Loading...'}
      requiredPermission="customers:read"
      headerActions={
        <Link
          href="/super-admin/customers"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 no-underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Customers</span>
        </Link>
      }
    >
      {loading || !data ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading customer profile...</div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            {/* Linked Enquiries */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Independent Enquiries ({data.enquiries.length})
                </h2>
                <span className="text-[11px] text-slate-400">
                  Estimated Range Sum: ₹
                  {Math.round(data.customer.totalEstimatedMin || 0).toLocaleString('en-IN')} – ₹
                  {Math.round(data.customer.totalEstimatedMax || 0).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="space-y-3">
                {data.enquiries.map(({ estimate, crm }) => (
                  <div
                    key={estimate.estimateId}
                    className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white capitalize">
                          {estimate.projectCategory === 'exterior' ? 'Architecture' : estimate.projectCategory}
                          {estimate.exteriorService ? ` · ${estimate.exteriorService}` : ''}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[10px]">
                          {crm.pipelineStageName}
                        </span>
                        {crm.crmStatus === 'removed' && (
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-semibold">
                            Removed from CRM
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 mt-1">
                        Quote: ₹{(estimate.estimatedMinPrice || 0).toLocaleString('en-IN')} – ₹
                        {(estimate.estimatedMaxPrice || 0).toLocaleString('en-IN')} •{' '}
                        {new Date(estimate.createdAt).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/api/estimates/${estimate.estimateId}/pdf`}
                        target="_blank"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 inline-flex items-center gap-1 no-underline"
                      >
                        <FileText className="w-3.5 h-3.5" /> PDF
                      </Link>
                      <Link
                        href={`/super-admin/leads/${estimate.estimateId}`}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 font-medium no-underline"
                      >
                        Manage Lead
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Combined Timeline */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">Combined Interaction Timeline</h3>
              {data.activities.length === 0 ? (
                <p className="text-xs text-slate-500">No activities recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.activities.map((a) => (
                    <div
                      key={a.activityId}
                      className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-medium text-white">{a.summary}</span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(a.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {a.details && <p className="text-slate-400 mt-1">{a.details}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-white">Customer Contact Details</h3>
              <p className="flex items-center gap-2 text-slate-200">
                <Phone className="w-3.5 h-3.5 text-slate-400" /> {data.customer.primaryPhone}
              </p>
              <p className="flex items-center gap-2 text-slate-200">
                <Mail className="w-3.5 h-3.5 text-slate-400" />{' '}
                {data.customer.primaryEmail || 'No email recorded'}
              </p>
              <p className="text-slate-400">
                Verified Revenue:{' '}
                <strong className="text-emerald-300">
                  {typeof data.customer.verifiedRevenueAmount === 'number'
                    ? `₹${data.customer.verifiedRevenueAmount.toLocaleString('en-IN')}`
                    : 'Not verified'}
                </strong>
              </p>

              {(data.customer.duplicateCandidateIds?.length || 0) > 0 && canMerge && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <p className="text-[11px] font-semibold text-amber-300">
                    Duplicate Review Candidates
                  </p>
                  {data.customer.duplicateCandidateIds?.map((candId) => (
                    <div
                      key={candId}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-950 border border-amber-500/30"
                    >
                      <span className="font-mono text-[11px] text-slate-300">{candId}</span>
                      <button
                        type="button"
                        onClick={() => handleMergeCandidate(candId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 text-slate-950 font-semibold text-[11px] cursor-pointer"
                      >
                        <GitMerge className="w-3 h-3" /> Merge
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canWrite && (
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3 text-xs"
              >
                <h3 className="text-sm font-semibold text-white">Notes & Tags</h3>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="VIP, Villa Renovation, Kerala"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Account Notes</label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Customer Details'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
