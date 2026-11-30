'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  Tags,
  Plus,
  Sparkles,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  X,
  Layers,
  Power,
  ShieldAlert,
  ArrowRight,
  Filter,
  Home,
  ChevronLeft,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type {
  FinishLevel,
  PricingConfiguration,
  ProjectType,
  PropertyType,
} from '@/types'
import {
  FINISH_LEVEL_LABELS,
  FINISH_LEVELS,
  PROJECT_TYPE_LABELS,
  PROJECT_TYPES,
  PROPERTY_TYPES,
  type PricingCombinationMeta,
  type PricingCompletenessStats,
} from '@/lib/pricing/engine'

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Cr`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export default function AdminInteriorPricingPage() {
  const [interiorConfigs, setInteriorConfigs] = useState<PricingConfiguration[]>([])
  const [interiorCompleteness, setInteriorCompleteness] = useState<PricingCompletenessStats | null>(null)
  const [interiorLoading, setInteriorLoading] = useState(true)

  // Filters
  const [propertyFilter, setPropertyFilter] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [finishFilter, setFinishFilter] = useState('')
  const [interiorViewFilter, setInteriorViewFilter] = useState<'all' | 'active' | 'inactive' | 'missing'>('all')

  // Modal
  const [isInteriorModalOpen, setIsInteriorModalOpen] = useState(false)
  const [editingInteriorConfig, setEditingInteriorConfig] = useState<PricingConfiguration | null>(null)
  const [interiorFormData, setInteriorFormData] = useState({
    propertyType: '2 BHK' as PropertyType,
    projectType: 'whole-renovation' as ProjectType,
    finishLevel: 'premium' as FinishLevel,
    minPrice: 1000000,
    maxPrice: 1400000,
    currency: 'INR',
    isActive: false,
  })

  // Fetch Interior Configurations
  const fetchInteriorConfigs = useCallback(async () => {
    setInteriorLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const params = new URLSearchParams()
      if (propertyFilter) params.set('propertyType', propertyFilter)
      if (projectFilter) params.set('projectType', projectFilter)
      if (finishFilter) params.set('finishLevel', finishFilter)

      const res = await fetch(`/api/admin/pricing?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()

      if (payload.success && Array.isArray(payload.data)) {
        setInteriorConfigs(payload.data)
        if (payload.completeness) {
          setInteriorCompleteness(payload.completeness)
        }
      } else {
        toast.error('Failed to load interior pricing', { description: payload.error })
      }
    } catch (err) {
      console.error(err)
      toast.error('Connection error fetching interior pricing')
    } finally {
      setInteriorLoading(false)
    }
  }, [propertyFilter, projectFilter, finishFilter])

  useEffect(() => {
    fetchInteriorConfigs()
  }, [fetchInteriorConfigs])

  // Handlers
  function openCreateInteriorModal(preset?: Partial<typeof interiorFormData>) {
    setEditingInteriorConfig(null)
    setInteriorFormData({
      propertyType: preset?.propertyType || '2 BHK',
      projectType: preset?.projectType || 'whole-renovation',
      finishLevel: preset?.finishLevel || 'premium',
      minPrice: preset?.minPrice || 1000000,
      maxPrice: preset?.maxPrice || 1400000,
      currency: 'INR',
      isActive: false,
    })
    setIsInteriorModalOpen(true)
  }

  function openEditInteriorModal(cfg: PricingConfiguration) {
    setEditingInteriorConfig(cfg)
    setInteriorFormData({
      propertyType: cfg.propertyType,
      projectType: cfg.projectType,
      finishLevel: cfg.finishLevel,
      minPrice: cfg.minPrice,
      maxPrice: cfg.maxPrice,
      currency: cfg.currency || 'INR',
      isActive: cfg.isActive,
    })
    setIsInteriorModalOpen(true)
  }

  async function handleToggleInteriorActive(cfg: PricingConfiguration) {
    if (!cfg.id) return
    const newStatus = !cfg.isActive
    const toastId = toast.loading(newStatus ? 'Activating combination...' : 'Deactivating...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/pricing/${cfg.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isActive: newStatus }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Toggle failed.')
      toast.success(newStatus ? 'Activated' : 'Deactivated', {
        id: toastId,
        description: `${cfg.propertyType} (${cfg.finishLevel}) set to ${newStatus ? 'Active' : 'Inactive'}.`,
      })
      fetchInteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Toggle failed'
      toast.error('Update Failed', { id: toastId, description: msg })
    }
  }

  async function handleSubmitInteriorConfig(e: React.FormEvent) {
    e.preventDefault()
    if (interiorFormData.minPrice > interiorFormData.maxPrice) {
      toast.warning('Invalid Price Range', { description: 'Minimum cannot exceed maximum.' })
      return
    }

    const isEdit = Boolean(editingInteriorConfig?.id)
    const toastId = toast.loading(isEdit ? 'Updating interior pricing...' : 'Creating configuration...')

    try {
      const token = await getAdminIdToken()
      const endpoint = isEdit ? `/api/admin/pricing/${editingInteriorConfig!.id}` : '/api/admin/pricing'
      const method = isEdit ? 'PUT' : 'POST'

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(interiorFormData),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Operation failed.')

      setIsInteriorModalOpen(false)
      toast.success('Configuration Saved', {
        id: toastId,
        description: `${interiorFormData.propertyType} (${interiorFormData.finishLevel}) updated.`,
      })
      fetchInteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    }
  }

  async function handleDeleteInterior(cfg: PricingConfiguration) {
    if (!cfg.id || !confirm(`Delete interior configuration for ${cfg.propertyType} (${cfg.finishLevel})?`)) return
    const toastId = toast.loading('Deleting...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/pricing/${cfg.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed')
      toast.success('Deleted', { id: toastId, description: 'Interior configuration removed.' })
      fetchInteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed'
      toast.error('Delete Failed', { id: toastId, description: msg })
    }
  }

  async function handleBulkActivate() {
    if (!confirm('Activate all 36 Interior pricing combinations?')) return
    const toastId = toast.loading('Activating all interior combinations...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'activate_all' }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Bulk activation failed')
      toast.success('All Activated', { id: toastId, description: 'All 36 interior combinations are active.' })
      fetchInteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Activation failed'
      toast.error('Operation Failed', { id: toastId, description: msg })
    }
  }

  async function handleSeedDefaults() {
    if (!confirm('Sync default 36 Interior baseline pricing combinations?')) return
    const toastId = toast.loading('Syncing architectural pricing defaults...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'seed_defaults' }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Seed failed')
      toast.success('Sync Complete', { id: toastId, description: 'Default interior rates configured.' })
      fetchInteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed'
      toast.error('Sync Failed', { id: toastId, description: msg })
    }
  }

  // Filtered views
  const displayInteriorConfigs = interiorConfigs.filter((cfg) => {
    if (interiorViewFilter === 'active') return cfg.isActive
    if (interiorViewFilter === 'inactive') return !cfg.isActive
    return true
  })

  return (
    <AdminLayout
      title="Interior Pricing Matrix"
      subtitle="Manage all 36 residential pricing combinations across property size, project scope, and finish tier"
    >
      <div className="space-y-6 max-w-7xl">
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

        {/* Completeness Bar */}
        {interiorCompleteness && (
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                <h3 className="font-sans font-bold text-sm text-slate-900">
                  Matrix Health: {Math.round((interiorCompleteness.configured / interiorCompleteness.total) * 100)}% Complete
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {interiorCompleteness.active} of 36 combinations currently active and generating quotes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleBulkActivate}
                className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition inline-flex items-center gap-1.5"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Activate All (36)</span>
              </button>
              <button
                type="button"
                onClick={handleSeedDefaults}
                className="px-3.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200 transition inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restore Defaults</span>
              </button>
              <button
                type="button"
                onClick={() => openCreateInteriorModal()}
                className="px-3.5 py-1.5 text-xs font-bold bg-amber-400 hover:bg-amber-500 text-stone-950 rounded-lg shadow-xs transition inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Pricing Rule</span>
              </button>
            </div>
          </div>
        )}

        {/* Filters Toolbar */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={propertyFilter}
              onChange={(e) => setPropertyFilter(e.target.value)}
              className="py-1.5 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="">All Property Types</option>
              {PROPERTY_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>

            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="py-1.5 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="">All Scopes</option>
              {PROJECT_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {PROJECT_TYPE_LABELS[pt]}
                </option>
              ))}
            </select>

            <select
              value={finishFilter}
              onChange={(e) => setFinishFilter(e.target.value)}
              className="py-1.5 px-3 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="">All Finish Levels</option>
              {FINISH_LEVELS.map((fl) => (
                <option key={fl} value={fl}>
                  {FINISH_LEVEL_LABELS[fl]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            {(['all', 'active', 'inactive'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setInteriorViewFilter(mode)}
                className={`px-3 py-1 text-xs rounded-lg font-medium capitalize transition ${
                  interiorViewFilter === mode
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Pricing Combinations Table / Grid */}
        {interiorLoading ? (
          <div className="py-20 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
            <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2" />
            <span className="text-xs uppercase tracking-wider font-semibold">Loading 36 pricing configurations...</span>
          </div>
        ) : displayInteriorConfigs.length === 0 ? (
          <div className="py-16 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
            <p className="text-sm font-semibold">No interior pricing rules match the active filters.</p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Property Type</th>
                    <th className="py-3 px-4">Project Scope</th>
                    <th className="py-3 px-4">Finish Level</th>
                    <th className="py-3 px-4">Indicative Range (INR)</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {displayInteriorConfigs.map((cfg) => (
                    <tr key={cfg.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">{cfg.propertyType}</td>
                      <td className="py-3 px-4 text-slate-600">{PROJECT_TYPE_LABELS[cfg.projectType] || cfg.projectType}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            cfg.finishLevel === 'essential'
                              ? 'bg-slate-100 text-slate-700'
                              : cfg.finishLevel === 'premium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {FINISH_LEVEL_LABELS[cfg.finishLevel] || cfg.finishLevel}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {formatPriceINR(cfg.minPrice)} – {formatPriceINR(cfg.maxPrice)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleInteriorActive(cfg)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                            cfg.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {cfg.isActive ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <XCircle className="w-3 h-3 text-slate-400" />}
                          <span>{cfg.isActive ? 'Active' : 'Disabled'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditInteriorModal(cfg)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition"
                            title="Edit Pricing"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInterior(cfg)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition"
                            title="Delete Configuration"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Edit / Create Modal */}
        {isInteriorModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">
                  {editingInteriorConfig ? 'Edit Interior Pricing Rule' : 'New Interior Pricing Rule'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsInteriorModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitInteriorConfig} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Property Type</label>
                  <select
                    value={interiorFormData.propertyType}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, propertyType: e.target.value as PropertyType })}
                    disabled={Boolean(editingInteriorConfig)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
                  >
                    {PROPERTY_TYPES.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Project Scope</label>
                  <select
                    value={interiorFormData.projectType}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, projectType: e.target.value as ProjectType })}
                    disabled={Boolean(editingInteriorConfig)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
                  >
                    {PROJECT_TYPES.map((pt) => (
                      <option key={pt} value={pt}>
                        {PROJECT_TYPE_LABELS[pt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Finish Level</label>
                  <select
                    value={interiorFormData.finishLevel}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, finishLevel: e.target.value as FinishLevel })}
                    disabled={Boolean(editingInteriorConfig)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-medium"
                  >
                    {FINISH_LEVELS.map((fl) => (
                      <option key={fl} value={fl}>
                        {FINISH_LEVEL_LABELS[fl]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Minimum Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="50000"
                      required
                      value={interiorFormData.minPrice}
                      onChange={(e) => setInteriorFormData({ ...interiorFormData, minPrice: parseInt(e.target.value) || 0 })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono font-bold"
                    />
                    <span className="block text-[10px] text-slate-400 mt-1">
                      = {formatPriceINR(interiorFormData.minPrice)}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Maximum Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="50000"
                      required
                      value={interiorFormData.maxPrice}
                      onChange={(e) => setInteriorFormData({ ...interiorFormData, maxPrice: parseInt(e.target.value) || 0 })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-mono font-bold"
                    />
                    <span className="block text-[10px] text-slate-400 mt-1">
                      = {formatPriceINR(interiorFormData.maxPrice)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="interior-pricing-active"
                    checked={interiorFormData.isActive}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, isActive: e.target.checked })}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="interior-pricing-active" className="text-xs font-medium text-slate-700 cursor-pointer">
                    Enable this pricing combination in estimator calculations
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsInteriorModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-bold text-stone-950 bg-amber-400 hover:bg-amber-500 rounded-lg shadow-xs transition"
                  >
                    Save Rule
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
