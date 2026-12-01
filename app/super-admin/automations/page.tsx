'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  Workflow,
  RefreshCw,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Download,
  RotateCcw,
} from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type {
  AutomationEventRecord,
  AutomationExecutionRecord,
  AutomationWorkflowSetting,
} from '@/types/super-admin'

interface AutomationConfigSafe {
  n8nConfigured: boolean
  baseHostMasked: string | null
  hmacConfigured: boolean
  callbackConfigured: boolean
  apiKeyConfigured: boolean
  allowlistHosts: string[]
  validationIssue?: string
}

interface WorkflowWithBlueprint extends AutomationWorkflowSetting {
  blueprint: Record<string, unknown>
}

export default function SuperAdminAutomationsPage() {
  const { profile } = useSuperAdminAuth()
  const [config, setConfig] = useState<AutomationConfigSafe | null>(null)
  const [workflows, setWorkflows] = useState<WorkflowWithBlueprint[]>([])
  const [events, setEvents] = useState<AutomationEventRecord[]>([])
  const [executions, setExecutions] = useState<AutomationExecutionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [pinging, setPinging] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/automations')
      const json = await res.json()
      if (res.ok && json.success) {
        setConfig(json.data.config)
        setWorkflows(json.data.workflows || [])
        setEvents(json.data.events || [])
        setExecutions(json.data.executions || [])
      } else {
        toast.error(json.error || 'Failed to load automations.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleToggleWorkflow(wf: WorkflowWithBlueprint) {
    const res = await superAdminFetch('/api/super-admin/automations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: wf.key, enabled: !wf.enabled }),
    })
    const json = await res.json()
    if (res.ok && json.success) {
      toast.success(`${wf.name} ${!wf.enabled ? 'enabled' : 'paused'}`)
      loadData()
    } else {
      toast.error(json.error || 'Failed to update workflow.')
    }
  }

  async function handleTestPing() {
    setPinging(true)
    try {
      const res = await superAdminFetch('/api/super-admin/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test_ping' }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        const st = json.data?.status
        if (st === 'delivered') {
          toast.success('n8n test webhook delivered successfully')
        } else {
          toast.warning(`Test ping status: ${st}`, {
            description: json.data?.lastError || 'Check n8n server configuration.',
          })
        }
        loadData()
      } else {
        toast.error(json.error || 'Test ping failed.')
      }
    } finally {
      setPinging(false)
    }
  }

  async function handleRetryEvent(eventId: string) {
    const res = await superAdminFetch('/api/super-admin/automations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'retry_event', eventId }),
    })
    const json = await res.json()
    if (res.ok && json.success) {
      toast.info(`Retry status: ${json.data?.status}`)
      loadData()
    } else {
      toast.error(json.error || 'Retry request failed.')
    }
  }

  function downloadBlueprint(wf: WorkflowWithBlueprint) {
    const blob = new Blob([JSON.stringify(wf.blueprint, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${wf.key}.n8n.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const canManage = profile ? hasSuperAdminPermission(profile.role, 'automations:manage') : false
  const canDispatch = profile
    ? hasSuperAdminPermission(profile.role, 'automations:dispatch')
    : false

  return (
    <SuperAdminLayout
      title="Automations (n8n)"
      subtitle="Server-signed HMAC webhook outbox, workflow governance, and sanitized n8n blueprints"
      requiredPermission="automations:read"
      headerActions={
        <div className="flex items-center gap-2">
          {canDispatch && (
            <button
              type="button"
              disabled={pinging}
              onClick={handleTestPing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{pinging ? 'Pinging...' : 'Send Test Webhook'}</span>
            </button>
          )}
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
      {loading || !config ? (
        <div className="p-12 text-center text-xs text-slate-400">
          Loading automation hub...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Honest Server-Only Configuration Banner */}
          <div
            className={`rounded-2xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              config.n8nConfigured
                ? 'bg-emerald-950/20 border-emerald-500/30'
                : 'bg-amber-950/20 border-amber-500/30'
            }`}
          >
            <div className="space-y-1 text-xs">
              <p className="font-bold text-sm text-white flex items-center gap-2">
                {config.n8nConfigured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  {config.n8nConfigured
                    ? `n8n Gateway Ready (${config.baseHostMasked})`
                    : 'n8n Webhook Endpoint Not Configured'}
                </span>
              </p>
              <p className="text-slate-300">
                {config.n8nConfigured
                  ? 'Webhook secrets and URLs remain strictly server-side in environment variables.'
                  : 'Events are persisted safely in the Firestore outbox. Configure your n8n base webhook URL, HMAC signing secret, callback secret, and host allowlist in server environment variables to enable live delivery.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              <span
                className={`px-2.5 py-1 rounded-lg border ${
                  config.hmacConfigured
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                HMAC Signing: {config.hmacConfigured ? 'Active' : 'Missing'}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg border ${
                  config.callbackConfigured
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                Callback Auth: {config.callbackConfigured ? 'Active' : 'Missing'}
              </span>
            </div>
          </div>

          {/* Workflow Catalogue & Exportable Blueprints */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Workflow className="w-4 h-4 text-amber-400" />
              <span>Studio Workflow Triggers & Templates</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {workflows.map((wf) => (
                <div
                  key={wf.key}
                  className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-white">{wf.name}</p>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] text-amber-300">
                        {wf.eventType}
                      </span>
                    </div>
                    <p className="text-slate-400">{wf.description}</p>
                    <p className="font-mono text-[10px] text-slate-500">Path: {wf.webhookPath}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => downloadBlueprint(wf)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Blueprint JSON</span>
                    </button>

                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => handleToggleWorkflow(wf)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                          wf.enabled
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-900 text-slate-400 border-slate-700'
                        }`}
                      >
                        {wf.enabled ? 'Enabled' : 'Paused'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {wf.enabled ? 'Enabled' : 'Paused'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Durable Outbox Queue */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Automation Outbox Events ({events.length})
              </h3>
            </div>
            {events.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No automation events queued yet. New leads and stage changes automatically populate this outbox.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase text-slate-400">
                      <th className="py-2.5 px-4">Event</th>
                      <th className="py-2.5 px-4">Entity</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Attempts</th>
                      <th className="py-2.5 px-4">Details</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {events.map((ev) => (
                      <tr key={ev.eventId}>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-white">
                          {ev.eventType}
                          <p className="text-[10px] text-slate-500">
                            {new Date(ev.createdAt).toLocaleString('en-IN')}
                          </p>
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">
                          {ev.entityType}: <span className="font-mono">{ev.entityId}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              ev.status === 'delivered'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : ev.status === 'failed' || ev.status === 'dead_letter'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">
                          {ev.attempts} / {ev.maxAttempts}
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-400 max-w-xs truncate">
                          {ev.lastError || (ev.lastHttpStatus ? `HTTP ${ev.lastHttpStatus}` : 'Queued')}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {canDispatch && ev.status !== 'delivered' && (
                            <button
                              type="button"
                              onClick={() => handleRetryEvent(ev.eventId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Retry
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Execution History */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800">
              <h3 className="text-sm font-semibold text-white">
                Recent Execution & Callback Log ({executions.length})
              </h3>
            </div>
            {executions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No execution attempts recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70 text-xs">
                {executions.slice(0, 25).map((ex) => (
                  <div key={ex.executionId} className="p-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ex.status === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-white truncate">
                          {ex.workflowName} ({ex.direction})
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {ex.error || ex.responseSummary || ex.requestSummary || ex.eventType}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {new Date(ex.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
