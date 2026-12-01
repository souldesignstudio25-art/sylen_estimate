'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { History, Search, RefreshCw } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch } from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'
import type { SuperAdminAuditEntry } from '@/types/super-admin'

export default function SuperAdminAuditLogsPage() {
  const [logs, setLogs] = useState<SuperAdminAuditEntry[]>([])
  const [scope, setScope] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ scope })
      if (search.trim()) qs.set('search', search.trim())
      const res = await superAdminFetch(`/api/super-admin/audit-logs?${qs.toString()}`)
      const json = await res.json()
      if (res.ok && json.success) {
        setLogs(json.data || [])
      } else {
        toast.error(json.error || 'Failed to load audit logs.')
      }
    } finally {
      setLoading(false)
    }
  }, [scope, search])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  return (
    <SuperAdminLayout
      title="Audit Logs"
      subtitle="Append-only immutable governance log across Super Admin and Operations events"
      requiredPermission="audit_logs:read"
      headerActions={
        <button
          type="button"
          onClick={loadLogs}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, actor email, collection, document ID..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          >
            <option value="all">All Platform Scopes</option>
            <option value="super_admin">Super Admin Platform</option>
            <option value="admin">Legacy Operations Admin</option>
          </select>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              Loading immutable audit trail...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <History className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">No matching audit log events.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 text-xs">
              {logs.map((entry) => (
                <div key={entry.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[11px] font-semibold">
                        {entry.action}
                      </span>
                      <span className="text-slate-300 font-medium">{entry.adminEmail}</span>
                      {entry.actorRole && (
                        <span className="text-[10px] text-slate-500">({entry.actorRole})</span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {new Date(entry.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Target: <span className="font-mono">{entry.collectionName}</span> /{' '}
                    <span className="font-mono">{entry.documentId}</span>
                    {entry.ipAddress ? ` · IP ${entry.ipAddress}` : ''}
                  </p>
                  {entry.updatedData && (
                    <pre className="mt-1 p-2 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-slate-300 overflow-x-auto">
                      {JSON.stringify(entry.updatedData)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SuperAdminLayout>
  )
}
