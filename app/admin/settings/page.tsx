'use client'

import React, { useState, useEffect } from 'react'
import { Settings, Save, AlertCircle, CheckCircle2, MessageSquare, Mail, Globe, DollarSign } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import { DEFAULT_STUDIO_WHATSAPP_NUMBER } from '@/lib/utils/phone'
import type { AppSettings } from '@/types'

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AppSettings>({
    studioName: 'SYLEN DESIGNS',
    whatsappNumber: DEFAULT_STUDIO_WHATSAPP_NUMBER,
    officialEmail: 'sylen@sdesign.co.in',
    defaultCurrency: 'INR',
    defaultCountry: 'India',
    defaultCountryCode: '+91',
    estimatorEnabled: true,
    updatedAt: new Date().toISOString(),
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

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
        setError('Failed to load application settings.')
      } finally {
        setLoading(false)
      }
    }
    loadSettings()
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    const toastId = toast.loading('Saving application settings...')

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      })
      const payload = await res.json()
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Failed to save settings.')

      const successMsg = 'Application settings updated successfully.'
      setSuccess(successMsg)
      toast.dismiss(toastId)
      toast.success('Settings Saved', {
        description: 'Studio contact parameters and estimator defaults updated.',
      })
      setSettings(payload.data)
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Save failed.'
      setError(errMsg)
      toast.dismiss(toastId)
      toast.error('Save Failed', { description: errMsg })
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout
      title="Application Settings"
      subtitle="Configure studio business contact channels, official messaging parameters and SYLEN ENQUIRIES defaults"
    >
      <div className="max-w-2xl bg-white border border-slate-200/80 rounded-xl shadow-xs p-6 space-y-6">
        <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-sans font-bold text-base text-slate-900">Studio &amp; Platform Configuration</h3>
            <p className="text-xs text-slate-500">
              Changes take effect across the customer-facing SYLEN ENQUIRIES estimator immediately.
            </p>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 p-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center text-xs text-slate-400">
            Loading settings...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                Official Studio Practice Name
              </label>
              <input
                type="text"
                required
                value={settings.studioName}
                onChange={(e) => setSettings({ ...settings, studioName: e.target.value })}
                className="w-full h-10 px-3 bg-slate-50/70 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#25D366]" />
                <span>Official WhatsApp Business Number (Digits with Country Code)</span>
              </label>
              <input
                type="text"
                required
                value={settings.whatsappNumber}
                onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                placeholder="e.g. 919447919573"
                className="w-full h-10 px-3 bg-slate-50/70 border border-slate-200 rounded-lg text-sm font-mono text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Used to generate prefilled WhatsApp messages for customer estimate enquiries.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-600" />
                <span>Official Business Enquiry Email</span>
              </label>
              <input
                type="email"
                required
                value={settings.officialEmail}
                onChange={(e) => setSettings({ ...settings, officialEmail: e.target.value })}
                placeholder="sylen@sdesign.co.in"
                className="w-full h-10 px-3 bg-slate-50/70 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Destination email for customer prefilled estimate notifications.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                  <span>Default Currency</span>
                </label>
                <input
                  type="text"
                  required
                  value={settings.defaultCurrency}
                  onChange={(e) => setSettings({ ...settings, defaultCurrency: e.target.value })}
                  className="w-full h-10 px-3 bg-slate-50/70 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>Default Country</span>
                </label>
                <input
                  type="text"
                  required
                  value={settings.defaultCountry}
                  onChange={(e) => setSettings({ ...settings, defaultCountry: e.target.value })}
                  className="w-full h-10 px-3 bg-slate-50/70 border border-slate-200 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.estimatorEnabled}
                  onChange={(e) => setSettings({ ...settings, estimatorEnabled: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span className="font-semibold text-slate-900">Public SYLEN ENQUIRIES Estimator Active</span>
              </label>
              <p className="text-[11px] text-slate-500 ml-6 mt-0.5">
                Disable this if the architectural studio is at full client capacity and pausing new automatic estimates.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition shadow-xs disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Application Settings'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  )
}
