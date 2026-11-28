'use client'

import React, { useState, useEffect, useCallback } from 'react'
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
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { FinishLevel, PricingConfiguration, ProjectType, PropertyType } from '@/types'
import type { PricingCombinationMeta, PricingCompletenessStats } from '@/lib/pricing/engine'

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Cr`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export default function AdminPricingPage() {
  const [configs, setConfigs] = useState<PricingConfiguration[]>([])
  const [completeness, setCompleteness] = useState<PricingCompletenessStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  // Filters
  const [propertyFilter, setPropertyFilter] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [finishFilter, setFinishFilter] = useState('')
  const [viewFilter, setViewFilter] = useState<'all' | 'active' | 'inactive' | 'missing'>('all')

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingConfig, setEditingConfig] = useState<PricingConfiguration | null>(null)
  const [formData, setFormData] = useState({
    propertyType: '2 BHK' as PropertyType,
    projectType: 'whole-renovation' as ProjectType,
    finishLevel: 'premium' as FinishLevel,
    minPrice: 1000000,
    maxPrice: 1400000,
    currency: 'INR',
    isActive: false, // Default to inactive draft
  })

  // Bulk Confirmation Modal State
  const [bulkConfirmModal, setBulkConfirmModal] = useState<{
    open: boolean
    action: 'bulk_activate' | 'bulk_deactivate' | 'create_36_drafts'
    title: string
    description: string
  }>({
    open: false,
    action: 'bulk_activate',
    title: '',
    description: '',
  })

  const fetchConfigs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const params = new URLSearchParams()
      if (propertyFilter) params.set('propertyType', propertyFilter)
      if (projectFilter) params.set('projectType', projectFilter)
      if (finishFilter) params.set('finishLevel', finishFilter)
      if (viewFilter === 'active') params.set('status', 'active')
      if (viewFilter === 'inactive') params.set('status', 'inactive')

      const res = await fetch(`/api/admin/pricing?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data) {
        setConfigs(payload.data)
        if (payload.completeness) {
          setCompleteness(payload.completeness)
        }
      } else {
        const msg = payload.error || 'Failed to fetch pricing configurations.'
        setError(msg)
        toast.error('Pricing Error', { description: msg })
      }
    } catch (err) {
      console.error(err)
      const msg = 'An error occurred while loading pricing matrix.'
      setError(msg)
      toast.error('Connection Error', { description: msg })
    } finally {
      setLoading(false)
    }
  }, [propertyFilter, projectFilter, finishFilter, viewFilter])

  useEffect(() => {
    fetchConfigs()
  }, [fetchConfigs])

  function openCreateModal(preset?: Partial<typeof formData>) {
    setEditingConfig(null)
    setFormData({
      propertyType: preset?.propertyType || '2 BHK',
      projectType: preset?.projectType || 'whole-renovation',
      finishLevel: preset?.finishLevel || 'premium',
      minPrice: preset?.minPrice || 1000000,
      maxPrice: preset?.maxPrice || 1400000,
      currency: 'INR',
      isActive: false, // New configurations start as Inactive Drafts
    })
    setIsModalOpen(true)
  }

  function openEditModal(cfg: PricingConfiguration) {
    setEditingConfig(cfg)
    setFormData({
      propertyType: cfg.propertyType,
      projectType: cfg.projectType,
      finishLevel: cfg.finishLevel,
      minPrice: cfg.minPrice,
      maxPrice: cfg.maxPrice,
      currency: cfg.currency || 'INR',
      isActive: cfg.isActive,
    })
    setIsModalOpen(true)
  }

  async function handleToggleActive(cfg: PricingConfiguration) {
    if (!cfg.id) return
    const newStatus = !cfg.isActive
    const toastId = toast.loading(newStatus ? 'Activating pricing combination...' : 'Deactivating pricing combination...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/pricing/${cfg.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: newStatus }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Toggle failed.')
      toast.dismiss(toastId)
      toast.success(newStatus ? 'Configuration Activated' : 'Configuration Deactivated', {
        description: `${cfg.propertyType} (${cfg.finishLevel}) marked as ${newStatus ? 'Active' : 'Inactive Draft'}.`,
      })
      fetchConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Toggle failed.'
      toast.dismiss(toastId)
      toast.error('Status Update Failed', { description: msg })
    }
  }

  async function handleSubmitConfig(e: React.FormEvent) {
    e.preventDefault()
    if (formData.minPrice > formData.maxPrice) {
      toast.warning('Invalid Price Range', {
        description: 'Minimum price cannot be greater than maximum price.',
      })
      return
    }

    const isEdit = Boolean(editingConfig && editingConfig.id)
    const toastId = toast.loading(isEdit ? 'Updating pricing configuration...' : 'Creating pricing configuration...')

    try {
      const token = await getAdminIdToken()
      if (editingConfig && editingConfig.id) {
        // Update existing
        const res = await fetch(`/api/admin/pricing/${editingConfig.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(formData),
        })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Update failed.')
      } else {
        // Create new
        const res = await fetch('/api/admin/pricing', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(formData),
        })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Creation failed.')
      }

      setIsModalOpen(false)
      toast.dismiss(toastId)
      toast.success('Configuration Saved', {
        description: `${formData.propertyType} (${formData.finishLevel}) pricing saved successfully.`,
      })
      fetchConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Operation failed.'
      toast.dismiss(toastId)
      toast.error('Save Failed', { description: msg })
    }
  }

  async function handleDelete(cfg: PricingConfiguration) {
    if (!cfg.id) return
    if (!confirm(`Delete pricing for ${cfg.propertyType} (${cfg.projectType}, ${cfg.finishLevel})?`)) return

    const toastId = toast.loading('Deleting pricing configuration...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/pricing/${cfg.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed.')
      toast.dismiss(toastId)
      toast.success('Configuration Deleted', {
        description: `Pricing rule for ${cfg.propertyType} removed.`,
      })
      fetchConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed.'
      toast.dismiss(toastId)
      toast.error('Deletion Failed', { description: msg })
    }
  }

  async function handleExecuteBulkAction() {
    const toastId = toast.loading('Executing bulk pricing action...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/pricing', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: bulkConfirmModal.action,
          confirm: true,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Bulk operation failed.')
      setBulkConfirmModal({ ...bulkConfirmModal, open: false })
      toast.dismiss(toastId)
      toast.success('Bulk Action Completed', {
        description: data.message || 'Operation executed successfully.',
      })
      fetchConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Operation failed.'
      toast.dismiss(toastId)
      toast.error('Bulk Action Failed', { description: msg })
    }
  }

  return (
    <AdminLayout
      title="Pricing Management"
      subtitle="Exhaustive 36-combination dynamic estimation matrix, benchmark curations and live status"
    >
      <div className="space-y-6">
        {/* Success Alert */}
        {actionSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md flex items-center justify-between font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{actionSuccess}</span>
            </div>
            <button type="button" onClick={() => setActionSuccess('')} className="text-emerald-700 hover:text-emerald-900">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 36-COMBINATION COMPLETENESS HEADER (Live Indicator) */}
        <div className="bg-white border border-[#dcd7cb] rounded-lg p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-widest font-bold text-[#6e5c43]">
                  Pricing Configuration Completeness
                </span>
                {completeness?.isComplete ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    100% Complete &amp; Active
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    Review Required ({completeness?.active || 0} / 36 Active)
                  </span>
                )}
              </div>
              <p className="text-xs text-[#42463b] mt-1">
                All 36 architectural combinations (4 Spaces × 3 Scopes × 3 Finishes) must be configured and active for 100% estimator coverage.
              </p>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {completeness && completeness.missing > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setBulkConfirmModal({
                      open: true,
                      action: 'create_36_drafts',
                      title: `Create ${completeness.missing} Missing Combinations as Inactive Drafts`,
                      description:
                        'This will generate benchmark drafts for all unconfigured combinations with isActive=false. None of these drafts will be visible to customers until you review and explicitly activate them.',
                    })
                  }
                  className="btn-admin-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#736046]" />
                  <span>Generate Missing as Drafts ({completeness.missing})</span>
                </button>
              )}

              {completeness && completeness.inactive > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setBulkConfirmModal({
                      open: true,
                      action: 'bulk_activate',
                      title: `Activate ${completeness.inactive} Inactive Draft Configurations?`,
                      description:
                        'Warning: This action requires explicit administrator confirmation. Activating these configurations will immediately allow customers to receive ballpark estimates for these combinations on the public website.',
                    })
                  }
                  className="btn-admin-success inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition shadow-sm"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Bulk Activate Drafts ({completeness.inactive})</span>
                </button>
              )}

              {completeness && completeness.active > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setBulkConfirmModal({
                      open: true,
                      action: 'bulk_deactivate',
                      title: 'Bulk Deactivate All Active Configurations?',
                      description:
                        'This will transition all active pricing configurations back to inactive drafts. Customers selecting these combinations will see the "Pricing Curation in Progress" state.',
                    })
                  }
                  className="btn-admin-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition shadow-sm"
                >
                  <span>Deactivate All</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openCreateModal()}
                className="btn-admin-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold transition shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Combination</span>
              </button>
            </div>
          </div>

          {/* Metric Counter Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#dedad0]">
            <div className="p-3 bg-[#faf9f6] border border-[#e5e2da] rounded-md">
              <span className="text-[11px] uppercase tracking-wider font-bold text-[#575a4f]">Configured</span>
              <p className="text-xl font-bold text-[#1f231d] mt-0.5">
                {completeness?.configured ?? '—'} <span className="text-xs font-normal text-[#66695e]">/ 36</span>
              </p>
            </div>

            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-md">
              <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-800">Active Live</span>
              <p className="text-xl font-bold text-emerald-900 mt-0.5">
                {completeness?.active ?? '—'} <span className="text-xs font-normal text-emerald-700">combinations</span>
              </p>
            </div>

            <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-md">
              <span className="text-[11px] uppercase tracking-wider font-bold text-amber-800">Inactive Drafts</span>
              <p className="text-xl font-bold text-amber-900 mt-0.5">
                {completeness?.inactive ?? '—'} <span className="text-xs font-normal text-amber-700">pending review</span>
              </p>
            </div>

            <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-md">
              <span className="text-[11px] uppercase tracking-wider font-bold text-rose-800">Missing</span>
              <p className="text-xl font-bold text-rose-900 mt-0.5">
                {completeness?.missing ?? '—'} <span className="text-xs font-normal text-rose-700">unpriced</span>
              </p>
            </div>
          </div>
        </div>

        {/* View Tabs & Filters Bar */}
        <div className="bg-white border border-[#dcd7cb] p-4 rounded-lg shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dedad0] pb-3">
            {/* View Tabs */}
            <div className="flex items-center gap-1 bg-[#f7f5f0] p-1 rounded-md text-xs">
              <button
                type="button"
                onClick={() => setViewFilter('all')}
                className={`px-3 py-1.5 rounded font-semibold transition ${
                  viewFilter === 'all' ? 'bg-[#242821] text-white shadow-sm' : 'text-[#42463b] hover:text-[#1f231d]'
                }`}
              >
                All Configurations ({configs.length})
              </button>
              <button
                type="button"
                onClick={() => setViewFilter('active')}
                className={`px-3 py-1.5 rounded font-semibold transition ${
                  viewFilter === 'active' ? 'bg-[#242821] text-white shadow-sm' : 'text-[#42463b] hover:text-[#1f231d]'
                }`}
              >
                Active Only ({completeness?.active || 0})
              </button>
              <button
                type="button"
                onClick={() => setViewFilter('inactive')}
                className={`px-3 py-1.5 rounded font-semibold transition ${
                  viewFilter === 'inactive' ? 'bg-[#242821] text-white shadow-sm' : 'text-[#42463b] hover:text-[#1f231d]'
                }`}
              >
                Inactive Drafts ({completeness?.inactive || 0})
              </button>
              <button
                type="button"
                onClick={() => setViewFilter('missing')}
                className={`px-3 py-1.5 rounded font-semibold transition ${
                  viewFilter === 'missing' ? 'bg-[#242821] text-white shadow-sm' : 'text-[#42463b] hover:text-[#1f231d]'
                }`}
              >
                Missing Combinations ({completeness?.missing || 0})
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                fetchConfigs()
                toast.info('Pricing matrix refreshed')
              }}
              className="btn-admin-secondary p-2 rounded transition"
              title="Refresh pricing data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Filter Dropdowns (for All / Active / Inactive views) */}
          {viewFilter !== 'missing' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-[11px] uppercase tracking-wider font-bold text-[#575a4f] flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Filter:
              </span>
              <select
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                className="h-9 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d] font-medium"
              >
                <option value="">All Spaces</option>
                <option value="1 BHK">1 BHK</option>
                <option value="2 BHK">2 BHK</option>
                <option value="3 BHK">3 BHK</option>
                <option value="4 BHK+">4 BHK+</option>
              </select>

              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="h-9 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d] font-medium"
              >
                <option value="">All Scopes</option>
                <option value="new-space">Designing a new space</option>
                <option value="whole-renovation">Renovating the whole space</option>
                <option value="partial-renovation">Renovating part of it</option>
              </select>

              <select
                value={finishFilter}
                onChange={(e) => setFinishFilter(e.target.value)}
                className="h-9 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d] font-medium"
              >
                <option value="">All Finishes</option>
                <option value="essential">Essential (Everyday Quality)</option>
                <option value="premium">Premium (Refined Finishes)</option>
                <option value="luxury">Luxury (Full Customisation)</option>
              </select>
            </div>
          )}
        </div>

        {/* MISSING COMBINATIONS VIEW */}
        {viewFilter === 'missing' ? (
          <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#1f231d]">Unconfigured Combinations ({completeness?.missing || 0})</h3>
                <p className="text-xs text-[#42463b]">These specific combinations do not yet have a record in Cloud Firestore.</p>
              </div>
            </div>

            {completeness?.missingCombinations.length === 0 ? (
              <div className="p-8 text-center bg-[#faf9f6] border border-[#dcd7cb] rounded-md text-xs text-emerald-800 font-medium">
                <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-emerald-600" />
                All 36 combinations have been configured in Firestore. None are missing.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {completeness?.missingCombinations.map((comb) => (
                  <div
                    key={comb.key}
                    className="p-4 bg-[#faf9f6] border border-[#dcd7cb] rounded-md flex flex-col justify-between gap-3 hover:border-[#736046] transition"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#1f231d]">{comb.propertyType}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                          Unconfigured
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#42463b] mt-1">{comb.label}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openCreateModal({
                          propertyType: comb.propertyType,
                          projectType: comb.projectType,
                          finishLevel: comb.finishLevel,
                        })
                      }
                      className="btn-admin-secondary w-full py-1.5 px-3 rounded text-xs font-semibold transition flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Set Pricing for this Space</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* REGULAR CONFIGURATIONS TABLE VIEW */
          <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-sm overflow-hidden">
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-[#575a4f] space-y-3">
                <div className="w-6 h-6 border-2 border-[#242821] border-t-transparent rounded-full animate-spin" />
                <span className="text-xs uppercase tracking-wider font-semibold">Loading pricing configurations...</span>
              </div>
            ) : error ? (
              <div className="p-6 text-center text-xs text-rose-700 bg-rose-50 flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span>{error}</span>
              </div>
            ) : configs.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#575a4f] space-y-3">
                <Layers className="w-8 h-8 mx-auto text-[#736046]" />
                <p className="font-bold text-sm text-[#1f231d]">No pricing configurations match this view.</p>
                <p className="max-w-md mx-auto text-xs text-[#42463b]">
                  You can initialize all 36 combinations as inactive drafts using the button above, or add a custom combination.
                </p>
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="btn-admin-primary mt-2 inline-flex items-center gap-2 px-4 py-2 rounded text-xs font-semibold uppercase tracking-wider"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Single Combination</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#faf9f6] text-[#3d4137] uppercase tracking-wider border-b border-[#dcd7cb] font-bold text-[11px]">
                    <tr>
                      <th className="py-3.5 px-4">Property Space</th>
                      <th className="py-3.5 px-4">Project Scope</th>
                      <th className="py-3.5 px-4">Finish Level</th>
                      <th className="py-3.5 px-4">Ballpark Range (Min - Max)</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Last Updated</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2eee3]">
                    {configs.map((cfg) => (
                      <tr key={cfg.id} className="hover:bg-[#faf9f6] transition">
                        <td className="py-3.5 px-4 font-bold text-[#1f231d] text-sm">{cfg.propertyType}</td>
                        <td className="py-3.5 px-4 text-[#42463b] font-medium capitalize">{cfg.projectType.replace('-', ' ')}</td>
                        <td className="py-3.5 px-4 text-[#42463b] font-medium capitalize">{cfg.finishLevel}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-[#1f231d] text-sm">
                          ₹{formatPriceINR(cfg.minPrice)} <span className="text-[#575a4f] font-normal text-xs">to</span> ₹{formatPriceINR(cfg.maxPrice)}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(cfg)}
                            className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border transition ${
                              cfg.isActive
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200'
                                : 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                            }`}
                            title="Click to toggle Active / Draft status"
                          >
                            <span className={`w-2 h-2 rounded-full ${cfg.isActive ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                            <span>{cfg.isActive ? 'Active' : 'Inactive Draft'}</span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-[#575a4f] text-[11px]">
                          {cfg.updatedAt ? new Date(cfg.updatedAt).toLocaleDateString() : '—'}
                          <span className="block text-[10px] text-[#736046]">{cfg.updatedBy || 'Admin'}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(cfg)}
                            className="btn-admin-secondary p-1.5 rounded transition inline-flex items-center justify-center"
                            title="Edit rule"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cfg)}
                            className="btn-admin-danger p-1.5 rounded transition inline-flex items-center justify-center"
                            title="Delete rule"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Modal for Create / Edit */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-xl w-full max-w-md p-6 animate-in fade-in-50 zoom-in-95">
              <div className="flex items-center justify-between pb-4 border-b border-[#dedad0] mb-4">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#1f231d]">
                    {editingConfig ? 'Edit Pricing Combination' : 'Create Pricing Combination'}
                  </h3>
                  <p className="text-xs text-[#42463b]">Configure ballpark range and visibility for this space.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 text-[#575a4f] hover:text-[#1f231d]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitConfig} className="space-y-4 text-xs">
                <div>
                  <label className="block text-xs uppercase font-bold text-[#2e312a] mb-1">
                    Property Space
                  </label>
                  <select
                    disabled={Boolean(editingConfig)}
                    value={formData.propertyType}
                    onChange={(e) => setFormData({ ...formData, propertyType: e.target.value as PropertyType })}
                    className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded font-medium text-xs text-[#1f231d]"
                  >
                    <option value="1 BHK">1 BHK</option>
                    <option value="2 BHK">2 BHK</option>
                    <option value="3 BHK">3 BHK</option>
                    <option value="4 BHK+">4 BHK+</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase font-bold text-[#2e312a] mb-1">
                    Project Scope
                  </label>
                  <select
                    disabled={Boolean(editingConfig)}
                    value={formData.projectType}
                    onChange={(e) => setFormData({ ...formData, projectType: e.target.value as ProjectType })}
                    className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded font-medium text-xs text-[#1f231d]"
                  >
                    <option value="new-space">Designing a new space</option>
                    <option value="whole-renovation">Renovating the whole space</option>
                    <option value="partial-renovation">Renovating part of it</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase font-bold text-[#2e312a] mb-1">
                    Finish Level
                  </label>
                  <select
                    disabled={Boolean(editingConfig)}
                    value={formData.finishLevel}
                    onChange={(e) => setFormData({ ...formData, finishLevel: e.target.value as FinishLevel })}
                    className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded font-medium text-xs text-[#1f231d]"
                  >
                    <option value="essential">Essential (Everyday Quality)</option>
                    <option value="premium">Premium (Refined Finishes)</option>
                    <option value="luxury">Luxury (Full Customisation)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs uppercase font-bold text-[#2e312a] mb-1">
                      Min Price (INR)
                    </label>
                    <input
                      type="number"
                      step={25000}
                      value={formData.minPrice}
                      onChange={(e) => setFormData({ ...formData, minPrice: Number(e.target.value) })}
                      className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded font-mono text-sm text-[#1f231d]"
                    />
                    <span className="text-[10px] text-[#575a4f] mt-0.5 block">
                      {formatPriceINR(formData.minPrice)}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-bold text-[#2e312a] mb-1">
                      Max Price (INR)
                    </label>
                    <input
                      type="number"
                      step={25000}
                      value={formData.maxPrice}
                      onChange={(e) => setFormData({ ...formData, maxPrice: Number(e.target.value) })}
                      className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded font-mono text-sm text-[#1f231d]"
                    />
                    <span className="text-[10px] text-[#575a4f] mt-0.5 block">
                      {formatPriceINR(formData.maxPrice)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-2 cursor-pointer p-3 bg-[#faf9f6] border border-[#dcd7cb] rounded-md">
                    <input
                      type="checkbox"
                      checked={formData.isActive}
                      onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                      className="w-4 h-4 text-[#242821] rounded border-[#dcd7cb]"
                    />
                    <div>
                      <span className="font-bold text-xs text-[#1f231d] block">
                        Activate Configuration for Public Customers
                      </span>
                      <span className="text-[11px] text-[#42463b]">
                        When checked, customer estimators will compute this ballpark immediately. When unchecked, it remains an internal inactive draft.
                      </span>
                    </div>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#dedad0]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="btn-admin-secondary px-4 py-2 rounded font-semibold text-xs transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-admin-primary px-4 py-2 rounded font-bold text-xs transition shadow-sm"
                  >
                    {editingConfig ? 'Save Changes' : 'Create Configuration'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Bulk Confirmation Modal (Explicit Confirmation Required) */}
        {bulkConfirmModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-xl w-full max-w-md p-6 space-y-4 animate-in fade-in-50 zoom-in-95">
              <div className="flex items-center gap-3 text-amber-700">
                <ShieldAlert className="w-6 h-6 shrink-0" />
                <h3 className="font-serif text-lg font-bold text-[#1f231d]">{bulkConfirmModal.title}</h3>
              </div>

              <p className="text-xs text-[#42463b] leading-relaxed">
                {bulkConfirmModal.description}
              </p>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#dedad0]">
                <button
                  type="button"
                  onClick={() => setBulkConfirmModal({ ...bulkConfirmModal, open: false })}
                  className="btn-admin-secondary px-4 py-2 rounded font-semibold text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteBulkAction}
                  className="btn-admin-primary px-4 py-2 rounded font-bold text-xs transition shadow-sm"
                >
                  Yes, Execute Action
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
