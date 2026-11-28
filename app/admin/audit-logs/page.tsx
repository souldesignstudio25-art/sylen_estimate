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
        <div className="bg-white border border-[#e5e2da] p-4 rounded-lg shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#57594f]">
            <History className="w-4 h-4 text-[#8b7659]" />
            <span>Immutable system audit log preserved in Cloud Firestore</span>
          </div>

          <button
            type="button"
            onClick={() => {
              fetchLogs()
              toast.info('Audit trail refreshed')
            }}
            className="btn-admin-secondary p-2 rounded transition"
            title="Refresh audit log entries"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-white border border-[#e5e2da] rounded-lg shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-[#77786e] space-y-3">
              <div className="w-6 h-6 border-2 border-[#343a30] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs uppercase tracking-wider">Loading audit logs...</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-xs text-rose-700 bg-rose-50 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#88877d]">
              No audit logs recorded yet. Administrative modifications and actions will automatically generate immutable entries.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fbfaf7] text-[#77786e] uppercase tracking-wider border-b border-[#e5e2da]">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Admin Email</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target Entity</th>
                    <th className="py-3 px-4">Document ID</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f7f5f0]">
                  {logs.map((log, idx) => (
                    <tr key={log.id || idx} className="hover:bg-[#fbfaf7] transition">
                      <td className="py-3 px-4 text-[#88877d] whitespace-nowrap font-mono text-[11px]">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#242821]">{log.adminEmail}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono px-2 py-0.5 rounded text-[10px] font-semibold bg-[#f1efe8] text-[#343a30]">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 capitalize text-[#57594f]">{log.collectionName}</td>
                      <td className="py-3 px-4 text-[#88877d] font-mono text-[11px] truncate max-w-[120px]">
                        {log.documentId}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectLog(log)}
                          className="btn-admin-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition"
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white border border-[#e5e2da] rounded-lg shadow-xl w-full max-w-lg p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e5e2da]">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8b7659] font-semibold">
                    Audit Entry
                  </span>
                  <h3 className="font-mono text-sm text-[#242821]">{inspectLog.action}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  className="p-1 text-[#88877d] hover:text-[#242821]"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-[#88877d] block text-[10px]">Actor:</span>
                  <span className="font-medium text-[#242821]">{inspectLog.adminEmail}</span> ({inspectLog.adminUid})
                </div>

                {inspectLog.previousData && (
                  <div>
                    <span className="text-[#88877d] block text-[10px] uppercase font-semibold mb-1">
                      Previous State:
                    </span>
                    <pre className="p-2.5 bg-[#fbfaf7] border border-[#e5e2da] rounded font-mono text-[11px] text-[#57594f] overflow-x-auto max-h-36">
                      {JSON.stringify(inspectLog.previousData, null, 2)}
                    </pre>
                  </div>
                )}

                {inspectLog.updatedData && (
                  <div>
                    <span className="text-[#88877d] block text-[10px] uppercase font-semibold mb-1">
                      Updated State:
                    </span>
                    <pre className="p-2.5 bg-[#fbfaf7] border border-[#e5e2da] rounded font-mono text-[11px] text-[#242821] overflow-x-auto max-h-36">
                      {JSON.stringify(inspectLog.updatedData, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#e5e2da] flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  className="btn-admin-secondary px-4 py-1.5 rounded text-xs font-semibold transition"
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
