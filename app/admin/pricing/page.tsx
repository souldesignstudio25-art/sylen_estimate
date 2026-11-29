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
  Home,
  Building,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type {
  ExteriorPricingConfiguration,
  ExteriorProjectType,
  ExteriorScope,
  FinishLevel,
  PricingConfiguration,
  ProjectType,
  PropertyType,
} from '@/types'
import {
  EXTERIOR_PROJECT_TYPES,
  EXTERIOR_SCOPE_LABELS,
  EXTERIOR_SCOPES,
  EXTERIOR_TYPE_LABELS,
  FINISH_LEVEL_LABELS,
  FINISH_LEVELS,
  PROJECT_TYPE_LABELS,
  PROJECT_TYPES,
  PROPERTY_TYPES,
  type ExteriorCombinationMeta,
  type ExteriorCompletenessStats,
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

export default function AdminPricingPage() {
  const [activeTab, setActiveTab] = useState<'interior' | 'exterior'>('interior')

  // ====================================================
  // INTERIOR STATE
  // ====================================================
  const [interiorConfigs, setInteriorConfigs] = useState<PricingConfiguration[]>([])
  const [interiorCompleteness, setInteriorCompleteness] = useState<PricingCompletenessStats | null>(null)
  const [interiorLoading, setInteriorLoading] = useState(true)

  // Interior Filters
  const [propertyFilter, setPropertyFilter] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [finishFilter, setFinishFilter] = useState('')
  const [interiorViewFilter, setInteriorViewFilter] = useState<'all' | 'active' | 'inactive' | 'missing'>('all')

  // Interior Modal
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

  // ====================================================
  // EXTERIOR STATE
  // ====================================================
  const [exteriorConfigs, setExteriorConfigs] = useState<ExteriorPricingConfiguration[]>([])
  const [exteriorCompleteness, setExteriorCompleteness] = useState<ExteriorCompletenessStats | null>(null)
  const [exteriorLoading, setExteriorLoading] = useState(true)

  // Exterior Filters
  const [exteriorTypeFilter, setExteriorTypeFilter] = useState('')
  const [exteriorScopeFilter, setExteriorScopeFilter] = useState('')
  const [exteriorFinishFilter, setExteriorFinishFilter] = useState('')
  const [exteriorViewFilter, setExteriorViewFilter] = useState<'all' | 'active' | 'inactive' | 'missing'>('all')

  // Exterior Modal
  const [isExteriorModalOpen, setIsExteriorModalOpen] = useState(false)
  const [editingExteriorConfig, setEditingExteriorConfig] = useState<ExteriorPricingConfiguration | null>(null)
  const [exteriorFormData, setExteriorFormData] = useState({
    exteriorType: 'villa-exterior' as ExteriorProjectType,
    exteriorScope: 'comprehensive-renovation' as ExteriorScope,
    finishLevel: 'premium' as FinishLevel,
    minPrice: 1400000,
    maxPrice: 2200000,
    currency: 'INR',
    isActive: false,
  })

  // ====================================================
  // BULK CONFIRMATION MODAL STATE
  // ====================================================
  const [bulkConfirmModal, setBulkConfirmModal] = useState<{
    open: boolean
    category: 'interior' | 'exterior'
    action: 'bulk_activate' | 'bulk_deactivate' | 'create_36_drafts'
    title: string
    description: string
  }>({
    open: false,
    category: 'interior',
    action: 'bulk_activate',
    title: '',
    description: '',
  })

  // ====================================================
  // DATA FETCHING
  // ====================================================
  const fetchInteriorConfigs = useCallback(async () => {
    setInteriorLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const params = new URLSearchParams()
      if (propertyFilter) params.set('propertyType', propertyFilter)
      if (projectFilter) params.set('projectType', projectFilter)
      if (finishFilter) params.set('finishLevel', finishFilter)
      if (interiorViewFilter === 'active') params.set('status', 'active')
      if (interiorViewFilter === 'inactive') params.set('status', 'inactive')

      const res = await fetch(`/api/admin/pricing?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data) {
        setInteriorConfigs(payload.data)
        if (payload.completeness) {
          setInteriorCompleteness(payload.completeness)
        }
      }
    } catch (err) {
      console.error('Failed to load interior pricing:', err)
      toast.error('Network Error', { description: 'Could not load interior pricing matrix.' })
    } finally {
      setInteriorLoading(false)
    }
  }, [propertyFilter, projectFilter, finishFilter, interiorViewFilter])

  const fetchExteriorConfigs = useCallback(async () => {
    setExteriorLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const params = new URLSearchParams()
      if (exteriorTypeFilter) params.set('exteriorType', exteriorTypeFilter)
      if (exteriorScopeFilter) params.set('exteriorScope', exteriorScopeFilter)
      if (exteriorFinishFilter) params.set('finishLevel', exteriorFinishFilter)
      if (exteriorViewFilter === 'active') params.set('status', 'active')
      if (exteriorViewFilter === 'inactive') params.set('status', 'inactive')

      const res = await fetch(`/api/admin/pricing/exterior?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data) {
        setExteriorConfigs(payload.data)
        if (payload.completeness) {
          setExteriorCompleteness(payload.completeness)
        }
      }
    } catch (err) {
      console.error('Failed to load exterior pricing:', err)
      toast.error('Network Error', { description: 'Could not load exterior pricing matrix.' })
    } finally {
      setExteriorLoading(false)
    }
  }, [exteriorTypeFilter, exteriorScopeFilter, exteriorFinishFilter, exteriorViewFilter])

  useEffect(() => {
    fetchInteriorConfigs()
    fetchExteriorConfigs()
  }, [fetchInteriorConfigs, fetchExteriorConfigs])

  // ====================================================
  // INTERIOR HANDLERS
  // ====================================================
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
    const toastId = toast.loading(newStatus ? 'Activating interior combination...' : 'Deactivating...')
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
    const toastId = toast.loading(isEdit ? 'Updating interior pricing...' : 'Creating interior configuration...')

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

  // ====================================================
  // EXTERIOR HANDLERS
  // ====================================================
  function openCreateExteriorModal(preset?: Partial<typeof exteriorFormData>) {
    setEditingExteriorConfig(null)
    setExteriorFormData({
      exteriorType: preset?.exteriorType || 'villa-exterior',
      exteriorScope: preset?.exteriorScope || 'comprehensive-renovation',
      finishLevel: preset?.finishLevel || 'premium',
      minPrice: preset?.minPrice || 1400000,
      maxPrice: preset?.maxPrice || 2200000,
      currency: 'INR',
      isActive: false,
    })
    setIsExteriorModalOpen(true)
  }

  function openEditExteriorModal(cfg: ExteriorPricingConfiguration) {
    setEditingExteriorConfig(cfg)
    setExteriorFormData({
      exteriorType: cfg.exteriorType,
      exteriorScope: cfg.exteriorScope,
      finishLevel: cfg.finishLevel,
      minPrice: cfg.minPrice,
      maxPrice: cfg.maxPrice,
      currency: cfg.currency || 'INR',
      isActive: cfg.isActive,
    })
    setIsExteriorModalOpen(true)
  }

  async function handleToggleExteriorActive(cfg: ExteriorPricingConfiguration) {
    if (!cfg.id) return
    const newStatus = !cfg.isActive
    const toastId = toast.loading(newStatus ? 'Activating exterior combination...' : 'Deactivating...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/pricing/exterior/${cfg.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isActive: newStatus }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Toggle failed.')
      toast.success(newStatus ? 'Activated' : 'Deactivated', {
        id: toastId,
        description: `${EXTERIOR_TYPE_LABELS[cfg.exteriorType]} set to ${newStatus ? 'Active' : 'Inactive'}.`,
      })
      fetchExteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Toggle failed'
      toast.error('Update Failed', { id: toastId, description: msg })
    }
  }

  async function handleSubmitExteriorConfig(e: React.FormEvent) {
    e.preventDefault()
    if (exteriorFormData.minPrice > exteriorFormData.maxPrice) {
      toast.warning('Invalid Price Range', { description: 'Minimum cannot exceed maximum.' })
      return
    }

    const isEdit = Boolean(editingExteriorConfig?.id)
    const toastId = toast.loading(isEdit ? 'Updating exterior pricing...' : 'Creating exterior configuration...')

    try {
      const token = await getAdminIdToken()
      const endpoint = isEdit ? `/api/admin/pricing/exterior/${editingExteriorConfig!.id}` : '/api/admin/pricing/exterior'
      const method = isEdit ? 'PUT' : 'POST'

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(exteriorFormData),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Operation failed.')

      setIsExteriorModalOpen(false)
      toast.success('Configuration Saved', {
        id: toastId,
        description: `${EXTERIOR_TYPE_LABELS[exteriorFormData.exteriorType]} pricing saved.`,
      })
      fetchExteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    }
  }

  async function handleDeleteExterior(cfg: ExteriorPricingConfiguration) {
    if (!cfg.id || !confirm(`Delete exterior configuration for ${EXTERIOR_TYPE_LABELS[cfg.exteriorType]}?`)) return
    const toastId = toast.loading('Deleting...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/pricing/exterior/${cfg.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed')
      toast.success('Deleted', { id: toastId, description: 'Exterior configuration removed.' })
      fetchExteriorConfigs()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed'
      toast.error('Delete Failed', { id: toastId, description: msg })
    }
  }

  // ====================================================
  // BULK ACTIONS
  // ====================================================
  async function handleExecuteBulkAction() {
    const isInterior = bulkConfirmModal.category === 'interior'
    const endpoint = isInterior ? '/api/admin/pricing' : '/api/admin/pricing/exterior'
    const toastId = toast.loading(`Executing bulk ${bulkConfirmModal.category} action...`)

    try {
      const token = await getAdminIdToken()
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: bulkConfirmModal.action, confirm: true }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Bulk action failed.')

      toast.success('Action Completed', { id: toastId, description: data.message })
      setBulkConfirmModal((prev) => ({ ...prev, open: false }))
      if (isInterior) {
        fetchInteriorConfigs()
      } else {
        fetchExteriorConfigs()
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Bulk action failed'
      toast.error('Action Failed', { id: toastId, description: msg })
    }
  }

  return (
    <AdminLayout
      title="Pricing Management"
      subtitle="Govern dynamic ballpark pricing matrices for both Interior Design and Exterior Architecture."
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Category Tabs: Interior vs Exterior */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-[#dcd7cb] pb-4">
          <div className="flex items-center gap-2 bg-[#ebe8df] p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('interior')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === 'interior'
                  ? 'bg-[#1f231d] text-white shadow-sm'
                  : 'text-[#42463b] hover:text-[#1f231d]'
              }`}
            >
              <Home className="w-4 h-4" />
              <span>Interior Pricing (36 Matrix)</span>
            </button>
            <button
              onClick={() => setActiveTab('exterior')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === 'exterior'
                  ? 'bg-[#1f231d] text-white shadow-sm'
                  : 'text-[#42463b] hover:text-[#1f231d]'
              }`}
            >
              <Building className="w-4 h-4" />
              <span>Exterior Pricing (36 Matrix)</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {activeTab === 'interior' ? (
              <button
                onClick={() => openCreateInteriorModal()}
                className="btn-admin-primary px-4 py-2 text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Interior Rule</span>
              </button>
            ) : (
              <button
                onClick={() => openCreateExteriorModal()}
                className="btn-admin-primary px-4 py-2 text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Exterior Rule</span>
              </button>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: INTERIOR PRICING */}
        {/* ========================================================================= */}
        {activeTab === 'interior' && (
          <div className="space-y-6">
            {/* Interior Completeness Metrics */}
            <div className="bg-white border border-[#dcd7cb] rounded-xl p-5 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#ebe8df]">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#736046]">
                    <Tags className="w-4 h-4 text-[#736046]" />
                    <span>Interior Coverage</span>
                  </div>
                  <h3 className="text-xl font-serif font-bold text-[#1f231d] mt-1">
                    Interior 36-Combination Matrix
                  </h3>
                  <p className="text-xs text-[#42463b] mt-0.5">
                    Covers 4 Property Types × 3 Scopes × 3 Finishes. Only Active combinations generate live estimates.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      setBulkConfirmModal({
                        open: true,
                        category: 'interior',
                        action: 'create_36_drafts',
                        title: 'Seed 36 Inactive Interior Baseline Drafts',
                        description:
                          'Populate missing combinations with architectural baseline price anchors as Inactive Drafts. Administrators can review each before activation.',
                      })
                    }
                    className="btn-admin-secondary px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#736046]" />
                    <span>Seed Missing Drafts</span>
                  </button>
                  <button
                    onClick={() =>
                      setBulkConfirmModal({
                        open: true,
                        category: 'interior',
                        action: 'bulk_activate',
                        title: 'Activate All Interior Drafts',
                        description:
                          'Are you sure you want to activate all interior pricing drafts? These will immediately become available in the live customer estimator.',
                      })
                    }
                    className="btn-admin-success px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Bulk Activate</span>
                  </button>
                  <button
                    onClick={() =>
                      setBulkConfirmModal({
                        open: true,
                        category: 'interior',
                        action: 'bulk_deactivate',
                        title: 'Deactivate All Interior Rules',
                        description:
                          'Temporarily pause all interior automatic pricing. Clients will be prompted for custom consultations.',
                      })
                    }
                    className="btn-admin-secondary px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5 text-amber-800"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>Deactivate All</span>
                  </button>
                </div>
              </div>

              {/* Progress Bar & Counters */}
              {interiorCompleteness && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  <div className="p-3 bg-[#f7f5f0] border border-[#ebe8df] rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#42463b] block">Total Permutations</span>
                    <span className="text-xl font-bold text-[#1f231d] mt-1 block">36 Combinations</span>
                  </div>
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">Active Online</span>
                    <span className="text-xl font-bold text-emerald-900 mt-1 block">
                      {interiorCompleteness.active} / 36
                    </span>
                  </div>
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">Inactive Drafts</span>
                    <span className="text-xl font-bold text-amber-900 mt-1 block">
                      {interiorCompleteness.inactive}
                    </span>
                  </div>
                  <div className="p-3 bg-stone-100 border border-stone-200 rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#42463b] block">Missing Configs</span>
                    <span className="text-xl font-bold text-[#1f231d] mt-1 block">
                      {interiorCompleteness.missing}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Interior Filter Bar */}
            <div className="bg-white border border-[#dcd7cb] rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#42463b] flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Filters:
              </span>

              <select
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="">All Properties</option>
                {PROPERTY_TYPES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="">All Scopes</option>
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>{PROJECT_TYPE_LABELS[t]}</option>
                ))}
              </select>

              <select
                value={finishFilter}
                onChange={(e) => setFinishFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="">All Finishes</option>
                {FINISH_LEVELS.map((f) => (
                  <option key={f} value={f}>{FINISH_LEVEL_LABELS[f]}</option>
                ))}
              </select>

              <select
                value={interiorViewFilter}
                onChange={(e) => setInteriorViewFilter(e.target.value as any)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Drafts Only</option>
              </select>

              <span className="ml-auto text-xs font-mono text-[#736046]">
                Showing {interiorConfigs.length} configurations
              </span>
            </div>

            {/* Interior Configurations Table */}
            <div className="bg-white border border-[#dcd7cb] rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f7f5f0] border-b border-[#dcd7cb] text-[#42463b] uppercase tracking-wider font-bold">
                      <th className="py-3 px-4">Property</th>
                      <th className="py-3 px-4">Project Scope</th>
                      <th className="py-3 px-4">Finish Level</th>
                      <th className="py-3 px-4">Price Range</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ebe8df]">
                    {interiorLoading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#42463b]">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#736046]" />
                          <span>Loading interior pricing configurations...</span>
                        </td>
                      </tr>
                    ) : interiorConfigs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#42463b]">
                          No configurations match current filters.
                        </td>
                      </tr>
                    ) : (
                      interiorConfigs.map((cfg) => (
                        <tr key={cfg.id} className="hover:bg-[#faf9f5] transition-colors">
                          <td className="py-3 px-4 font-bold text-[#1f231d]">{cfg.propertyType}</td>
                          <td className="py-3 px-4 text-[#42463b]">{PROJECT_TYPE_LABELS[cfg.projectType]}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-[#ebe8df] text-[#1f231d]">
                              {cfg.finishLevel}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[#1f231d]">
                            {formatPriceINR(cfg.minPrice)} – {formatPriceINR(cfg.maxPrice)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => handleToggleInteriorActive(cfg)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase transition-colors ${
                                cfg.isActive
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-stone-200 text-stone-700 border border-stone-300'
                              }`}
                            >
                              {cfg.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              <span>{cfg.isActive ? 'Active' : 'Draft'}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <button
                              onClick={() => openEditInteriorModal(cfg)}
                              className="btn-admin-secondary px-2 py-1 text-xs rounded"
                            >
                              <Edit2 className="w-3 h-3 inline mr-1" /> Edit
                            </button>
                            <button
                              onClick={() => handleDeleteInterior(cfg)}
                              className="px-2 py-1 text-xs rounded text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3 h-3 inline" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: EXTERIOR PRICING */}
        {/* ========================================================================= */}
        {activeTab === 'exterior' && (
          <div className="space-y-6">
            {/* Exterior Completeness Metrics */}
            <div className="bg-white border border-[#dcd7cb] rounded-xl p-5 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#ebe8df]">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#736046]">
                    <Building className="w-4 h-4 text-[#736046]" />
                    <span>Exterior Coverage</span>
                  </div>
                  <h3 className="text-xl font-serif font-bold text-[#1f231d] mt-1">
                    Exterior 36-Combination Matrix
                  </h3>
                  <p className="text-xs text-[#42463b] mt-0.5">
                    Covers 4 Exterior Project Types × 3 Exterior Scopes × 3 Finishes. Only Active rules compute estimates.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      setBulkConfirmModal({
                        open: true,
                        category: 'exterior',
                        action: 'create_36_drafts',
                        title: 'Seed 36 Inactive Exterior Baseline Drafts',
                        description:
                          'Populate missing exterior combinations with standard architectural anchors as Inactive Drafts.',
                      })
                    }
                    className="btn-admin-secondary px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#736046]" />
                    <span>Seed Missing Exterior Drafts</span>
                  </button>
                  <button
                    onClick={() =>
                      setBulkConfirmModal({
                        open: true,
                        category: 'exterior',
                        action: 'bulk_activate',
                        title: 'Activate All Exterior Drafts',
                        description:
                          'Are you sure you want to activate all exterior pricing drafts? These will become live immediately in the exterior customer journey.',
                      })
                    }
                    className="btn-admin-success px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Bulk Activate</span>
                  </button>
                  <button
                    onClick={() =>
                      setBulkConfirmModal({
                        open: true,
                        category: 'exterior',
                        action: 'bulk_deactivate',
                        title: 'Deactivate All Exterior Rules',
                        description: 'Temporarily pause all exterior automatic estimates.',
                      })
                    }
                    className="btn-admin-secondary px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5 text-amber-800"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>Deactivate All</span>
                  </button>
                </div>
              </div>

              {/* Progress Bar & Counters */}
              {exteriorCompleteness && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  <div className="p-3 bg-[#f7f5f0] border border-[#ebe8df] rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#42463b] block">Total Permutations</span>
                    <span className="text-xl font-bold text-[#1f231d] mt-1 block">36 Combinations</span>
                  </div>
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">Active Online</span>
                    <span className="text-xl font-bold text-emerald-900 mt-1 block">
                      {exteriorCompleteness.active} / 36
                    </span>
                  </div>
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">Inactive Drafts</span>
                    <span className="text-xl font-bold text-amber-900 mt-1 block">
                      {exteriorCompleteness.inactive}
                    </span>
                  </div>
                  <div className="p-3 bg-stone-100 border border-stone-200 rounded-lg">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#42463b] block">Missing Configs</span>
                    <span className="text-xl font-bold text-[#1f231d] mt-1 block">
                      {exteriorCompleteness.missing}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Exterior Filter Bar */}
            <div className="bg-white border border-[#dcd7cb] rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#42463b] flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Filters:
              </span>

              <select
                value={exteriorTypeFilter}
                onChange={(e) => setExteriorTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="">All Exterior Types</option>
                {EXTERIOR_PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>{EXTERIOR_TYPE_LABELS[t]}</option>
                ))}
              </select>

              <select
                value={exteriorScopeFilter}
                onChange={(e) => setExteriorScopeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="">All Scopes</option>
                {EXTERIOR_SCOPES.map((s) => (
                  <option key={s} value={s}>{EXTERIOR_SCOPE_LABELS[s]}</option>
                ))}
              </select>

              <select
                value={exteriorFinishFilter}
                onChange={(e) => setExteriorFinishFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="">All Finishes</option>
                {FINISH_LEVELS.map((f) => (
                  <option key={f} value={f}>{f.toUpperCase()}</option>
                ))}
              </select>

              <select
                value={exteriorViewFilter}
                onChange={(e) => setExteriorViewFilter(e.target.value as any)}
                className="px-3 py-1.5 text-xs bg-[#f7f5f0] border border-[#dcd7cb] rounded-md font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Drafts Only</option>
              </select>

              <span className="ml-auto text-xs font-mono text-[#736046]">
                Showing {exteriorConfigs.length} exterior configurations
              </span>
            </div>

            {/* Exterior Table */}
            <div className="bg-white border border-[#dcd7cb] rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f7f5f0] border-b border-[#dcd7cb] text-[#42463b] uppercase tracking-wider font-bold">
                      <th className="py-3 px-4">Exterior Type</th>
                      <th className="py-3 px-4">Exterior Scope</th>
                      <th className="py-3 px-4">Finish Level</th>
                      <th className="py-3 px-4">Price Range</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ebe8df]">
                    {exteriorLoading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#42463b]">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#736046]" />
                          <span>Loading exterior pricing configurations...</span>
                        </td>
                      </tr>
                    ) : exteriorConfigs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#42463b]">
                          No exterior configurations match current filters.
                        </td>
                      </tr>
                    ) : (
                      exteriorConfigs.map((cfg) => (
                        <tr key={cfg.id} className="hover:bg-[#faf9f5] transition-colors">
                          <td className="py-3 px-4 font-bold text-[#1f231d]">
                            {EXTERIOR_TYPE_LABELS[cfg.exteriorType]}
                          </td>
                          <td className="py-3 px-4 text-[#42463b]">
                            {EXTERIOR_SCOPE_LABELS[cfg.exteriorScope]}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-[#ebe8df] text-[#1f231d]">
                              {cfg.finishLevel}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[#1f231d]">
                            {formatPriceINR(cfg.minPrice)} – {formatPriceINR(cfg.maxPrice)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => handleToggleExteriorActive(cfg)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase transition-colors ${
                                cfg.isActive
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-stone-200 text-stone-700 border border-stone-300'
                              }`}
                            >
                              {cfg.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              <span>{cfg.isActive ? 'Active' : 'Draft'}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <button
                              onClick={() => openEditExteriorModal(cfg)}
                              className="btn-admin-secondary px-2 py-1 text-xs rounded"
                            >
                              <Edit2 className="w-3 h-3 inline mr-1" /> Edit
                            </button>
                            <button
                              onClick={() => handleDeleteExterior(cfg)}
                              className="px-2 py-1 text-xs rounded text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3 h-3 inline" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* INTERIOR MODAL */}
        {/* ========================================================================= */}
        {isInteriorModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-[#dcd7cb] shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-6 py-4 bg-[#f7f5f0] border-b border-[#dcd7cb] flex items-center justify-between">
                <h3 className="font-serif font-bold text-lg text-[#1f231d]">
                  {editingInteriorConfig ? 'Edit Interior Pricing' : 'New Interior Rule'}
                </h3>
                <button onClick={() => setIsInteriorModalOpen(false)} className="p-1 text-[#42463b] hover:bg-[#ebe8df] rounded">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitInteriorConfig} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Property Type
                  </label>
                  <select
                    value={interiorFormData.propertyType}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, propertyType: e.target.value as PropertyType })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                  >
                    {PROPERTY_TYPES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Project Scope
                  </label>
                  <select
                    value={interiorFormData.projectType}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, projectType: e.target.value as ProjectType })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                  >
                    {PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>{PROJECT_TYPE_LABELS[t]}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Finish Level
                  </label>
                  <select
                    value={interiorFormData.finishLevel}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, finishLevel: e.target.value as FinishLevel })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                  >
                    {FINISH_LEVELS.map((f) => (
                      <option key={f} value={f}>{FINISH_LEVEL_LABELS[f]}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                      Min Price (₹)
                    </label>
                    <input
                      type="number"
                      step={50000}
                      value={interiorFormData.minPrice}
                      onChange={(e) => setInteriorFormData({ ...interiorFormData, minPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                      Max Price (₹)
                    </label>
                    <input
                      type="number"
                      step={50000}
                      value={interiorFormData.maxPrice}
                      onChange={(e) => setInteriorFormData({ ...interiorFormData, maxPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="interior-is-active"
                    checked={interiorFormData.isActive}
                    onChange={(e) => setInteriorFormData({ ...interiorFormData, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-[#1f231d] border-[#dcd7cb]"
                  />
                  <label htmlFor="interior-is-active" className="text-xs font-bold uppercase tracking-wider text-[#1f231d]">
                    Activate rule immediately in live estimator
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#ebe8df]">
                  <button
                    type="button"
                    onClick={() => setIsInteriorModalOpen(false)}
                    className="btn-admin-secondary px-4 py-2 text-xs rounded-lg"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-admin-primary px-5 py-2 text-xs rounded-lg">
                    Save Interior Configuration
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* EXTERIOR MODAL */}
        {/* ========================================================================= */}
        {isExteriorModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-[#dcd7cb] shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-6 py-4 bg-[#f7f5f0] border-b border-[#dcd7cb] flex items-center justify-between">
                <h3 className="font-serif font-bold text-lg text-[#1f231d]">
                  {editingExteriorConfig ? 'Edit Exterior Pricing' : 'New Exterior Rule'}
                </h3>
                <button onClick={() => setIsExteriorModalOpen(false)} className="p-1 text-[#42463b] hover:bg-[#ebe8df] rounded">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitExteriorConfig} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Exterior Project Type
                  </label>
                  <select
                    value={exteriorFormData.exteriorType}
                    onChange={(e) => setExteriorFormData({ ...exteriorFormData, exteriorType: e.target.value as ExteriorProjectType })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                  >
                    {EXTERIOR_PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>{EXTERIOR_TYPE_LABELS[t]}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Exterior Scope
                  </label>
                  <select
                    value={exteriorFormData.exteriorScope}
                    onChange={(e) => setExteriorFormData({ ...exteriorFormData, exteriorScope: e.target.value as ExteriorScope })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                  >
                    {EXTERIOR_SCOPES.map((s) => (
                      <option key={s} value={s}>{EXTERIOR_SCOPE_LABELS[s]}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Finish Level
                  </label>
                  <select
                    value={exteriorFormData.finishLevel}
                    onChange={(e) => setExteriorFormData({ ...exteriorFormData, finishLevel: e.target.value as FinishLevel })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                  >
                    {FINISH_LEVELS.map((f) => (
                      <option key={f} value={f}>{FINISH_LEVEL_LABELS[f]}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                      Min Price (₹)
                    </label>
                    <input
                      type="number"
                      step={50000}
                      value={exteriorFormData.minPrice}
                      onChange={(e) => setExteriorFormData({ ...exteriorFormData, minPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                      Max Price (₹)
                    </label>
                    <input
                      type="number"
                      step={50000}
                      value={exteriorFormData.maxPrice}
                      onChange={(e) => setExteriorFormData({ ...exteriorFormData, maxPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:outline-none focus:border-[#736046]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="exterior-is-active"
                    checked={exteriorFormData.isActive}
                    onChange={(e) => setExteriorFormData({ ...exteriorFormData, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-[#1f231d] border-[#dcd7cb]"
                  />
                  <label htmlFor="exterior-is-active" className="text-xs font-bold uppercase tracking-wider text-[#1f231d]">
                    Activate rule immediately in live exterior estimator
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#ebe8df]">
                  <button
                    type="button"
                    onClick={() => setIsExteriorModalOpen(false)}
                    className="btn-admin-secondary px-4 py-2 text-xs rounded-lg"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-admin-primary px-5 py-2 text-xs rounded-lg">
                    Save Exterior Configuration
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* BULK CONFIRMATION MODAL */}
        {/* ========================================================================= */}
        {bulkConfirmModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-[#dcd7cb] shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95">
              <div className="flex items-center gap-3 text-amber-700 mb-3">
                <ShieldAlert className="w-6 h-6 shrink-0" />
                <h3 className="font-serif font-bold text-lg text-[#1f231d]">{bulkConfirmModal.title}</h3>
              </div>
              <p className="text-sm text-[#42463b] mb-6 leading-relaxed">
                {bulkConfirmModal.description}
              </p>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setBulkConfirmModal((prev) => ({ ...prev, open: false }))}
                  className="btn-admin-secondary px-4 py-2 text-xs rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteBulkAction}
                  className="btn-admin-primary px-5 py-2 text-xs rounded-lg"
                >
                  Confirm & Execute
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
