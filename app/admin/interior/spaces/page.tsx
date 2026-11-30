'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { AdminLayout } from '@/components/admin/admin-layout'
import type { EstimatorOptionItem, OptionCategory, ExteriorOptionGroup } from '@/types'
import { toast } from '@/lib/notifications/toast'
import { getAdminIdToken } from '@/lib/auth/client'
import {
  LayoutGrid,
  Home,
  PlusCircle,
  Search,
  Filter,
  Check,
  X,
  Edit2,
  Trash2,
  RefreshCw,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  ArrowUpDown,
  ChevronLeft,
} from 'lucide-react'

export default function AdminInteriorSpacesPage() {
  const [options, setOptions] = useState<EstimatorOptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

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

  // Fetch Options
  const fetchOptions = useCallback(async () => {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return
      const res = await fetch('/api/admin/spaces?category=interior&status=all', {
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
      toast.error('Network Error', { description: 'Could not load interior options catalog.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOptions()
  }, [fetchOptions])

  // Filtered Options computation
  const filteredOptions = useMemo(() => {
    return options
      .filter((item) => {
        if (statusFilter === 'active' && !item.isActive) return false
        if (statusFilter === 'inactive' && item.isActive) return false
        if (!searchQuery.trim()) return true
        const q = searchQuery.toLowerCase()
        return (
          item.name.toLowerCase().includes(q) ||
          (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
          item.slug.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => a.displayOrder - b.displayOrder)
  }, [options, searchQuery, statusFilter])

  // Open Create Modal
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
      baseMinPrice: item.baseMinPrice || 150000,
      baseMaxPrice: item.baseMaxPrice || 300000,
      isActive: item.isActive,
    })
    setIsModalOpen(true)
  }

  // Save (Create or Update) Option
  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault()
    if (!formData.name.trim() || !formData.slug.trim()) {
      toast.error('Validation Error', { description: 'Name and unique slug are required.' })
      return
    }

    setIsSubmitting(true)
    const toastId = toast.loading(editingItem ? 'Updating space...' : 'Adding space...')
    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required')

      const isEdit = Boolean(editingItem)
      const url = '/api/admin/spaces'
      const method = isEdit ? 'PUT' : 'POST'

      const payload = isEdit
        ? {
            id: editingItem!.id,
            ...formData,
            displayOrder: Number(formData.displayOrder),
            baseMinPrice: Number(formData.baseMinPrice),
            baseMaxPrice: Number(formData.baseMaxPrice),
          }
        : {
            ...formData,
            displayOrder: Number(formData.displayOrder),
            baseMinPrice: Number(formData.baseMinPrice),
            baseMaxPrice: Number(formData.baseMaxPrice),
          }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save space.')
      }

      toast.success(isEdit ? 'Space Updated' : 'Space Created', {
        id: toastId,
        description: `Successfully saved "${formData.name}".`,
      })

      setIsModalOpen(false)
      await fetchOptions()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Toggle Active/Inactive Status
  async function handleToggleStatus(item: EstimatorOptionItem) {
    const nextStatus = !item.isActive
    const toastId = toast.loading(`${nextStatus ? 'Enabling' : 'Disabling'} ${item.name}...`)
    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required')

      const res = await fetch('/api/admin/spaces', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: item.id,
          isActive: nextStatus,
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update status.')

      toast.success(nextStatus ? 'Space Enabled' : 'Space Disabled', {
        id: toastId,
        description: `${item.name} is now ${nextStatus ? 'active' : 'inactive'}.`,
      })

      setOptions((prev) =>
        prev.map((opt) => (opt.id === item.id ? { ...opt, isActive: nextStatus } : opt))
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Status update failed'
      toast.error('Update Failed', { id: toastId, description: msg })
    }
  }

  // Delete Space
  async function handleDeleteConfirm() {
    if (!deleteModalItem) return
    setIsDeleting(true)
    const toastId = toast.loading(`Deleting ${deleteModalItem.name}...`)
    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required')

      const res = await fetch(`/api/admin/spaces?id=${encodeURIComponent(deleteModalItem.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Deletion failed.')

      toast.success('Space Removed', {
        id: toastId,
        description: `Removed "${deleteModalItem.name}" from catalog.`,
      })

      setDeleteModalItem(null)
      await fetchOptions()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed'
      toast.error('Deletion Failed', { id: toastId, description: msg })
    } finally {
      setIsDeleting(false)
    }
  }

  // Restore Default 13 Spaces
  async function handleSeedDefaults() {
    if (!confirm('Restore default 13 Interior architectural spaces? Existing custom modifications will be synced.')) {
      return
    }

    setSyncing(true)
    const toastId = toast.loading('Syncing architectural defaults...')
    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required')

      const res = await fetch('/api/admin/spaces', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'seed_defaults', category: 'interior' }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Synchronization failed.')

      toast.success('Sync Complete', {
        id: toastId,
        description: data.message || 'Interior spaces catalog restored to defaults.',
      })

      await fetchOptions()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed'
      toast.error('Sync Failed', { id: toastId, description: msg })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <AdminLayout
      title="Interior Space Options"
      subtitle="Configure modular residential zones, room details, and custom space assemblies for the interior estimator"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Breadcrumb back to Interior */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/interior"
            className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Interior Dashboard</span>
          </Link>
        </div>

        {/* Action & Filter Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700">
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Interior Space Catalog</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                Interior Spaces ({options.length} Configured)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Active spaces appear under &quot;Customize (13 Spaces)&quot; during the customer Interior journey.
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
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Interior Space</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-slate-100">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search spaces by title, subtitle, or slug..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500 focus:border-amber-500 bg-slate-50"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                className="py-1.5 px-2.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-medium"
              >
                <option value="all">All Statuses ({options.length})</option>
                <option value="active">Active Only ({options.filter((o) => o.isActive).length})</option>
                <option value="inactive">Disabled Only ({options.filter((o) => !o.isActive).length})</option>
              </select>
            </div>
          </div>
        </div>

        {/* Spaces Grid */}
        {loading ? (
          <div className="py-14 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
            <div className="flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-amber-500" />
              <span>Loading interior spaces...</span>
            </div>
          </div>
        ) : filteredOptions.length === 0 ? (
          <div className="py-12 text-center text-slate-500 bg-white border border-slate-200 rounded-xl">
            <p className="text-sm font-medium">No interior spaces match your filters.</p>
            <p className="text-xs text-slate-400 mt-1">Try resetting your search query or status filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredOptions.map((space) => (
              <div
                key={space.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between shadow-xs transition-all duration-200 ${
                  space.isActive
                    ? 'border-slate-200 hover:border-amber-300 hover:shadow-sm'
                    : 'border-slate-200/60 bg-slate-50/50 opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      #{space.displayOrder}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(space)}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer ${
                        space.isActive
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                      }`}
                    >
                      {space.isActive ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                      <span>{space.isActive ? 'Active' : 'Disabled'}</span>
                    </button>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 tracking-tight">{space.name}</h3>
                  {space.subtitle && (
                    <div className="text-[11px] font-medium text-amber-800 mt-0.5">{space.subtitle}</div>
                  )}
                  <p className="text-xs text-slate-500 mt-2 line-clamp-2">{space.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="font-mono text-[10px] text-slate-400">/{space.slug}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(space)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition"
                      title="Edit Space"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteModalItem(space)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition"
                      title="Delete Space"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal: Add / Edit Space */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">
                  {editingItem ? 'Edit Interior Space' : 'Add New Interior Space'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitForm} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Space Name</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Master Bedroom"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Unique Slug</label>
                    <input
                      type="text"
                      required
                      value={formData.slug}
                      onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                      placeholder="e.g. master-bedroom"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Display Order</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={formData.displayOrder}
                      onChange={(e) => setFormData({ ...formData, displayOrder: parseInt(e.target.value) || 1 })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle / Architectural Scope</label>
                  <input
                    type="text"
                    value={formData.subtitle}
                    onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                    placeholder="e.g. Ensuite sanctuary & walk-in wardrobe"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Comprehensive description of the space inclusions..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500 resize-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="interior-space-active"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="interior-space-active" className="text-xs font-medium text-slate-700 cursor-pointer">
                    Enable this space in the customer Interior estimator
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-1.5 text-xs font-bold text-stone-950 bg-amber-400 hover:bg-amber-500 rounded-lg shadow-xs transition"
                  >
                    {isSubmitting ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Space'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Delete Space */}
        {deleteModalItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Interior Space</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to remove this space?</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 font-mono">
                {deleteModalItem.name} ({deleteModalItem.slug})
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalItem(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  disabled={isDeleting}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition"
                >
                  {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
