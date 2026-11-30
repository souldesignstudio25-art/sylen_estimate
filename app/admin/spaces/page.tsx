'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { AdminLayout } from '@/components/admin/admin-layout'
import type { EstimatorOptionItem, OptionCategory, ExteriorOptionGroup } from '@/types'
import { toast } from '@/lib/notifications/toast'
import { getAdminIdToken } from '@/lib/auth/client'
import {
  LayoutGrid,
  Home,
  Trees,
  PlusCircle,
  Search,
  Filter,
  Check,
  X,
  Edit2,
  Trash2,
  Archive,
  RefreshCw,
  Eye,
  EyeOff,
  Save,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  Layers,
  ArrowUpDown,
} from 'lucide-react'

export default function AdminSpacesPage() {
  const [activeTab, setActiveTab] = useState<OptionCategory>('interior')
  const [options, setOptions] = useState<EstimatorOptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [exteriorGroupFilter, setExteriorGroupFilter] = useState<'all' | 'type' | 'scope'>('all')

  // Create / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<EstimatorOptionItem | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    category: 'interior' as OptionCategory,
    group: 'type' as ExteriorOptionGroup,
    subtitle: '',
    description: '',
    imageUrl: '',
    displayOrder: 1,
    baseMinPrice: 150000,
    baseMaxPrice: 300000,
    isActive: true,
  })

  // Delete / Archive Modal State
  const [deleteModalItem, setDeleteModalItem] = useState<EstimatorOptionItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Fetch Options for current tab
  const fetchOptions = useCallback(async (category: OptionCategory) => {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return
      const res = await fetch(`/api/admin/spaces?category=${category}&status=all`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && Array.isArray(payload.data)) {
        setOptions(payload.data)
      } else {
        throw new Error(payload.error || 'Failed to fetch options')
      }
    } catch (err: unknown) {
      console.error('Failed to load options:', err)
      toast.error('Network Error', { description: 'Could not load options catalog.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOptions(activeTab)
  }, [activeTab, fetchOptions])

  // Filtered Options computation
  const filteredOptions = useMemo(() => {
    return options.filter((item) => {
      // Search matching
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchName = item.name.toLowerCase().includes(q)
        const matchSlug = item.slug.toLowerCase().includes(q)
        const matchSubtitle = (item.subtitle || '').toLowerCase().includes(q)
        const matchDesc = item.description.toLowerCase().includes(q)
        if (!matchName && !matchSlug && !matchSubtitle && !matchDesc) return false
      }

      // Status filter
      if (statusFilter === 'active' && !item.isActive) return false
      if (statusFilter === 'inactive' && item.isActive) return false

      // Exterior group filter
      if (activeTab === 'exterior') {
        if (exteriorGroupFilter === 'type' && item.group !== 'type') return false
        if (exteriorGroupFilter === 'scope' && item.group !== 'scope') return false
      }

      return true
    })
  }, [options, searchQuery, statusFilter, exteriorGroupFilter, activeTab])

  // Open Create Modal
  function handleOpenCreate() {
    setEditingItem(null)
    const nextOrder = options.length > 0 ? Math.max(...options.map((o) => o.displayOrder || 0)) + 1 : 1
    setFormData({
      name: '',
      slug: '',
      category: activeTab,
      group: 'type',
      subtitle: '',
      description: '',
      imageUrl: '',
      displayOrder: nextOrder,
      baseMinPrice: 150000,
      baseMaxPrice: 300000,
      isActive: true,
    })
    setIsModalOpen(true)
  }

  // Open Edit Modal
  function handleOpenEdit(item: EstimatorOptionItem) {
    setEditingItem(item)
    setFormData({
      name: item.name,
      slug: item.slug,
      category: item.category,
      group: item.group || 'type',
      subtitle: item.subtitle || '',
      description: item.description,
      imageUrl: item.imageUrl || '',
      displayOrder: item.displayOrder,
      baseMinPrice: item.baseMinPrice || 0,
      baseMaxPrice: item.baseMaxPrice || 0,
      isActive: item.isActive,
    })
    setIsModalOpen(true)
  }

  // Handle Form Submit (Create or Edit)
  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault()
    setIsSubmitting(true)
    const isEdit = Boolean(editingItem)
    const toastId = toast.loading(
      isEdit ? `Updating ${formData.name}...` : `Creating new ${formData.category} option...`
    )

    try {
      const token = await getAdminIdToken()
      if (!token) {
        throw new Error('Authentication required. Please log in again.')
      }

      if (isEdit && editingItem) {
        // PUT update
        const res = await fetch('/api/admin/spaces', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            id: editingItem.id,
            updates: {
              expectedUpdatedAt: editingItem.updatedAt,
              name: formData.name.trim(),
              subtitle: formData.subtitle.trim(),
              description: formData.description.trim(),
              imageUrl: formData.imageUrl.trim(),
              displayOrder: Number(formData.displayOrder),
              baseMinPrice: formData.category === 'interior' ? Number(formData.baseMinPrice) : undefined,
              baseMaxPrice: formData.category === 'interior' ? Number(formData.baseMaxPrice) : undefined,
              isActive: formData.isActive,
              group: formData.category === 'exterior' ? formData.group : undefined,
            },
          }),
        })

        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update option.')

        toast.success('Option Updated', {
          id: toastId,
          description: `${formData.name} was successfully updated in Firestore.`,
        })
      } else {
        // POST create
        const res = await fetch('/api/admin/spaces', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(formData),
        })

        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create option.')

        toast.success('Option Created', {
          id: toastId,
          description: `${formData.name} was successfully created in ${formData.category} options.`,
        })
      }

      setIsModalOpen(false)
      await fetchOptions(activeTab)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save operation failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Toggle Active / Inactive Status
  async function handleToggleStatus(item: EstimatorOptionItem) {
    const newStatus = !item.isActive
    const toastId = toast.loading(`${newStatus ? 'Activating' : 'Deactivating'} ${item.name}...`)

    try {
      const token = await getAdminIdToken()
      if (!token) {
        throw new Error('Authentication required. Please log in again.')
      }
      const res = await fetch('/api/admin/spaces', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: item.id,
          updates: { isActive: newStatus },
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to toggle status.')

      setOptions((prev) => prev.map((o) => (o.id === item.id ? { ...o, isActive: newStatus } : o)))
      toast.success(newStatus ? 'Option Activated' : 'Option Deactivated', {
        id: toastId,
        description: `${item.name} is now ${newStatus ? 'active' : 'disabled'} in the customer questionnaire.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Toggle failed'
      toast.error('Toggle Failed', { id: toastId, description: msg })
    }
  }

  // Delete or Archive with Safe Protection Check
  async function handleConfirmDelete() {
    if (!deleteModalItem) return
    setIsDeleting(true)
    const toastId = toast.loading(`Processing deletion for ${deleteModalItem.name}...`)

    try {
      const token = await getAdminIdToken()
      if (!token) {
        throw new Error('Authentication required. Please log in again.')
      }
      const res = await fetch(`/api/admin/spaces?id=${encodeURIComponent(deleteModalItem.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed.')

      if (data.archived) {
        toast.info('Option Archived', {
          id: toastId,
          description: data.message,
        })
      } else {
        toast.success('Option Deleted', {
          id: toastId,
          description: data.message,
        })
      }

      setDeleteModalItem(null)
      await fetchOptions(activeTab)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed'
      toast.error('Delete Failed', { id: toastId, description: msg })
    } finally {
      setIsDeleting(false)
    }
  }

  // Reset / Seed Baseline Defaults
  async function handleSeedDefaults() {
    const isInterior = activeTab === 'interior'
    const confirmMsg = isInterior
      ? 'Synchronize all 13 standard interior architectural spaces to Firestore? Existing spaces will be updated to standard baseline defaults.'
      : 'Synchronize all 7 standard exterior options (4 Project Types + 3 Architectural Scopes) to Firestore? Baseline configurations will be preserved.'

    if (!confirm(confirmMsg)) return

    setSyncing(true)
    const toastId = toast.loading(`Synchronizing standard ${activeTab} options...`)

    try {
      const token = await getAdminIdToken()
      if (!token) {
        throw new Error('Authentication required. Please log in again.')
      }
      const res = await fetch('/api/admin/spaces', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'seed', category: activeTab }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Sync failed.')

      toast.success('Catalog Synchronized', {
        id: toastId,
        description: data.message,
      })
      await fetchOptions(activeTab)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed'
      toast.error('Sync Failed', { id: toastId, description: msg })
    } finally {
      setSyncing(false)
    }
  }

  function formatPrice(val?: number) {
    if (!val) return '₹ 0'
    return `₹ ${(val / 100_000).toFixed(1)} L`
  }

  return (
    <AdminLayout
      title="Space & Option Management"
      subtitle="Independently configure architectural interior spaces and exterior project options with real-time customer synchronization."
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Category Navigation Tabs */}
        <div className="flex bg-slate-200/60 p-1 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveTab('interior')}
            className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'interior'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Interior Spaces (13 Standard Options)</span>
          </button>
          <button
            onClick={() => setActiveTab('exterior')}
            className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'exterior'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Trees className="w-4 h-4" />
            <span>Exterior Options (Project Types &amp; Scopes)</span>
          </button>
        </div>

        {/* Action & Filter Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {activeTab === 'interior' ? 'Interior Space Catalog' : 'Exterior Options Catalog'}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-1">
                {activeTab === 'interior'
                  ? `Interior Spaces (${options.length} Configured)`
                  : `Exterior Options (${options.length} Configured)`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTab === 'interior'
                  ? 'Active spaces appear under "Customize" during the customer Interior journey.'
                  : 'Active options populate Step 2 (Project Type) and Step 3 (Architectural Scope) in the Exterior journey.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleSeedDefaults}
                disabled={syncing}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                title={`Sync architectural default ${activeTab} options`}
              >
                {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>Restore Defaults</span>
              </button>
              <button
                onClick={handleOpenCreate}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add {activeTab === 'interior' ? 'Interior Space' : 'Exterior Option'}</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={`Search ${activeTab} options by name, description, or slug...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Exterior Group Filter */}
              {activeTab === 'exterior' && (
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    onClick={() => setExteriorGroupFilter('all')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                      exteriorGroupFilter === 'all'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Groups
                  </button>
                  <button
                    onClick={() => setExteriorGroupFilter('type')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                      exteriorGroupFilter === 'type'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Project Types
                  </button>
                  <button
                    onClick={() => setExteriorGroupFilter('scope')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                      exteriorGroupFilter === 'scope'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Scopes
                  </button>
                </div>
              )}

              {/* Status Filter */}
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                <button
                  onClick={() => setStatusFilter('all')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                    statusFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Status
                </button>
                <button
                  onClick={() => setStatusFilter('active')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                    statusFilter === 'active'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Active Only
                </button>
                <button
                  onClick={() => setStatusFilter('inactive')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                    statusFilter === 'inactive'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Disabled Only
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Options Table */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px] font-semibold">
                  <th className="py-3 px-4 w-12 text-center">Order</th>
                  <th className="py-3 px-4">Option Name &amp; Slug</th>
                  {activeTab === 'exterior' && <th className="py-3 px-4">Group</th>}
                  <th className="py-3 px-4 hidden md:table-cell">Subtitle &amp; Description</th>
                  {activeTab === 'interior' && <th className="py-3 px-4">Baseline Price</th>}
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-slate-500">
                      <div className="flex flex-col items-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
                        <span>Loading {activeTab} options...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredOptions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center gap-2">
                        <Layers className="w-6 h-6 text-slate-400 opacity-60" />
                        <span className="font-semibold text-sm text-slate-800">No options match your criteria</span>
                        <p className="text-xs text-slate-500">
                          {searchQuery
                            ? 'Try refining your search keyword or clearing filters.'
                            : `Click "Add ${activeTab === 'interior' ? 'Interior Space' : 'Exterior Option'}" or "Restore Defaults" to begin.`}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredOptions.map((item) => (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        !item.isActive ? 'opacity-65 bg-slate-50/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-mono font-medium text-slate-400">
                        {item.displayOrder}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">{item.slug}</div>
                      </td>

                      {activeTab === 'exterior' && (
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider ${
                              item.group === 'type'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-blue-50 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {item.group === 'type' ? 'Project Type' : 'Scope'}
                          </span>
                        </td>
                      )}

                      <td className="py-3 px-4 hidden md:table-cell max-w-xs">
                        {item.subtitle && <div className="font-medium text-slate-900">{item.subtitle}</div>}
                        <div className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                          {item.description}
                        </div>
                      </td>

                      {activeTab === 'interior' && (
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          {formatPrice(item.baseMinPrice)} – {formatPrice(item.baseMaxPrice)}
                        </td>
                      )}

                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                            item.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {item.isActive ? (
                            <>
                              <Eye className="w-3 h-3 text-emerald-500" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3 text-slate-400" />
                              <span>Disabled</span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition inline-flex items-center gap-1 cursor-pointer"
                            title="Edit this option"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteModalItem(item)}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Delete or Archive this option"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ========================================================== */}
        {/* CREATE / EDIT MODAL */}
        {/* ========================================================== */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-base text-slate-900">
                    {editingItem
                      ? `Edit ${formData.category === 'interior' ? 'Interior Space' : 'Exterior Option'}: ${formData.name}`
                      : `Add New ${formData.category === 'interior' ? 'Interior Space' : 'Exterior Option'}`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingItem ? `Slug: ${editingItem.slug}` : 'Define option parameters for customer questionnaires'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitForm} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                {/* Exterior Group Selector */}
                {formData.category === 'exterior' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Exterior Option Group
                    </label>
                    <select
                      value={formData.group}
                      onChange={(e) =>
                        setFormData({ ...formData, group: e.target.value as ExteriorOptionGroup })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                    >
                      <option value="type">Step 2: Exterior Project Type (e.g. Facade, Villa, Landscape)</option>
                      <option value="scope">Step 3: Architectural Scope (e.g. Surface, Renovation, Full Build)</option>
                    </select>
                  </div>
                )}

                {/* Display Name */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Powder Room or Rooftop Terrace"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Identifier / Slug */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unique Identifier / Slug {editingItem && '(Locked)'}
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(editingItem)}
                    placeholder="e.g. powder-room (auto-generated from name if blank)"
                    value={formData.slug}
                    onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 disabled:bg-slate-100 disabled:text-slate-500 text-slate-900"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Permanent slug used for pricing lookups and inquiry references.
                  </p>
                </div>

                {/* Subtitle / Scope Tag */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subtitle / Badge Tag
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Executive guest suite or Entrance gate hardscape"
                    value={formData.subtitle}
                    onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Architectural Description */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Architectural Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Detail the materials, scope, lighting and architectural execution..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Optional Image URL */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Image URL (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://res.cloudinary.com/... or /images/..."
                    value={formData.imageUrl}
                    onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Display Order */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Order (#)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formData.displayOrder}
                    onChange={(e) => setFormData({ ...formData, displayOrder: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Interior Pricing Range */}
                {formData.category === 'interior' && (
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Baseline Min Price (₹)
                      </label>
                      <input
                        type="number"
                        step={5000}
                        value={formData.baseMinPrice}
                        onChange={(e) => setFormData({ ...formData, baseMinPrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Baseline Max Price (₹)
                      </label>
                      <input
                        type="number"
                        step={5000}
                        value={formData.baseMaxPrice}
                        onChange={(e) => setFormData({ ...formData, baseMaxPrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                      />
                    </div>
                  </div>
                )}

                {/* Active Checkbox */}
                <div className="flex items-center gap-2.5 pt-2">
                  <input
                    type="checkbox"
                    id="option-active-toggle"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-slate-900 border-slate-300 focus:ring-slate-950 cursor-pointer"
                  />
                  <label
                    htmlFor="option-active-toggle"
                    className="text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Enable this option in the customer questionnaire
                  </label>
                </div>

                {/* Modal Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{editingItem ? 'Save Changes' : 'Create Option'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* DELETE / ARCHIVE CONFIRMATION MODAL */}
        {/* ========================================================== */}
        {deleteModalItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="p-6 space-y-4">
                <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="text-center">
                  <h3 className="font-semibold text-base text-slate-900">
                    Delete Option: {deleteModalItem.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">{deleteModalItem.slug}</p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-1.5">
                  <p className="font-medium text-slate-800">Historical Reference Safeguard:</p>
                  <p className="leading-relaxed">
                    If this option has been selected in past customer estimates, it will be <strong>archived &amp; deactivated</strong> to protect historical inquiries. If no inquiries reference it, it will be permanently deleted.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteModalItem(null)}
                    disabled={isDeleting}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={isDeleting}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {isDeleting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Confirm Deletion</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
