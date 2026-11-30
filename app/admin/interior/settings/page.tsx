'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Sliders,
  Save,
  CheckCircle2,
  AlertCircle,
  Home,
  ChevronLeft,
  DollarSign,
  Layers,
  Sparkles,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { AppSettings, FinishLevel, ProjectType, PropertyType } from '@/types'
import { PROPERTY_TYPES, PROJECT_TYPES, PROJECT_TYPE_LABELS, FINISH_LEVELS, FINISH_LEVEL_LABELS } from '@/lib/pricing/engine'

export default function AdminInteriorSettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [defaultProperty, setDefaultProperty] = useState<PropertyType>('2 BHK')
  const [defaultScope, setDefaultScope] = useState<ProjectType>('whole-renovation')
  const [defaultFinish, setDefaultFinish] = useState<FinishLevel>('premium')
  const [customSpacesAllowed, setCustomSpacesAllowed] = useState(true)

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
    const toastId = toast.loading('Saving interior estimator settings...')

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
          interiorDefaults: {
            defaultProperty,
            defaultScope,
            defaultFinish,
            customSpacesAllowed,
          },
        }),
      })

      const payload = await res.json()
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Failed to save settings.')

      toast.success('Settings Saved', {
        id: toastId,
        description: 'Interior defaults updated successfully.',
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
      title="Interior Estimator Settings"
      subtitle="Configure initial defaults, space selection behaviors, and questionnaire presets for interior projects"
    >
      <div className="space-y-6 max-w-3xl">
        {/* Back Link */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/interior"
            className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Interior Dashboard</span>
          </Link>
        </div>

        {/* Settings Card */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-center gap-3 pb-5 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center border border-amber-200">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-sans">
                Interior Experience Defaults
              </h2>
              <p className="text-xs text-slate-500">
                These settings determine default selections when customers start the Interior estimator.
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Property Selection
              </label>
              <select
                value={defaultProperty}
                onChange={(e) => setDefaultProperty(e.target.value as PropertyType)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
              >
                {PROPERTY_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-400 mt-1">
                Pre-selected property card when visiting Step 2 (Space Type).
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Project Scope
              </label>
              <select
                value={defaultScope}
                onChange={(e) => setDefaultScope(e.target.value as ProjectType)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
              >
                {PROJECT_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {PROJECT_TYPE_LABELS[pt]}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-400 mt-1">
                Pre-selected project scope on Step 3.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Finish Tier
              </label>
              <select
                value={defaultFinish}
                onChange={(e) => setDefaultFinish(e.target.value as FinishLevel)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
              >
                {FINISH_LEVELS.map((fl) => (
                  <option key={fl} value={fl}>
                    {FINISH_LEVEL_LABELS[fl]}
                  </option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-400 mt-1">
                Default highlighted finish tier on Step 4.
              </span>
            </div>

            <div className="pt-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="custom-spaces-toggle"
                  checked={customSpacesAllowed}
                  onChange={(e) => setCustomSpacesAllowed(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <label htmlFor="custom-spaces-toggle" className="text-xs font-semibold text-slate-700 cursor-pointer">
                  Allow Custom Space Selection Mode
                </label>
              </div>
              <span className="block text-[11px] text-slate-400 ml-5 mt-0.5">
                Enables the &quot;Customize (13 Spaces)&quot; pill tab on the property type questionnaire screen.
              </span>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 font-bold text-xs uppercase tracking-wider shadow-sm transition inline-flex items-center gap-2"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Interior Defaults'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminLayout>
  )
}
