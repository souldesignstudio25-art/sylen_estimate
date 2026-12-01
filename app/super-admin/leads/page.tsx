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

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [stageId, setStageId] = useState('')
  const [priority, setPriority] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (search.trim()) qs.set('search', search.trim())
      if (category) qs.set('category', category)
      if (stageId) qs.set('stageId', stageId)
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
  }, [search, category, stageId, priority, profile])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleQuickStageChange(estimateId: string, nextStageId: string) {
    try {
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
    } catch {
      toast.error('Error updating pipeline stage.')
    }
  }

  async function handleQuickAssign(estimateId: string, uid: string) {
    try {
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
    } catch {
      toast.error('Error assigning lead.')
    }
  }

  const canWrite = profile ? hasSuperAdminPermission(profile.role, 'leads:write') : false
  const canAssign = profile ? hasSuperAdminPermission(profile.role, 'leads:assign') : false

  return (
    <SuperAdminLayout
      title="Lead CRM"
      subtitle="Live Firestore estimator enquiries enriched with CRM stage, ownership, priority, and customer linkage"
      requiredPermission="leads:read_assigned"
      headerActions={
        <button
          type="button"
          onClick={loadData}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, estimate ID, phone, email, country..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            <option value="">All Categories</option>
            <option value="interior">Interior Projects</option>
            <option value="exterior">Exterior Projects</option>
          </select>

          <select
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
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
            onChange={(e) => setPriority(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            <option value="">All Priorities</option>
            <option value="Hot">Hot</option>
            <option value="Warm">Warm</option>
            <option value="Cold">Cold</option>
          </select>
        </div>

        {/* Leads Table */}
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              Loading live leads from Firestore...
            </div>
          ) : leads.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Filter className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">No matching enquiries found</p>
              <p className="text-xs text-slate-500">
                Real leads appear here automatically when customers submit estimates via the public estimator.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4 font-semibold">Client & ID</th>
                    <th className="py-3 px-4 font-semibold">Project Scope</th>
                    <th className="py-3 px-4 font-semibold">Estimated Value</th>
                    <th className="py-3 px-4 font-semibold">Stage</th>
                    <th className="py-3 px-4 font-semibold">Priority</th>
                    <th className="py-3 px-4 font-semibold">Owner</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {leads.map((lead) => (
                    <tr key={lead.estimateId} className="hover:bg-slate-800/30 transition-colors">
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
                          {lead.projectCategory}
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
                        {canWrite ? (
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
                        {canAssign && team.length > 0 ? (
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
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/api/estimates/${lead.estimateId}/pdf`}
                            target="_blank"
                            className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300"
                            title="View Estimate PDF"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            href={`/super-admin/leads/${lead.estimateId}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-medium no-underline"
                          >
                            <span>Open CRM</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>
                        </div>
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
