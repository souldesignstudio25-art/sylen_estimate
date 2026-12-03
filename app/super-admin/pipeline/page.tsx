'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Sliders, RefreshCw, Flame, GripVertical } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { EnrichedLeadRecord, PipelineStage } from '@/types/super-admin'

export default function SuperAdminPipelinePage() {
  const { profile } = useSuperAdminAuth()
  const [stages, setStages] = useState<PipelineStage[]>([])
  const [leads, setLeads] = useState<EnrichedLeadRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [configuring, setConfiguring] = useState(false)
  const [editableStages, setEditableStages] = useState<PipelineStage[]>([])

  const loadBoard = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/pipeline')
      const json = await res.json()
      if (res.ok && json.success) {
        setStages(json.data.stages || [])
        setEditableStages(json.data.stages || [])
        setLeads(json.data.leads || [])
      } else {
        toast.error(json.error || 'Failed to load pipeline board.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBoard()
  }, [loadBoard])

  async function moveLeadToStage(estimateId: string, targetStageId: string) {
    try {
      const res = await superAdminFetch(`/api/super-admin/leads/${estimateId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pipelineStageId: targetStageId }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Could not move stage.')
        return
      }
      toast.success('Pipeline stage moved')
      loadBoard()
    } catch {
      toast.error('Failed to update pipeline stage.')
    }
  }

  async function saveStageConfig() {
    const res = await superAdminFetch('/api/super-admin/pipeline', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stages: editableStages.map((s, idx) => ({
          id: s.id,
          name: s.name,
          color: s.color,
          order: idx + 1,
          defaultSlaHours: s.defaultSlaHours,
        })),
      }),
    })
    const json = await res.json()
    if (res.ok && json.success) {
      toast.success('Pipeline stage names & SLAs saved')
      setConfiguring(false)
      loadBoard()
    } else {
      toast.error(json.error || 'Failed to update stages.')
    }
  }

  const canMove = profile ? hasSuperAdminPermission(profile.role, 'pipeline:move') : false
  const canConfigure = profile
    ? hasSuperAdminPermission(profile.role, 'pipeline:configure')
    : false

  return (
    <SuperAdminLayout
      title="Sales Pipeline"
      subtitle="Configurable Kanban funnel across live Firestore enquiries (values shown are estimated quotes)"
      requiredPermission="pipeline:read"
      headerActions={
        <div className="flex items-center gap-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => setConfiguring((prev) => !prev)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span>{configuring ? 'Close Config' : 'Configure Stages'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadBoard}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {configuring && (
          <div className="rounded-xl bg-slate-900 border border-amber-500/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Pipeline Stage Names, Colors & SLA Hours
              </h2>
              <button
                type="button"
                onClick={saveStageConfig}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Save Stage Settings
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {editableStages.map((s, idx) => (
                <div
                  key={s.id}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-slate-500">{s.id}</span>
                    <input
                      type="color"
                      value={s.color}
                      onChange={(e) => {
                        const copy = [...editableStages]
                        copy[idx] = { ...copy[idx], color: e.target.value }
                        setEditableStages(copy)
                      }}
                      className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                  <input
                    type="text"
                    value={s.name}
                    onChange={(e) => {
                      const copy = [...editableStages]
                      copy[idx] = { ...copy[idx], name: e.target.value }
                      setEditableStages(copy)
                    }}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-800 text-white"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading pipeline Kanban...</div>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {stages.map((stage) => {
              const colLeads = leads.filter((l) => l.crm.pipelineStageId === stage.id)
              const colMin = colLeads.reduce((s, l) => s + (l.estimatedMinPrice || 0), 0)
              const colMax = colLeads.reduce((s, l) => s + (l.estimatedMaxPrice || 0), 0)

              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => {
                    if (canMove) e.preventDefault()
                  }}
                  onDrop={() => {
                    if (canMove && draggingId) {
                      moveLeadToStage(draggingId, stage.id)
                      setDraggingId(null)
                    }
                  }}
                  className="w-72 shrink-0 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col max-h-[75vh]"
                >
                  <div className="p-3.5 border-b border-slate-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: stage.color }}
                        />
                        <h3 className="text-xs font-bold text-white truncate">{stage.name}</h3>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-semibold text-slate-300">
                        {colLeads.length}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      Est: ₹{Math.round(colMin).toLocaleString('en-IN')} – ₹
                      {Math.round(colMax).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {colLeads.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-slate-600 border border-dashed border-slate-800 rounded-xl">
                        Drop enquiry here
                      </div>
                    ) : (
                      colLeads.map((lead) => (
                        <div
                          key={lead.estimateId}
                          draggable={canMove}
                          onDragStart={() => setDraggingId(lead.estimateId)}
                          className="rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/40 p-3 space-y-2 text-xs transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/super-admin/leads/${lead.estimateId}`}
                              className="font-semibold text-white hover:text-amber-300 no-underline leading-snug"
                            >
                              {lead.fullName}
                            </Link>
                            {canMove && <GripVertical className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="capitalize text-slate-400">
                              {lead.projectCategory === 'exterior' ? 'Architecture' : lead.projectCategory}
                              {lead.exteriorService ? ` · ${lead.exteriorService}` : ''}
                            </span>
                            {lead.crm.priority === 'Hot' && (
                              <span className="inline-flex items-center gap-0.5 text-rose-300 font-medium">
                                <Flame className="w-3 h-3" /> Hot
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] font-semibold text-slate-200">
                            ₹{(lead.estimatedMinPrice || 0).toLocaleString('en-IN')} – ₹
                            {(lead.estimatedMaxPrice || 0).toLocaleString('en-IN')}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[10px] text-slate-400">
                            <span className="truncate">
                              {lead.crm.assignedToName || 'Unassigned'}
                            </span>
                            {canMove && (
                              <select
                                aria-label="Move pipeline stage"
                                value={lead.crm.pipelineStageId}
                                onChange={(e) => moveLeadToStage(lead.estimateId, e.target.value)}
                                className="bg-slate-900 border border-slate-800 rounded px-1 py-0.5 text-[10px] text-slate-300 max-w-[110px]"
                              >
                                {stages.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </SuperAdminLayout>
  )
}
