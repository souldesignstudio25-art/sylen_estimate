'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { AdminLayout } from '@/components/admin/admin-layout'
import type { EstimatorOptionItem, OptionCategory, ExteriorOptionGroup } from '@/types'
import type { ExteriorServiceConfig, ExteriorServiceType } from '@/types/exterior'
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
  Ruler,
  Hammer,
  PenTool,
  ShieldAlert,
} from 'lucide-react'

export default function AdminSpacesPage() {
  const [activeTab, setActiveTab] = useState<OptionCategory>('interior')
  const [options, setOptions] = useState<EstimatorOptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  // Exterior Services State (3 Main Services)
  const [exteriorServices, setExteriorServices] = useState<ExteriorServiceConfig[]>([])
  const [loadingServices, setLoadingServices] = useState(false)
  const [editingService, setEditingService] = useState<ExteriorServiceConfig | null>(null)
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false)
  const [isSavingService, setIsSavingService] = useState(false)

  // Filters & Search (for Interior)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Create / Edit Modal State (Interior Options)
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
    if (category === 'exterior') return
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

  // Fetch Exterior 3 Services
  const fetchExteriorServices = useCallback(async () => {
    setLoadingServices(true)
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
        throw new Error(payload.error || 'Failed to fetch exterior services')
      }
    } catch (err: unknown) {
      console.error('Failed to load exterior services:', err)
      toast.error('Network Error', { description: 'Could not load exterior services.' })
    } finally {
      setLoadingServices(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'interior') {
      fetchOptions('interior')
    } else {
      fetchExteriorServices()
    }
  }, [activeTab, fetchOptions, fetchExteriorServices])

  // Filtered Interior Options computation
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

      return true
    })
  }, [options, searchQuery, statusFilter])

  // Exterior Service Edit Handlers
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
      await fetchExteriorServices()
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
          description: 'Cannot disable all three services. At least one Exterior service must remain active.',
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

  // Open Create Modal for Interior
  function handleOpenCreate() {
    setEditingItem(null)
    setFormData({
      name: '',
      slug: '',
      category: 'interior',
      group: 'type',
      subtitle: '',
      description: '',
      imageUrl: '',
      displayOrder: options.length + 1,
      baseMinPrice: 150000,
      baseMaxPrice: 300000,
      isActive: true,
    })
    setIsModalOpen(true)
  }

  // Open Edit Modal for Interior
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
      baseMinPrice: item.baseMinPrice || 150000,
      baseMaxPrice: item.baseMaxPrice || 300000,
      isActive: item.isActive,
    })
    setIsModalOpen(true)
  }

  // Submit Create or Edit Form for Interior
  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault()
    setIsSubmitting(true)
    const toastId = toast.loading(editingItem ? 'Updating option...' : 'Creating option...')

    try {
      const token = await getAdminIdToken()
      if (!token) {
        throw new Error('Authentication required. Please log in again.')
      }

      if (editingItem) {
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
              name: formData.name,
              subtitle: formData.subtitle,
              description: formData.description,
              imageUrl: formData.imageUrl,
              displayOrder: Number(formData.displayOrder),
              baseMinPrice: Number(formData.baseMinPrice),
              baseMaxPrice: Number(formData.baseMaxPrice),
              isActive: formData.isActive,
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
      await fetchOptions('interior')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save operation failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Toggle Active / Inactive Status for Interior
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

  // Delete or Archive with Safe Protection Check for Interior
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
      await fetchOptions('interior')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Deletion failed'
      toast.error('Deletion Failed', { id: toastId, description: msg })
    } finally {
      setIsDeleting(false)
    }
  }

  // Restore architectural standard defaults for Interior
  async function handleSeedDefaults() {
    setSyncing(true)
    const toastId = toast.loading(`Synchronizing standard interior spaces...`)

    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required.')

      const res = await fetch('/api/admin/spaces', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'seed',
          category: 'interior',
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Synchronization failed.')

      toast.success('Sync Complete', {
        id: toastId,
        description: data.message || 'Interior spaces catalog restored to defaults.',
      })

      await fetchOptions('interior')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed'
      toast.error('Sync Failed', { id: toastId, description: msg })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <AdminLayout title="Space Options & Services">
      <div className="space-y-6 max-w-7xl">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Space Options &amp; Services
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Configure available customer-facing spaces, services, display order and active statuses.
            </p>
          </div>
        </div>

        {/* Category Navigation Tabs */}
        <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200 w-fit">
          <button
            onClick={() => setActiveTab('interior')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition inline-flex items-center gap-2 cursor-pointer ${
              activeTab === 'interior'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Interior Spaces (13 Spaces)</span>
          </button>
          <button
            onClick={() => setActiveTab('exterior')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition inline-flex items-center gap-2 cursor-pointer ${
              activeTab === 'exterior'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Trees className="w-4 h-4" />
            <span>Exterior Services (3 Configured)</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: INTERIOR SPACES CATALOG */}
        {/* ======================================================== */}
        {activeTab === 'interior' && (
          <div className="space-y-6">
            {/* Action & Filter Toolbar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                    <span>Interior Space Catalog</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 mt-1">
                    Interior Spaces ({options.length} Configured)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Active spaces appear under &quot;Customize&quot; during the customer Interior journey.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleSeedDefaults}
                    disabled={syncing}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                    title="Sync architectural default interior spaces"
                  >
                    {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                    <span>Restore Defaults</span>
                  </button>
                  <button
                    onClick={handleOpenCreate}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Add Interior Space</span>
                  </button>
                </div>
              </div>

              {/* Search & Filter Bar */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search interior spaces by name, description, or slug..."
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
                      <th className="py-3 px-4 hidden md:table-cell">Subtitle &amp; Description</th>
                      <th className="py-3 px-4">Baseline Price</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="py-14 text-center text-slate-500">
                          <div className="flex flex-col items-center gap-2">
                            <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
                            <span>Loading interior options...</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredOptions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-500">
                          <div className="flex flex-col items-center gap-2">
                            <Layers className="w-6 h-6 text-slate-400 opacity-60" />
                            <span className="font-semibold text-sm text-slate-800">No options match your criteria</span>
                            <p className="text-xs text-slate-500">
                              {searchQuery
                                ? 'Try refining your search keyword or clearing filters.'
                                : 'Click "Add Interior Space" or "Restore Defaults" to begin.'}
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
                          <td className="py-3 px-4 hidden md:table-cell max-w-sm">
                            {item.subtitle && (
                              <div className="font-medium text-amber-700 text-[11px] mb-0.5">
                                {item.subtitle}
                              </div>
                            )}
                            <div className="text-slate-500 truncate" title={item.description}>
                              {item.description}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700">
                            {item.baseMinPrice && item.baseMaxPrice ? (
                              <span>
                                ₹{item.baseMinPrice.toLocaleString('en-IN')} – ₹{item.baseMaxPrice.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Matrix priced</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => handleToggleStatus(item)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer ${
                                item.isActive
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                              }`}
                              title={item.isActive ? 'Click to disable' : 'Click to enable'}
                            >
                              {item.isActive ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                              <span>{item.isActive ? 'Active' : 'Disabled'}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleOpenEdit(item)}
                                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                                title="Edit option"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteModalItem(item)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Delete or Archive"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: EXTERIOR SERVICES (3 CONFIGURED) */}
        {/* ======================================================== */}
        {activeTab === 'exterior' && (
          <div className="space-y-6">
            {/* Header Toolbar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-2">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <Trees className="w-3.5 h-3.5 text-slate-400" />
                    <span>Exterior Services</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 mt-1">
                    Exterior Services (3 Configured)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manage the three services available in the Exterior Cost Estimator.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={fetchExteriorServices}
                    disabled={loadingServices}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingServices ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Three Services Grid Cards */}
            {loadingServices ? (
              <div className="py-14 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
                <div className="flex flex-col items-center gap-2">
                  <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
                  <span>Loading exterior services...</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {exteriorServices.map((service, idx) => {
                  const IconComponent =
                    service.id === 'customization-rooms'
                      ? Ruler
                      : service.id === 'construction-cost'
                      ? Hammer
                      : PenTool

                  return (
                    <div
                      key={service.id}
                      className={`bg-white border rounded-xl p-5 flex flex-col justify-between shadow-xs transition-all duration-200 ${
                        service.isActive
                          ? 'border-slate-200 hover:border-slate-400'
                          : 'border-slate-200/60 bg-slate-50/50 opacity-70'
                      }`}
                    >
                      <div>
                        {/* Top Meta: Order + Badge + Status */}
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-800">
                              <IconComponent className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-slate-400 font-mono">
                                0{idx + 1}
                              </span>
                              <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/60">
                                {service.badge}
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
                            title={service.isActive ? 'Click to disable service' : 'Click to enable service'}
                          >
                            {service.isActive ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                            <span>{service.isActive ? 'Active' : 'Disabled'}</span>
                          </button>
                        </div>

                        {/* Subtitle */}
                        {service.subtitle && (
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                            {service.subtitle}
                          </div>
                        )}

                        {/* Title */}
                        <h3 className="text-base font-bold text-slate-900 tracking-tight">
                          {service.name}
                        </h3>

                        {/* Internal Identifier */}
                        <div className="mt-1 font-mono text-[10px] text-slate-400">
                          ID: <span className="font-semibold text-slate-600">{service.id}</span>
                        </div>

                        {/* Description */}
                        <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                          {service.description}
                        </p>
                      </div>

                      {/* Footer Actions */}
                      <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          Order: <strong className="text-slate-700 font-mono">{service.displayOrder}</strong>
                        </span>

                        <button
                          type="button"
                          onClick={() => handleOpenEditService(service)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* EDIT EXTERIOR SERVICE MODAL */}
        {/* ========================================================== */}
        {isServiceModalOpen && editingService && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-base text-slate-900">
                    Edit Exterior Service: {editingService.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Identifier: <code className="font-mono text-slate-700">{editingService.id}</code> (Locked)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveService} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingService.name}
                    onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subtitle Tag
                  </label>
                  <input
                    type="text"
                    value={editingService.subtitle}
                    onChange={(e) => setEditingService({ ...editingService, subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Badge Category
                  </label>
                  <input
                    type="text"
                    value={editingService.badge}
                    onChange={(e) => setEditingService({ ...editingService, badge: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editingService.description}
                    onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900 leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Display Order
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={editingService.displayOrder}
                      onChange={(e) =>
                        setEditingService({ ...editingService, displayOrder: Number(e.target.value) || 1 })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                    />
                  </div>

                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingService.isActive}
                        onChange={(e) =>
                          setEditingService({ ...editingService, isActive: e.target.checked })
                        }
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-950"
                      />
                      <span>Active in Customer Journey</span>
                    </label>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsServiceModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingService}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition"
                  >
                    {isSavingService ? 'Saving...' : 'Save Service'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* CREATE / EDIT MODAL FOR INTERIOR */}
        {/* ========================================================== */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-base text-slate-900">
                    {editingItem
                      ? `Edit Interior Space: ${formData.name}`
                      : 'Add New Interior Space'}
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
                {/* Display Name */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Powder Room or Study"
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
                    placeholder="e.g. Executive guest suite"
                    value={formData.subtitle}
                    onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Detailed Scope Description *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Explain what finishes, cabinetry or architectural inclusions this covers..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                  />
                </div>

                {/* Baseline Price Range */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Baseline Min Price (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={formData.baseMinPrice}
                      onChange={(e) =>
                        setFormData({ ...formData, baseMinPrice: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Baseline Max Price (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={formData.baseMaxPrice}
                      onChange={(e) =>
                        setFormData({ ...formData, baseMaxPrice: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                    />
                  </div>
                </div>

                {/* Display Order & Active Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Display Order Sequence
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formData.displayOrder}
                      onChange={(e) =>
                        setFormData({ ...formData, displayOrder: Number(e.target.value) || 1 })
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-slate-950 text-slate-900"
                    />
                  </div>
                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-950"
                      />
                      <span>Active in Customer Journey</span>
                    </label>
                  </div>
                </div>

                {/* Modal Actions */}
                <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition"
                  >
                    {isSubmitting ? 'Saving...' : editingItem ? 'Update Option' : 'Create Option'}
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
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-base text-slate-900">
                    Remove {deleteModalItem.name}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    If this option has historical customer enquiries attached, it will be automatically{' '}
                    <strong className="text-slate-700">Archived</strong> to preserve audit logs rather than permanently deleted.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600 font-mono">
                slug: {deleteModalItem.slug} | category: {deleteModalItem.category}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteModalItem(null)}
                  disabled={isDeleting}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="px-4 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer transition"
                >
                  {isDeleting ? 'Processing...' : 'Confirm Remove'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
