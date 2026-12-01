'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { SuperAdminSettings } from '@/types/super-admin'

export default function SuperAdminSettingsPage() {
  const { profile } = useSuperAdminAuth()
  const [settings, setSettings] = useState<SuperAdminSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/system')
      const json = await res.json()
      if (res.ok && json.success && json.data.settings) {
        setSettings(json.data.settings)
      } else {
        toast.error(json.error || 'Failed to load CRM settings.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!settings) return
    setSaving(true)
    try {
      const res = await superAdminFetch('/api/super-admin/system', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: settings.businessName,
          defaultResponseSlaHours: Number(settings.defaultResponseSlaHours),
          highValueThresholdInr: Number(settings.highValueThresholdInr),
          staleLeadDays: Number(settings.staleLeadDays),
          duplicateDetectionEnabled: settings.duplicateDetectionEnabled,
          n8nEnabled: settings.n8nEnabled,
        }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setSettings(json.data)
        toast.success('Super Admin settings saved')
      } else {
        toast.error(json.error || 'Failed to save settings.')
      }
    } finally {
      setSaving(false)
    }
  }

  const canManage = profile ? hasSuperAdminPermission(profile.role, 'settings:manage') : false

  return (
    <SuperAdminLayout
      title="Platform Settings"
      subtitle="Business SLA rules, high-value thresholds, duplicate detection, and automation toggles"
      requiredPermission="settings:read"
    >
      {loading || !settings ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading settings...</div>
      ) : (
        <form
          onSubmit={handleSave}
          className="max-w-2xl rounded-2xl bg-slate-900/90 border border-slate-800 p-6 space-y-4 text-xs"
        >
          <div>
            <label className="block text-slate-300 font-medium mb-1">Business Name</label>
            <input
              type="text"
              disabled={!canManage}
              value={settings.businessName}
              onChange={(e) => setSettings({ ...settings, businessName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1">
                First Response SLA (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={168}
                disabled={!canManage}
                value={settings.defaultResponseSlaHours}
                onChange={(e) =>
                  setSettings({ ...settings, defaultResponseSlaHours: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">
                High-Value Threshold (INR)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canManage}
                value={settings.highValueThresholdInr}
                onChange={(e) =>
                  setSettings({ ...settings, highValueThresholdInr: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">
                Stale Lead Alert (Days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                disabled={!canManage}
                value={settings.staleLeadDays}
                onChange={(e) =>
                  setSettings({ ...settings, staleLeadDays: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={settings.duplicateDetectionEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, duplicateDetectionEnabled: e.target.checked })
                }
              />
              <span>Enable automatic customer matching & soft duplicate candidate flagging</span>
            </label>
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={settings.n8nEnabled}
                onChange={(e) => setSettings({ ...settings, n8nEnabled: e.target.checked })}
              />
              <span>Enable server-side n8n webhook dispatching (when URL is configured)</span>
            </label>
          </div>

          {canManage && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          )}
        </form>
      )}
    </SuperAdminLayout>
  )
}
