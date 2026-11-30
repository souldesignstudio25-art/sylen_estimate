'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { History, ShieldAlert, RefreshCw, AlertCircle, FileText } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { AuditLog } from '@/types'

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [inspectLog, setInspectLog] = useState<AuditLog | null>(null)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const res = await fetch('/api/admin/audit-logs', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data) {
        setLogs(payload.data)
      } else {
        const msg = payload.error || 'Failed to retrieve audit logs.'
        setError(msg)
        toast.error('Audit Log Error', { description: msg })
      }
    } catch (err) {
      console.error(err)
      const msg = 'An error occurred while loading audit trail.'
      setError(msg)
      toast.error('Connection Error', { description: msg })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  return (
    <AdminLayout
      title="Audit Logs"
      subtitle="Immutable security trail of administrative actions, edits, status transitions and pricing updates"
    >
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <History className="w-4 h-4 text-slate-400" />
            <span>Immutable system audit log preserved in Cloud Firestore</span>
          </div>

          <button
            type="button"
            onClick={() => {
              fetchLogs()
              toast.info('Audit trail refreshed')
            }}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            title="Refresh audit log entries"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-400 space-y-3">
              <div className="w-5 h-5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs uppercase tracking-wider font-medium">Loading audit logs...</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              No audit logs recorded yet. Administrative modifications and actions will automatically generate immutable entries.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[11px] font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Admin Email</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target Entity</th>
                    <th className="py-3 px-4">Document ID</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log, idx) => (
                    <tr key={log.id || idx} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{log.adminEmail}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-600">{log.collectionName}</td>
                      <td className="py-3 px-4 text-slate-400 font-mono text-[11px] truncate max-w-[120px]">
                        {log.documentId}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectLog(log)}
                          className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inspect Modal */}
        {inspectLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
            <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-medium">
                    Audit Entry
                  </span>
                  <h3 className="font-mono text-sm font-semibold text-slate-900">{inspectLog.action}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Actor:</span>
                  <span className="font-medium text-slate-900">{inspectLog.adminEmail}</span> ({inspectLog.adminUid})
                </div>

                {inspectLog.previousData && (
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-semibold mb-1">
                      Previous State:
                    </span>
                    <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-600 overflow-x-auto max-h-36">
                      {JSON.stringify(inspectLog.previousData, null, 2)}
                    </pre>
                  </div>
                )}

                {inspectLog.updatedData && (
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-semibold mb-1">
                      Updated State:
                    </span>
                    <pre className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-900 overflow-x-auto max-h-36">
                      {JSON.stringify(inspectLog.updatedData, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
