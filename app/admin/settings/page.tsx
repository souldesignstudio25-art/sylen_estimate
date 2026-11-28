'use client'

import React, { useState, useEffect } from 'react'
import { Settings, Save, AlertCircle, CheckCircle2, MessageSquare, Mail, Globe, DollarSign } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { AppSettings } from '@/types'

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AppSettings>({
    studioName: 'SYLEN DESIGNS',
    whatsappNumber: '919876543210',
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
      subtitle="Configure studio business contact channels, official messaging parameters and estimator defaults"
    >
      <div className="max-w-2xl bg-white border border-[#e5e2da] rounded-lg shadow-sm p-6 space-y-6">
        <div className="flex items-center gap-2 pb-4 border-b border-[#e5e2da]">
          <Settings className="w-5 h-5 text-[#8b7659]" />
          <div>
            <h3 className="font-serif text-base text-[#242821]">Studio Configuration</h3>
            <p className="text-[11px] text-[#77786e]">
              Changes made here take effect across the customer estimator immediately without redeploying code.
            </p>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 p-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center text-xs text-[#77786e]">
            Loading settings...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5 text-xs">
            <div>
              <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1.5">
                Official Studio Name
              </label>
              <input
                type="text"
                required
                value={settings.studioName}
                onChange={(e) => setSettings({ ...settings, studioName: e.target.value })}
                className="w-full h-10 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-sm text-[#242821]"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1.5 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#25D366]" />
                <span>Official WhatsApp Business Number (Digits with Country Code)</span>
              </label>
              <input
                type="text"
                required
                value={settings.whatsappNumber}
                onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                placeholder="e.g. 919876543210"
                className="w-full h-10 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-sm font-mono text-[#242821]"
              />
              <p className="text-[10px] text-[#88877d] mt-1">
                Used to generate wa.me prefilled messages from customer estimates.
              </p>
            </div>

            <div>
              <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#8b7659]" />
                <span>Official Business Enquiry Email</span>
              </label>
              <input
                type="email"
                required
                value={settings.officialEmail}
                onChange={(e) => setSettings({ ...settings, officialEmail: e.target.value })}
                placeholder="sylen@sdesign.co.in"
                className="w-full h-10 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-sm text-[#242821]"
              />
              <p className="text-[10px] text-[#88877d] mt-1">
                Destination email for customer prefilled estimate messages.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1.5 flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-[#8b7659]" />
                  <span>Default Currency</span>
                </label>
                <input
                  type="text"
                  required
                  value={settings.defaultCurrency}
                  onChange={(e) => setSettings({ ...settings, defaultCurrency: e.target.value })}
                  className="w-full h-10 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-sm text-[#242821]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#8b7659]" />
                  <span>Default Country</span>
                </label>
                <input
                  type="text"
                  required
                  value={settings.defaultCountry}
                  onChange={(e) => setSettings({ ...settings, defaultCountry: e.target.value })}
                  className="w-full h-10 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-sm text-[#242821]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#e5e2da]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.estimatorEnabled}
                  onChange={(e) => setSettings({ ...settings, estimatorEnabled: e.target.checked })}
                  className="rounded border-[#e5e2da] text-[#343a30]"
                />
                <span className="font-medium text-[#242821]">Public Cost Estimator Active</span>
              </label>
              <p className="text-[10px] text-[#88877d] ml-5">
                Disable this if the studio is at full client capacity and pausing new automatic estimates.
              </p>
            </div>

            <div className="pt-4 border-t border-[#e5e2da] flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="btn-admin-primary inline-flex items-center gap-2 px-5 py-2.5 rounded text-xs font-semibold transition shadow-sm disabled:opacity-50"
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
