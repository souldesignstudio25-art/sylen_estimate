'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Search,
  Filter,
  ArrowUpRight,
  Flame,
  Clock,
  Phone,
  Mail,
  FileText,
  RefreshCw,
  MoreVertical,
  UserMinus,
  RotateCcw,
  Archive,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { EnrichedLeadRecord, PipelineStage, SuperAdminUser } from '@/types/super-admin'

function formatInr(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`
}

export default function SuperAdminLeadsPage() {
  const { profile } = useSuperAdminAuth()
  const [leads, setLeads] = useState<EnrichedLeadRecord[]>([])
  const [stages, setStages] = useState<PipelineStage[]>([])
  const [team, setTeam] = useState<SuperAdminUser[]>([])
  const [loading, setLoading] = useState(true)

  const [crmView, setCrmView] = useState<'active' | 'removed'>('active')
  const [activeCount, setActiveCount] = useState(0)
  const [removedCount, setRemovedCount] = useState(0)

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [stageId, setStageId] = useState('')
  const [priority, setPriority] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  // Selection across current/navigated pages without assuming entire database
  const [selectedMap, setSelectedMap] = useState<Record<string, EnrichedLeadRecord>>({})
  const selectedIds = Object.keys(selectedMap)

  // Row dropdown & confirmation modals
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [singleRemoveTarget, setSingleRemoveTarget] = useState<EnrichedLeadRecord | null>(null)
  const [bulkRemoveOpen, setBulkRemoveOpen] = useState(false)
  const [removalReason, setRemovalReason] = useState('')
  const [busyAction, setBusyAction] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        crmStatus: crmView,
        page: String(page),
        limit: '25',
      })
      if (search.trim()) qs.set('search', search.trim())
      if (category) qs.set('category', category)
      if (stageId && crmView === 'active') qs.set('stageId', stageId)
      if (priority) qs.set('priority', priority)

      const requests: Promise<Response>[] = [
        superAdminFetch(`/api/super-admin/leads?${qs.toString()}`),
      ]
      if (profile && hasSuperAdminPermission(profile.role, 'team:read')) {
        requests.push(superAdminFetch('/api/super-admin/team'))
      }

      const [leadsRes, teamRes] = await Promise.all(requests)
      const leadsJson = await leadsRes.json()
      if (leadsRes.ok && leadsJson.success) {
        setLeads(leadsJson.data || [])
        setStages(leadsJson.stages || [])
        setTotalCount(leadsJson.totalCount || 0)
        if (leadsJson.counts) {
          setActiveCount(leadsJson.counts.active ?? 0)
          setRemovedCount(leadsJson.counts.removed ?? 0)
        }
        if (leadsJson.pagination) {
          setTotalPages(leadsJson.pagination.totalPages || 1)
        }
      } else {
        toast.error(leadsJson.error || 'Failed to load leads.')
      }

      if (teamRes) {
        const teamJson = await teamRes.json().catch(() => null)
        if (teamRes.ok && teamJson?.success) {
          setTeam(teamJson.data || [])
        }
      }
    } catch {
      toast.error('Failed to communicate with Lead CRM API.')
    } finally {
      setLoading(false)
    }
  }, [crmView, page, search, category, stageId, priority, profile])

  useEffect(() => {
    loadData()
  }, [loadData])

  const allCurrentPageSelected =
    leads.length > 0 && leads.every((l) => Boolean(selectedMap[l.estimateId]))

  function toggleCurrentPageSelection() {
    setSelectedMap((prev) => {
      const next = { ...prev }
      if (allCurrentPageSelected) {
        leads.forEach((l) => delete next[l.estimateId])
      } else {
        leads.forEach((l) => {
          next[l.estimateId] = l
        })
      }
      return next
    })
  }

  function toggleRowSelection(lead: EnrichedLeadRecord) {
    setSelectedMap((prev) => {
      const next = { ...prev }
      if (next[lead.estimateId]) {
        delete next[lead.estimateId]
      } else {
        next[lead.estimateId] = lead
      }
      return next
    })
  }

  function switchCrmView(nextView: 'active' | 'removed') {
    setCrmView(nextView)
    setPage(1)
    setSelectedMap({})
    setOpenMenuId(null)
  }

  async function handleQuickStageChange(estimateId: string, nextStageId: string) {
    const res = await superAdminFetch(`/api/super-admin/leads/${estimateId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pipelineStageId: nextStageId }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) {
      toast.error(json.error || 'Unable to update stage.')
      return
    }
    toast.success('Pipeline stage updated')
    loadData()
  }

  async function handleQuickAssign(estimateId: string, uid: string) {
    const res = await superAdminFetch(`/api/super-admin/leads/${estimateId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignedToUid: uid || null }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) {
      toast.error(json.error || 'Unable to assign lead.')
      return
    }
    toast.success('Lead assignee updated')
    loadData()
  }

  async function handleSingleRemove() {
    if (!singleRemoveTarget || busyAction) return
    setBusyAction(true)
    try {
      const res = await superAdminFetch(
        `/api/super-admin/leads/${singleRemoveTarget.estimateId}/crm-status`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'remove', reason: removalReason.trim() || undefined }),
        }
      )
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Failed to remove lead from CRM.')
        return
      }
      toast.success('Lead removed from active CRM', {
        description: 'Original enquiry and customer group preserved.',
      })
      setSingleRemoveTarget(null)
      setRemovalReason('')
      setSelectedMap((prev) => {
        const next = { ...prev }
        delete next[singleRemoveTarget.estimateId]
        return next
      })
      loadData()
    } finally {
      setBusyAction(false)
    }
  }

  async function handleBulkRemove() {
    if (selectedIds.length === 0 || busyAction) return
    setBusyAction(true)
    try {
      const res = await superAdminFetch('/api/super-admin/leads/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove',
          estimateIds: selectedIds,
          reason: removalReason.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Bulk remove failed.')
        return
      }
      const d = json.data
      if (d.failedCount > 0) {
        toast.warning(`Removed ${d.succeededCount}, ${d.failedCount} failed`)
      } else {
        toast.success(`Removed ${d.succeededCount} lead(s) from active CRM`)
      }
      setBulkRemoveOpen(false)
      setRemovalReason('')
      setSelectedMap({})
      loadData()
    } finally {
      setBusyAction(false)
    }
  }

  async function handleRestoreLeads(ids: string[]) {
    if (ids.length === 0 || busyAction) return
    setBusyAction(true)
    try {
      const endpoint =
        ids.length === 1
          ? `/api/super-admin/leads/${ids[0]}/crm-status`
          : '/api/super-admin/leads/bulk'
      const res = await superAdminFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          ids.length === 1 ? { action: 'restore' } : { action: 'restore', estimateIds: ids }
        ),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Could not restore lead(s).')
        return
      }
      const d = json.data
      if (d.failedCount > 0 && d.succeededCount === 0) {
        toast.error(d.failures?.[0]?.reason || 'Restore blocked.')
      } else if (d.failedCount > 0) {
        toast.warning(`Restored ${d.succeededCount}, ${d.failedCount} failed`)
      } else {
        toast.success(`Restored ${d.succeededCount} lead(s) back to active CRM`)
      }
      setSelectedMap({})
      setOpenMenuId(null)
      loadData()
    } finally {
      setBusyAction(false)
    }
  }

  const canWrite = profile ? hasSuperAdminPermission(profile.role, 'leads:write') : false
  const canAssign = profile ? hasSuperAdminPermission(profile.role, 'leads:assign') : false
  const canRemoveOne = profile ? hasSuperAdminPermission(profile.role, 'leads:remove') : false
  const canBulkRemove = profile ? hasSuperAdminPermission(profile.role, 'leads:bulk_remove') : false
  const canRestore = profile ? hasSuperAdminPermission(profile.role, 'leads:restore') : false

  return (
    <SuperAdminLayout
      title="Lead CRM"
      subtitle="Approved customer enquiries managed in Super Admin CRM without altering original enquiries"
      requiredPermission="leads:read_assigned"
      headerActions={
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-slate-900 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => switchCrmView('active')}
              className={`px-3 py-1 rounded-md font-medium transition cursor-pointer ${
                crmView === 'active'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Active Leads ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => switchCrmView('removed')}
              className={`px-3 py-1 rounded-md font-medium transition cursor-pointer flex items-center gap-1.5 ${
                crmView === 'removed'
                  ? 'bg-rose-600 text-white font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Removed Leads ({removedCount})</span>
            </button>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Filters */}
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search name, estimate ID, phone, email, country..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            <option value="">All Categories</option>
            <option value="interior">Interior Projects</option>
            <option value="exterior">Architecture Projects</option>
          </select>

          <select
            disabled={crmView === 'removed'}
            value={stageId}
            onChange={(e) => {
              setStageId(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 disabled:opacity-50"
          >
            <option value="">All Pipeline Stages</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            <option value="">All Priorities</option>
            <option value="Hot">Hot</option>
            <option value="Warm">Warm</option>
            <option value="Cold">Cold</option>
          </select>
        </div>

        {/* Bulk Actions Toolbar */}
        {selectedIds.length > 0 && (
          <div className="rounded-xl bg-amber-950/30 border border-amber-500/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-2.5 py-1 rounded-md bg-amber-500/20 text-amber-200 font-bold">
                {selectedIds.length} lead(s) selected
              </span>
              <button
                type="button"
                onClick={toggleCurrentPageSelection}
                className="text-amber-300 hover:underline cursor-pointer"
              >
                {allCurrentPageSelected
                  ? 'Deselect Current Page'
                  : `Select Current Page (${leads.length})`}
              </button>
              <button
                type="button"
                onClick={() => setSelectedMap({})}
                className="text-slate-300 hover:text-white underline cursor-pointer"
              >
                Clear Selection
              </button>
            </div>

            <div className="flex items-center gap-2">
              {crmView === 'active' && canBulkRemove && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => {
                    setRemovalReason('')
                    setBulkRemoveOpen(true)
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>Remove Selected from CRM ({selectedIds.length})</span>
                </button>
              )}

              {crmView === 'removed' && canRestore && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleRestoreLeads(selectedIds)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Selected to CRM ({selectedIds.length})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Leads Table */}
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-visible">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              Loading {crmView === 'removed' ? 'removed CRM leads' : 'live CRM leads'}...
            </div>
          ) : leads.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Filter className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                {crmView === 'removed'
                  ? 'No removed CRM leads'
                  : 'No matching active CRM leads found'}
              </p>
              <p className="text-xs text-slate-500">
                {crmView === 'removed'
                  ? 'Leads removed from active Super Admin CRM appear here with preserved enquiries and history.'
                  : 'Leads appear here once verified and approved from Normal Admin Lead Verification.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all leads on current page"
                        checked={allCurrentPageSelected}
                        onChange={toggleCurrentPageSelection}
                        className="rounded border-slate-700 bg-slate-950"
                      />
                    </th>
                    <th className="py-3 px-4 font-semibold">Client & ID</th>
                    <th className="py-3 px-4 font-semibold">Project Scope</th>
                    <th className="py-3 px-4 font-semibold">Estimated Value</th>
                    <th className="py-3 px-4 font-semibold">
                      {crmView === 'removed' ? 'Removal Info' : 'Stage'}
                    </th>
                    <th className="py-3 px-4 font-semibold">Priority</th>
                    <th className="py-3 px-4 font-semibold">Owner</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {leads.map((lead) => (
                    <tr key={lead.estimateId} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Select lead ${lead.estimateId}`}
                          checked={Boolean(selectedMap[lead.estimateId])}
                          onChange={() => toggleRowSelection(lead)}
                          className="rounded border-slate-700 bg-slate-950"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          href={`/super-admin/leads/${lead.estimateId}`}
                          className="font-semibold text-white hover:text-amber-300 no-underline block"
                        >
                          {lead.fullName}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400">
                          <span className="font-mono">{lead.estimateId.slice(0, 16)}</span>
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {lead.e164PhoneNumber}
                          </span>
                          {lead.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3" /> {lead.email}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            lead.projectCategory === 'exterior'
                              ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {lead.projectCategory === 'exterior' ? 'Architecture' : lead.projectCategory}
                          {lead.exteriorService ? ` · ${lead.exteriorService}` : ''}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {new Date(lead.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-100">
                          {formatInr(lead.estimatedMinPrice)} – {formatInr(lead.estimatedMaxPrice)}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {lead.crm.revenueVerified && lead.crm.verifiedContractAmount
                            ? `Verified Contract: ${formatInr(lead.crm.verifiedContractAmount)}`
                            : 'Estimated quotation (unverified)'}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        {crmView === 'removed' ? (
                          <div className="space-y-0.5 max-w-[200px]">
                            <p className="text-rose-300 text-[11px] font-medium truncate">
                              {lead.crm.removalReason || 'Removed from CRM'}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {lead.crm.removedAt
                                ? new Date(lead.crm.removedAt).toLocaleDateString('en-IN')
                                : ''}
                            </p>
                          </div>
                        ) : canWrite ? (
                          <select
                            value={lead.crm.pipelineStageId}
                            onChange={(e) =>
                              handleQuickStageChange(lead.estimateId, e.target.value)
                            }
                            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
                          >
                            {stages.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300">
                            {lead.crm.pipelineStageName}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            lead.crm.priority === 'Hot'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : lead.crm.priority === 'Warm'
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : 'bg-slate-700/30 text-slate-300 border-slate-700'
                          }`}
                        >
                          {lead.crm.priority === 'Hot' && <Flame className="w-3 h-3" />}
                          {lead.crm.priority === 'Cold' && <Clock className="w-3 h-3" />}
                          {lead.crm.priority}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        {crmView === 'active' && canAssign && team.length > 0 ? (
                          <select
                            value={lead.crm.assignedToUid || ''}
                            onChange={(e) => handleQuickAssign(lead.estimateId, e.target.value)}
                            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200 max-w-[140px]"
                          >
                            <option value="">Unassigned</option>
                            {team
                              .filter((m) => m.isActive)
                              .map((m) => (
                                <option key={m.uid} value={m.uid}>
                                  {m.fullName}
                                </option>
                              ))}
                          </select>
                        ) : (
                          <span className="text-slate-400">
                            {lead.crm.assignedToName || 'Unassigned'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5 relative">
                          <Link
                            href={`/super-admin/leads/${lead.estimateId}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-medium no-underline"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>

                          <button
                            type="button"
                            aria-label="More lead actions"
                            onClick={() =>
                              setOpenMenuId(
                                openMenuId === lead.estimateId ? null : lead.estimateId
                              )
                            }
                            className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>

                          {openMenuId === lead.estimateId && (
                            <div className="absolute right-0 top-9 z-40 w-48 rounded-xl bg-slate-950 border border-slate-700 shadow-2xl py-1 text-left">
                              <Link
                                href={`/api/estimates/${lead.estimateId}/pdf`}
                                target="_blank"
                                onClick={() => setOpenMenuId(null)}
                                className="flex items-center gap-2 px-3 py-2 text-[11px] text-slate-200 hover:bg-slate-800 no-underline"
                              >
                                <FileText className="w-3.5 h-3.5 text-amber-400" />
                                <span>View Estimate PDF</span>
                              </Link>
                              {crmView === 'active' && canRemoveOne && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setRemovalReason('')
                                    setSingleRemoveTarget(lead)
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-[11px] text-rose-300 hover:bg-rose-950/50 cursor-pointer text-left"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                  <span>Remove from CRM</span>
                                </button>
                              )}
                              {crmView === 'removed' && canRestore && (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreLeads([lead.estimateId])}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-[11px] text-emerald-300 hover:bg-emerald-950/50 cursor-pointer text-left"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Restore to CRM</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>
                Page {page} of {totalPages} ({totalCount} matching leads)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded bg-slate-950 border border-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded bg-slate-950 border border-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Single Lead Remove from CRM Modal */}
      {singleRemoveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserMinus className="w-4 h-4 text-rose-400" />
                <span>Remove from CRM</span>
              </h3>
              <button
                type="button"
                onClick={() => setSingleRemoveTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-300 leading-relaxed">
              Remove this lead from the Super Admin CRM? Its original enquiries and customer records will be preserved. This action will remove the lead from active CRM management.
            </p>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1.5 text-slate-300">
              <p>
                <span className="text-slate-500">Customer Name:</span>{' '}
                <strong className="text-white">{singleRemoveTarget.fullName}</strong>
              </p>
              <p>
                <span className="text-slate-500">Mobile Number:</span>{' '}
                <strong className="font-mono text-white">
                  {singleRemoveTarget.e164PhoneNumber}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Associated Enquiries on Group:</span>{' '}
                <strong className="text-white">
                  {singleRemoveTarget.customer?.totalEnquiries ?? 1}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Current Stage:</span>{' '}
                <strong className="text-amber-300">
                  {singleRemoveTarget.crm.pipelineStageName}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Assigned Owner:</span>{' '}
                <strong className="text-white">
                  {singleRemoveTarget.crm.assignedToName || 'Unassigned'}
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Removal Reason (optional)
              </label>
              <input
                type="text"
                value={removalReason}
                onChange={(e) => setRemovalReason(e.target.value)}
                placeholder="Project shelved, unresponsive, handled offline..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSingleRemoveTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-700 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleSingleRemove}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'Removing...' : 'Confirm Remove from CRM'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Remove Selected Leads Modal */}
      {bulkRemoveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <UserMinus className="w-4 h-4 text-rose-400" />
              <span>Remove {selectedIds.length} Lead(s) from CRM?</span>
            </h3>
            <p className="text-slate-300 leading-relaxed">
              This will remove <strong>{selectedIds.length}</strong> selected lead(s) from active Super Admin CRM management. Original enquiries, Normal Admin verification status, customer profiles, and audit history remain preserved.
            </p>
            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Removal Reason (optional)
              </label>
              <input
                type="text"
                value={removalReason}
                onChange={(e) => setRemovalReason(e.target.value)}
                placeholder="Cleanup inactive leads, duplicate opportunity..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkRemoveOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-700 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleBulkRemove}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'Removing...' : `Confirm Remove ${selectedIds.length} Leads`}
              </button>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
