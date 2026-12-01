'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, AlertTriangle, RefreshCw, Plug } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch } from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'

interface IntegrationItem {
  id: string
  name: string
  category: string
  configured: boolean
  status: string
  detail: string
}

export default function SuperAdminIntegrationsPage() {
  const [items, setItems] = useState<IntegrationItem[]>([])
  const [loading, setLoading] = useState(true)

  const loadIntegrations = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/system')
      const json = await res.json()
      if (res.ok && json.success) {
        setItems(json.data.integrations || [])
      } else {
        toast.error(json.error || 'Failed to load integrations status.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadIntegrations()
  }, [loadIntegrations])

  return (
    <SuperAdminLayout
      title="Integrations"
      subtitle="Verified live status of external services and communication channels"
      requiredPermission="integrations:read"
      headerActions={
        <button
          type="button"
          onClick={loadIntegrations}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          Checking server integration status...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                    <Plug className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">{item.name}</h2>
                    <p className="text-[11px] text-slate-500">{item.category}</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                    item.configured
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {item.configured ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  <span>{item.status}</span>
                </span>
              </div>
              <p className="text-slate-300 leading-relaxed">{item.detail}</p>
              {item.id === 'n8n' && (
                <Link
                  href="/super-admin/automations"
                  className="inline-block text-amber-300 hover:underline no-underline font-medium"
                >
                  Open n8n Automation Centre →
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </SuperAdminLayout>
  )
}
