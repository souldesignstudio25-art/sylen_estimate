'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  Phone,
  Mail,
  MessageCircle,
  FileText,
  CalendarPlus,
  Send,
  CheckCircle2,
  User,
  ShieldAlert,
  UserMinus,
  RotateCcw,
  X,
} from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { EstimateRecord } from '@/types'
import type {
  CustomerRecord,
  FollowUpChannel,
  FollowUpPriority,
  FollowUpTaskRecord,
  LeadActivityRecord,
  LeadActivityType,
  LeadManagementRecord,
  LeadPriority,
  PipelineStage,
  SuperAdminUser,
} from '@/types/super-admin'

interface LeadDetailPayload {
  estimate: EstimateRecord
  crm: LeadManagementRecord
  customer: CustomerRecord
  activities: LeadActivityRecord[]
  tasks: FollowUpTaskRecord[]
  stages: PipelineStage[]
  relatedEnquiries: EstimateRecord[]
}

export default function SuperAdminLeadDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useSuperAdminAuth()
  const [data, setData] = useState<LeadDetailPayload | null>(null)
  const [team, setTeam] = useState<SuperAdminUser[]>([])
  const [loading, setLoading] = useState(true)

  // Activity form
  const [actType, setActType] = useState<LeadActivityType>('call')
  const [actSummary, setActSummary] = useState('')
  const [actDetails, setActDetails] = useState('')
  const [savingAct, setSavingAct] = useState(false)

  // Follow-up form
  const [taskTitle, setTaskTitle] = useState('')
  const [taskChannel, setTaskChannel] = useState<FollowUpChannel>('Call')
  const [taskPriority, setTaskPriority] = useState<FollowUpPriority>('High')
  const [taskDue, setTaskDue] = useState('')
  const [savingTask, setSavingTask] = useState(false)

  // Verified contract revenue form
  const [verifiedContract, setVerifiedContract] = useState('')
  const [lostReason, setLostReason] = useState('')

  // CRM Remove Modal
  const [removeModalOpen, setRemoveModalOpen] = useState(false)
  const [removalReason, setRemovalReason] = useState('')
  const [crmStatusBusy, setCrmStatusBusy] = useState(false)

  const loadDetail = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const reqs: Promise<Response>[] = [superAdminFetch(`/api/super-admin/leads/${id}`)]
      if (profile && hasSuperAdminPermission(profile.role, 'team:read')) {
        reqs.push(superAdminFetch('/api/super-admin/team'))
      }
      const [detailRes, teamRes] = await Promise.all(reqs)
      const detailJson = await detailRes.json()
      if (detailRes.ok && detailJson.success) {
        setData(detailJson.data)
        setVerifiedContract(
          detailJson.data.crm.verifiedContractAmount != null
            ? String(detailJson.data.crm.verifiedContractAmount)
            : ''
        )
        setLostReason(detailJson.data.crm.lostReason || '')
      } else {
        toast.error(detailJson.error || 'Failed to load lead profile.')
      }

      if (teamRes) {
        const teamJson = await teamRes.json().catch(() => null)
        if (teamRes.ok && teamJson?.success) setTeam(teamJson.data || [])
      }
    } catch {
      toast.error('Unable to fetch lead details.')
    } finally {
      setLoading(false)
    }
  }, [id, profile])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  async function updateCrmFields(payload: Record<string, unknown>, successMsg: string) {
    try {
      const res = await superAdminFetch(`/api/super-admin/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Update failed.')
        return
      }
      toast.success(successMsg)
      loadDetail()
    } catch {
      toast.error('Failed to update lead CRM state.')
    }
  }

  async function handleAddActivity(e: React.FormEvent) {
    e.preventDefault()
    if (!actSummary.trim()) return
    setSavingAct(true)
    try {
      const res = await superAdminFetch(`/api/super-admin/leads/${id}/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: actType,
          summary: actSummary.trim(),
          details: actDetails.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Failed to record activity.')
        return
      }
      toast.success('Activity logged')
      setActSummary('')
      setActDetails('')
      loadDetail()
    } finally {
      setSavingAct(false)
    }
  }

  async function handleCreateFollowUp(e: React.FormEvent) {
    e.preventDefault()
    if (!taskTitle.trim() || !taskDue) return
    setSavingTask(true)
    try {
      const res = await superAdminFetch('/api/super-admin/follow-ups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estimateId: id,
          title: taskTitle.trim(),
          channel: taskChannel,
          priority: taskPriority,
          dueAt: new Date(taskDue).toISOString(),
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Failed to schedule follow-up.')
        return
      }
      toast.success('Follow-up scheduled')
      setTaskTitle('')
      setTaskDue('')
      loadDetail()
    } finally {
      setSavingTask(false)
    }
  }

  async function handleCompleteTask(taskId: string) {
    const res = await superAdminFetch(`/api/super-admin/follow-ups/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Completed' }),
    })
    if (res.ok) {
      toast.success('Task marked completed')
      loadDetail()
    }
  }

  const canWrite = profile ? hasSuperAdminPermission(profile.role, 'leads:write') : false
  const canAssign = profile ? hasSuperAdminPermission(profile.role, 'leads:assign') : false
  const canRemove = profile ? hasSuperAdminPermission(profile.role, 'leads:remove') : false
  const canRestore = profile ? hasSuperAdminPermission(profile.role, 'leads:restore') : false
  const canVerifyRevenue =
    profile?.role === 'Super Admin' || profile?.role === 'Business Manager'
  const isRemovedFromCrm = data?.crm?.crmStatus === 'removed'

  async function handleCrmStatusAction(action: 'remove' | 'restore') {
    if (crmStatusBusy) return
    setCrmStatusBusy(true)
    try {
      const res = await superAdminFetch(`/api/super-admin/leads/${id}/crm-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action === 'remove'
            ? { action: 'remove', reason: removalReason.trim() || undefined }
            : { action: 'restore' }
        ),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || `Failed to ${action} lead.`)
        return
      }
      toast.success(
        action === 'remove' ? 'Removed from active CRM' : 'Restored to active CRM'
      )
      setRemoveModalOpen(false)
      setRemovalReason('')
      loadDetail()
    } finally {
      setCrmStatusBusy(false)
    }
  }

  return (
    <SuperAdminLayout
      title={data ? data.estimate.fullName : 'Lead Profile'}
      subtitle={data ? `Estimate ${data.estimate.estimateId}` : 'Loading full enquiry dossier'}
      requiredPermission="leads:read_assigned"
      headerActions={
        <div className="flex items-center gap-2">
          {data && !isRemovedFromCrm && canRemove && (
            <button
              type="button"
              onClick={() => {
                setRemovalReason('')
                setRemoveModalOpen(true)
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-xs font-semibold text-rose-200 cursor-pointer"
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>Remove from CRM</span>
            </button>
          )}
          {data && isRemovedFromCrm && canRestore && (
            <button
              type="button"
              disabled={crmStatusBusy}
              onClick={() => handleCrmStatusAction('restore')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore to CRM</span>
            </button>
          )}
          <Link
            href="/super-admin/leads"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 no-underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Leads</span>
          </Link>
        </div>
      }
    >
      {loading || !data ? (
        <div className="p-12 text-center text-xs text-slate-400">
          {loading ? 'Loading lead profile and timeline...' : 'Lead not available.'}
        </div>
      ) : (
        <div className="space-y-4">
          {isRemovedFromCrm && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-rose-200">
                  Removed from Active Super Admin CRM
                </p>
                <p className="text-rose-200/80">
                  {data.crm.removalReason || 'Removed from active CRM'} ·{' '}
                  {data.crm.removedAt
                    ? `Removed ${new Date(data.crm.removedAt).toLocaleString('en-IN')}`
                    : ''}
                  {data.crm.removedByEmail ? ` by ${data.crm.removedByEmail}` : ''}
                </p>
              </div>
              {canRestore && (
                <button
                  type="button"
                  disabled={crmStatusBusy}
                  onClick={() => handleCrmStatusAction('restore')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore to CRM</span>
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left / Main Column */}
          <div className="xl:col-span-2 space-y-6">
            {/* Quote & Customer Summary */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">
                    {data.estimate.projectCategory === 'exterior' ? 'Architecture' : data.estimate.projectCategory}
                    {data.estimate.exteriorService ? ` · ${data.estimate.exteriorService}` : ''}
                  </span>
                  <h2 className="text-xl font-bold text-white mt-0.5">
                    ₹{(data.estimate.estimatedMinPrice || 0).toLocaleString('en-IN')} – ₹
                    {(data.estimate.estimatedMaxPrice || 0).toLocaleString('en-IN')}
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Estimated quotation generated {new Date(data.estimate.createdAt).toLocaleString('en-IN')} • Immutable snapshot preserved
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/api/estimates/${data.estimate.estimateId}/pdf`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white no-underline"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    <span>Estimate PDF</span>
                  </Link>
                  <a
                    href={`https://wa.me/${data.estimate.e164PhoneNumber.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-xs font-medium text-emerald-300 no-underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80 text-xs">
                <div>
                  <p className="text-slate-500 text-[11px]">Phone</p>
                  <p className="text-slate-200 font-medium flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3 text-slate-400" /> {data.estimate.e164PhoneNumber}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-[11px]">Email</p>
                  <p className="text-slate-200 font-medium flex items-center gap-1 mt-0.5">
                    <Mail className="w-3 h-3 text-slate-400" /> {data.estimate.email || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-[11px]">Unified Customer Profile</p>
                  <Link
                    href={`/super-admin/customers/${data.customer.customerId}`}
                    className="text-amber-300 hover:text-amber-200 font-medium flex items-center gap-1 mt-0.5 no-underline"
                  >
                    <User className="w-3 h-3" />
                    <span>
                      {data.customer.fullName} ({data.customer.totalEnquiries} enquiries)
                    </span>
                  </Link>
                </div>
              </div>

              {data.estimate.calculationBreakdown?.formulaDescription && (
                <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-300">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase mb-1">
                    Authoritative Scope Summary
                  </p>
                  <p>{data.estimate.calculationBreakdown.formulaDescription}</p>
                </div>
              )}
            </div>

            {/* Log Communication / Activity */}
            {canWrite && (
              <form
                onSubmit={handleAddActivity}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3"
              >
                <h3 className="text-sm font-semibold text-white">Log Interaction or Note</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={actType}
                    onChange={(e) => setActType(e.target.value as LeadActivityType)}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="call">Phone Call</option>
                    <option value="whatsapp">WhatsApp Discussion</option>
                    <option value="email">Email Sent</option>
                    <option value="meeting">Site / Studio Meeting</option>
                    <option value="note">Internal Note</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={actSummary}
                    onChange={(e) => setActSummary(e.target.value)}
                    placeholder="Concise summary (e.g. Discussed villa elevation scope)"
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <textarea
                  rows={2}
                  value={actDetails}
                  onChange={(e) => setActDetails(e.target.value)}
                  placeholder="Optional meeting notes or next steps..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingAct}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{savingAct ? 'Saving...' : 'Log Activity'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Activity Timeline */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">CRM Activity Timeline</h3>
              {data.activities.length === 0 ? (
                <p className="text-xs text-slate-500">No CRM interactions logged yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.activities.map((act) => (
                    <div
                      key={act.activityId}
                      className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-white">{act.summary}</span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(act.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {act.details && <p className="text-slate-300 mb-1.5">{act.details}</p>}
                      <p className="text-[11px] text-slate-500">
                        By {act.actorName} ({act.type})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Pipeline Controls, Follow-ups, Related Enquiries */}
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">Pipeline & Ownership</h3>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Pipeline Stage</label>
                <select
                  disabled={!canWrite}
                  value={data.crm.pipelineStageId}
                  onChange={(e) =>
                    updateCrmFields(
                      { pipelineStageId: e.target.value, lostReason: lostReason || null },
                      'Stage updated'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  {data.stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Lead Priority</label>
                <select
                  disabled={!canWrite}
                  value={data.crm.priority}
                  onChange={(e) =>
                    updateCrmFields(
                      { priority: e.target.value as LeadPriority },
                      'Priority updated'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  <option value="Hot">Hot</option>
                  <option value="Warm">Warm</option>
                  <option value="Cold">Cold</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Assigned Owner</label>
                {canAssign ? (
                  <select
                    value={data.crm.assignedToUid || ''}
                    onChange={(e) =>
                      updateCrmFields(
                        { assignedToUid: e.target.value || null },
                        'Assignee updated'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="">Unassigned</option>
                    {team
                      .filter((m) => m.isActive)
                      .map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.fullName} ({m.role})
                        </option>
                      ))}
                  </select>
                ) : (
                  <p className="text-xs text-slate-200 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800">
                    {data.crm.assignedToName || 'Unassigned'}
                  </p>
                )}
              </div>

              {data.crm.pipelineStageId === 'lost' && canWrite && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Lost Reason</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={lostReason}
                      onChange={(e) => setLostReason(e.target.value)}
                      placeholder="Budget mismatch, delayed timeline..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => updateCrmFields({ lostReason }, 'Lost reason saved')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-xs text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              {canVerifyRevenue && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <label className="block text-[11px] text-amber-300 font-medium">
                    Verified Contract Revenue (INR)
                  </label>
                  <p className="text-[10px] text-slate-500">
                    Estimated quotation values are never counted as actual revenue unless explicitly verified here.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      value={verifiedContract}
                      onChange={(e) => setVerifiedContract(e.target.value)}
                      placeholder="Enter signed amount (INR)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateCrmFields(
                          {
                            verifiedContractAmount: verifiedContract
                              ? Number(verifiedContract)
                              : null,
                            revenueVerified: Boolean(verifiedContract && Number(verifiedContract) > 0),
                          },
                          'Verified contract updated'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Follow-up Tasks */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <CalendarPlus className="w-4 h-4 text-amber-400" />
                <span>Follow-up Tasks</span>
              </h3>

              {canWrite && (
                <form onSubmit={handleCreateFollowUp} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Task title (e.g. Call regarding revised estimate)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={taskChannel}
                      onChange={(e) => setTaskChannel(e.target.value as FollowUpChannel)}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                    >
                      <option value="Call">Call</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                      <option value="Meeting">Meeting</option>
                      <option value="Proposal">Proposal</option>
                    </select>
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as FollowUpPriority)}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                    >
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>
                  </div>
                  <input
                    type="datetime-local"
                    required
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    {savingTask ? 'Scheduling...' : 'Schedule Follow-up'}
                  </button>
                </form>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                {data.tasks.length === 0 ? (
                  <p className="text-xs text-slate-500">No follow-up tasks scheduled.</p>
                ) : (
                  data.tasks.map((t) => (
                    <div
                      key={t.taskId}
                      className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs flex items-start justify-between gap-2"
                    >
                      <div>
                        <p
                          className={`font-medium ${
                            t.status === 'Completed'
                              ? 'line-through text-slate-500'
                              : 'text-slate-100'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {t.channel} • Due {new Date(t.dueAt).toLocaleString('en-IN')}
                        </p>
                      </div>
                      {t.status === 'Pending' && canWrite && (
                        <button
                          type="button"
                          onClick={() => handleCompleteTask(t.taskId)}
                          className="p-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                          title="Mark completed"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Sibling Enquiries */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Other Enquiries From This Customer
              </h3>
              {data.relatedEnquiries.length === 0 ? (
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Only enquiry on record for this customer.</span>
                </p>
              ) : (
                <div className="space-y-2">
                  {data.relatedEnquiries.map((rel) => (
                    <Link
                      key={rel.estimateId}
                      href={`/super-admin/leads/${rel.estimateId}`}
                      className="block p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-amber-500/40 text-xs no-underline"
                    >
                      <p className="font-semibold text-white capitalize">
                        {rel.projectCategory === 'exterior' ? 'Architecture' : rel.projectCategory}
                        {rel.exteriorService ? ` · ${rel.exteriorService}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        ₹{(rel.estimatedMinPrice || 0).toLocaleString('en-IN')} – ₹
                        {(rel.estimatedMaxPrice || 0).toLocaleString('en-IN')} • {rel.leadStatus}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {removeModalOpen && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserMinus className="w-4 h-4 text-rose-400" />
                <span>Remove from CRM</span>
              </h3>
              <button
                type="button"
                onClick={() => setRemoveModalOpen(false)}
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
                <strong className="text-white">{data.estimate.fullName}</strong>
              </p>
              <p>
                <span className="text-slate-500">Mobile Number:</span>{' '}
                <strong className="font-mono text-white">{data.estimate.e164PhoneNumber}</strong>
              </p>
              <p>
                <span className="text-slate-500">Associated Enquiries:</span>{' '}
                <strong className="text-white">{data.customer.totalEnquiries}</strong>
              </p>
              <p>
                <span className="text-slate-500">Current Stage:</span>{' '}
                <strong className="text-amber-300">{data.crm.pipelineStageName}</strong>
              </p>
              <p>
                <span className="text-slate-500">Assigned Member:</span>{' '}
                <strong className="text-white">{data.crm.assignedToName || 'Unassigned'}</strong>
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
                placeholder="Reason for removing lead from active CRM..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemoveModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-700 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={crmStatusBusy}
                onClick={() => handleCrmStatusAction('remove')}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {crmStatusBusy ? 'Removing...' : 'Confirm Remove from CRM'}
              </button>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
