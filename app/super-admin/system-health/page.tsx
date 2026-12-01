'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Activity, Database, Lock, RefreshCw, AlertTriangle } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch } from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'

interface HealthPayload {
  firestoreHealthy: boolean
  firestoreLatencyMs: number | null
  authHealthy: boolean
  bootstrapSecretConfigured: boolean
  sessionSecretConfigured: boolean
  failedOutboxCount: number
  collectionCounts: Record<string, number>
  runtimeTimestamp: string
  nodeVersion: string
}

export default function SuperAdminSystemHealthPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null)
  const [loading, setLoading] = useState(true)

  const loadHealth = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/system')
      const json = await res.json()
      if (res.ok && json.success) {
        setHealth(json.data.health)
      } else {
        toast.error(json.error || 'Failed to probe system health.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHealth()
  }, [loadHealth])

  return (
    <SuperAdminLayout
      title="System Health"
      subtitle="Live server-side Firestore connectivity, collection counts, and security posture"
      requiredPermission="system_health:read"
      headerActions={
        <button
          type="button"
          onClick={loadHealth}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Run Probe</span>
        </button>
      }
    >
      {loading || !health ? (
        <div className="p-12 text-center text-xs text-slate-400">
          Probing server health diagnostics...
        </div>
      ) : (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>Cloud Firestore</span>
                <Database className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-lg font-bold text-white">
                {health.firestoreHealthy ? 'Connected' : 'Error'}
              </p>
              <p className="text-slate-500">
                {health.firestoreLatencyMs != null
                  ? `Probe latency: ${health.firestoreLatencyMs} ms`
                  : 'Latency unavailable'}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>Firebase Admin Auth</span>
                <Lock className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-lg font-bold text-white">
                {health.authHealthy ? 'Operational' : 'Unavailable'}
              </p>
              <p className="text-slate-500">Node runtime {health.nodeVersion}</p>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>Session Isolation</span>
                <Activity className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-lg font-bold text-white">
                {health.sessionSecretConfigured ? 'Dedicated Key' : 'Derived Key'}
              </p>
              <p className="text-slate-500">Normal Admin PIN rejected (403)</p>
            </div>

            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>Outbox Failed / Dead</span>
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-lg font-bold text-white">{health.failedOutboxCount}</p>
              <p className="text-slate-500">Events needing attention</p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">Firestore Collection Counts</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {Object.entries(health.collectionCounts).map(([name, count]) => (
                <div
                  key={name}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1"
                >
                  <p className="font-mono text-[11px] text-slate-400 truncate">{name}</p>
                  <p className="text-xl font-bold text-white">{count}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              Last server check: {new Date(health.runtimeTimestamp).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  )
}
