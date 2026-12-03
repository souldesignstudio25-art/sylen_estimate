'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  Layers,
  Ruler,
  Hammer,
  PenTool,
  Edit2,
  Check,
  X,
  RefreshCw,
  Building2,
  ChevronLeft,
  ArrowRight,
  ImageIcon,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { ExteriorServiceConfig, ExteriorServiceType } from '@/types/exterior'

export default function AdminExteriorServicesPage() {
  const [exteriorServices, setExteriorServices] = useState<ExteriorServiceConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [editingService, setEditingService] = useState<ExteriorServiceConfig | null>(null)
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false)
  const [isSavingService, setIsSavingService] = useState(false)

  const fetchServices = useCallback(async () => {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return
      const res = await fetch('/api/admin/exterior/services', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && Array.isArray(payload.data)) {
        setExteriorServices(payload.data)
      } else {
        throw new Error(payload.error || 'Failed to fetch services')
      }
    } catch (err: unknown) {
      console.error(err)
      toast.error('Network Error', { description: 'Could not load exterior services.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchServices()
  }, [fetchServices])

  function handleOpenEditService(service: ExteriorServiceConfig) {
    setEditingService({ ...service })
    setIsServiceModalOpen(true)
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault()
    if (!editingService) return
    setIsSavingService(true)
    const toastId = toast.loading(`Saving ${editingService.name}...`)

    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required.')

      const res = await fetch('/api/admin/exterior/services', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editingService),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update service.')

      toast.success('Service Updated', {
        id: toastId,
        description: `${editingService.name} configuration saved successfully.`,
      })

      setIsServiceModalOpen(false)
      await fetchServices()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setIsSavingService(false)
    }
  }

  async function handleToggleServiceStatus(service: ExteriorServiceConfig) {
    const newStatus = !service.isActive

    // Safety check: Don't allow disabling all three
    if (!newStatus) {
      const remainingActive = exteriorServices.filter((s) => s.id !== service.id && s.isActive)
      if (remainingActive.length === 0) {
        toast.warning('Action Blocked', {
          description: 'Cannot disable all three services. At least one Architecture service must remain active.',
        })
        return
      }
    }

    const toastId = toast.loading(`${newStatus ? 'Enabling' : 'Disabling'} ${service.name}...`)

    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required.')

      const res = await fetch('/api/admin/exterior/services', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...service,
          isActive: newStatus,
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to toggle service.')

      setExteriorServices((prev) =>
        prev.map((s) => (s.id === service.id ? { ...s, isActive: newStatus } : s))
      )

      toast.success(newStatus ? 'Service Enabled' : 'Service Disabled', {
        id: toastId,
        description: `${service.name} is now ${newStatus ? 'active' : 'disabled'} for customers.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Toggle failed'
      toast.error('Toggle Failed', { id: toastId, description: msg })
    }
  }

  return (
    <AdminLayout
      title="Architecture Services Catalog"
      subtitle="Manage the three core architecture services: names, subtitles, architectural scopes, ordering, and availability"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Back Link */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/exterior"
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Architecture Dashboard</span>
          </Link>
          <Link
            href="/admin/exterior/service-images"
            className="text-xs font-semibold text-pink-600 hover:text-pink-700 inline-flex items-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Manage Service Cover Images</span>
          </Link>
        </div>

        {/* Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-700">
              <Layers className="w-3.5 h-3.5" />
              <span>Three Main Architecture Services</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1">
              Active Architectural Services ({exteriorServices.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              These three services appear on Step 2 of the customer Architecture Estimator as cards styled after Interior finish levels.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchServices}
            disabled={loading}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer self-start md:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Services Cards Grid */}
        {loading ? (
          <div className="py-20 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
            <RefreshCw className="w-6 h-6 animate-spin text-sky-500 mx-auto mb-2" />
            <span className="text-xs uppercase tracking-wider font-semibold">Loading exterior services...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {exteriorServices.map((service, idx) => {
              const IconComponent =
                service.id === 'customization-rooms'
                  ? Ruler
                  : service.id === 'construction-cost'
                  ? Hammer
                  : PenTool

              const serviceDeepLink =
                service.id === 'customization-rooms'
                  ? '/admin/exterior/customization'
                  : service.id === 'construction-cost'
                  ? '/admin/exterior/construction'
                  : '/admin/exterior/design'

              return (
                <div
                  key={service.id}
                  className={`bg-white border rounded-2xl p-6 flex flex-col justify-between shadow-xs transition-all duration-200 ${
                    service.isActive
                      ? 'border-slate-200 hover:border-sky-300 hover:shadow-md'
                      : 'border-slate-200/60 bg-slate-50/50 opacity-70'
                  }`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-800">
                          <IconComponent className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 font-mono">
                            0{idx + 1}
                          </span>
                          <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/60">
                            {service.badge || 'Service'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleServiceStatus(service)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer ${
                          service.isActive
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                        }`}
                      >
                        {service.isActive ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                        <span>{service.isActive ? 'Active' : 'Disabled'}</span>
                      </button>
                    </div>

                    {service.subtitle && (
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        {service.subtitle}
                      </div>
                    )}

                    <h3 className="text-lg font-bold text-slate-900 tracking-tight">{service.name}</h3>

                    <div className="mt-1 font-mono text-[10px] text-slate-400">
                      ID: <span className="font-semibold text-slate-600">{service.id}</span>
                    </div>

                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">{service.description}</p>
                  </div>

                  {/* Footer */}
                  <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">
                        Display Order: <strong className="text-slate-700 font-mono">{service.displayOrder}</strong>
                      </span>

                      <button
                        type="button"
                        onClick={() => handleOpenEditService(service)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit Text</span>
                      </button>
                    </div>

                    <Link
                      href={serviceDeepLink}
                      className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <span>Configure Pricing &amp; Rules</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Modal: Edit Service */}
        {isServiceModalOpen && editingService && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Edit Architecture Service</h3>
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveService} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Display Name</label>
                  <input
                    type="text"
                    required
                    value={editingService.name}
                    onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-sky-500 font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Internal Service ID</label>
                    <input
                      type="text"
                      disabled
                      value={editingService.id}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-100 font-mono text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Display Order</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      required
                      value={editingService.displayOrder}
                      onChange={(e) =>
                        setEditingService({ ...editingService, displayOrder: parseInt(e.target.value) || 1 })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle / Architectural Scope</label>
                  <input
                    type="text"
                    value={editingService.subtitle || ''}
                    onChange={(e) => setEditingService({ ...editingService, subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={editingService.description}
                    onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-sky-500 resize-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="service-active-toggle"
                    checked={editingService.isActive}
                    onChange={(e) => setEditingService({ ...editingService, isActive: e.target.checked })}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <label htmlFor="service-active-toggle" className="text-xs font-medium text-slate-700 cursor-pointer">
                    Enable this service in the customer Architecture estimator
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsServiceModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingService}
                    className="px-4 py-1.5 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-lg shadow-xs transition"
                  >
                    {isSavingService ? 'Saving...' : 'Save Service'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
