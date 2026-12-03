'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  SlidersHorizontal,
  Save,
  Building2,
  ChevronLeft,
  Layers,
  CheckCircle2,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { AppSettings } from '@/types'
import type { ExteriorServiceType } from '@/types/exterior'

export default function AdminExteriorSettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [defaultService, setDefaultService] = useState<ExteriorServiceType>('construction-cost')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    async function loadSettings() {
      try {
        const token = await getAdminIdToken()
        if (!token) return

        const res = await fetch('/api/admin/settings', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const payload = await res.json()
        if (payload.success && payload.data) {
          setSettings(payload.data)
        }
      } catch (err) {
        console.error(err)
        toast.error('Load Error', { description: 'Could not load application settings.' })
      } finally {
        setLoading(false)
      }
    }
    loadSettings()
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const toastId = toast.loading('Saving architecture settings...')

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...settings,
          exteriorDefaults: {
            defaultService,
          },
        }),
      })

      const payload = await res.json()
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Failed to save settings.')

      toast.success('Settings Saved', {
        id: toastId,
        description: 'Architecture defaults updated successfully.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout
      title="Architecture Estimator Settings"
      subtitle="Configure initial defaults, service progression parameters, and calculation defaults for architecture"
    >
      <div className="space-y-6 max-w-3xl">
        {/* Back Link */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/exterior"
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Architecture Dashboard</span>
          </Link>
        </div>

        {/* Settings Card */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-center gap-3 pb-5 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-800 flex items-center justify-center border border-sky-200">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-sans">
                Architecture Defaults
              </h2>
              <p className="text-xs text-slate-500">
                These settings configure the default experience when customers enter the Architecture estimator.
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Recommended Service
              </label>
              <select
                value={defaultService}
                onChange={(e) => setDefaultService(e.target.value as ExteriorServiceType)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
              >
                <option value="construction-cost">2. Construction Cost (Most Popular · With Full Design)</option>
                <option value="customization-rooms">1. Customization Cost (To Find Sq.Ft · Space Planning)</option>
                <option value="design-cost">3. Design Cost (Pure Architectural Consultancy)</option>
              </select>
              <span className="block text-[11px] text-slate-400 mt-1">
                Default service highlighted on Step 2 of the customer journey.
              </span>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs uppercase tracking-wider shadow-sm transition inline-flex items-center gap-2"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Architecture Settings'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminLayout>
  )
}
