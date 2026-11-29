'use client'

import React, { useState, useEffect } from 'react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { DEFAULT_CUSTOM_SPACES } from '@/lib/spaces/defaults'
import type { CustomSpaceItem } from '@/types'
import { toast } from '@/lib/notifications/toast'
import { auth } from '@/lib/firebase/client'
import {
  LayoutGrid,
  Check,
  X,
  Edit2,
  RefreshCw,
  PlusCircle,
  Eye,
  EyeOff,
  Sparkles,
  Save,
  RotateCcw,
} from 'lucide-react'

export default function AdminSpacesPage() {
  const [spaces, setSpaces] = useState<CustomSpaceItem[]>(DEFAULT_CUSTOM_SPACES)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [editingSpace, setEditingSpace] = useState<CustomSpaceItem | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  async function fetchSpaces() {
    try {
      const user = auth?.currentUser
      const token = user ? await user.getIdToken() : ''
      const res = await fetch('/api/admin/spaces', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (data.success && Array.isArray(data.data)) {
        setSpaces(data.data)
      }
    } catch (err) {
      console.error('Failed to load custom spaces:', err)
      toast.error('Network Error', { description: 'Could not load custom spaces.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSpaces()
  }, [])

  async function handleToggleStatus(space: CustomSpaceItem) {
    const newStatus = !space.isActive
    const toastId = toast.loading(`${newStatus ? 'Activating' : 'Deactivating'} ${space.name}...`)

    try {
      const user = auth?.currentUser
      const token = user ? await user.getIdToken() : ''
      const res = await fetch('/api/admin/spaces', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          spaceId: space.id,
          updates: { isActive: newStatus },
        }),
      })

      const data = await res.json()
      if (data.success) {
        setSpaces((prev) =>
          prev.map((s) => (s.id === space.id ? { ...s, isActive: newStatus } : s))
        )
        toast.success(newStatus ? 'Space Activated' : 'Space Deactivated', {
          id: toastId,
          description: `${space.name} will ${newStatus ? 'now appear' : 'be hidden'} in the customer questionnaire.`,
        })
      } else {
        throw new Error(data.error || 'Failed to update space.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Update failed'
      toast.error('Update Failed', { id: toastId, description: msg })
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editingSpace) return

    setSavingEdit(true)
    const toastId = toast.loading(`Saving modifications for ${editingSpace.name}...`)

    try {
      const user = auth?.currentUser
      const token = user ? await user.getIdToken() : ''
      const res = await fetch('/api/admin/spaces', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          spaceId: editingSpace.id,
          updates: {
            name: editingSpace.name,
            subtitle: editingSpace.subtitle,
            description: editingSpace.description,
            order: Number(editingSpace.order),
            baseMinPrice: Number(editingSpace.baseMinPrice || 0),
            baseMaxPrice: Number(editingSpace.baseMaxPrice || 0),
            isActive: editingSpace.isActive,
          },
        }),
      })

      const data = await res.json()
      if (data.success) {
        setSpaces((prev) =>
          prev.map((s) => (s.id === editingSpace.id ? { ...editingSpace } : s))
        )
        toast.success('Space Saved', {
          id: toastId,
          description: `Modifications for ${editingSpace.name} have been committed to Firestore.`,
        })
        setEditingSpace(null)
      } else {
        throw new Error(data.error || 'Save failed')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleSeedSpaces() {
    if (
      !confirm(
        'Synchronize all 13 custom architectural spaces to Firestore? Existing spaces will be updated to standard baseline defaults.'
      )
    ) {
      return
    }

    setSyncing(true)
    const toastId = toast.loading('Synchronizing 13 standard spaces to Firestore...')

    try {
      const user = auth?.currentUser
      const token = user ? await user.getIdToken() : ''
      const res = await fetch('/api/admin/spaces', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })

      const data = await res.json()
      if (data.success) {
        toast.success('Spaces Synchronized', {
          id: toastId,
          description: 'All 13 custom spaces are active and populated in Firestore.',
        })
        await fetchSpaces()
      } else {
        throw new Error(data.error || 'Sync failed')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to sync spaces'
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
      title="Custom Space Options"
      subtitle="Manage the 13 architectural spaces presented to clients when customizing individual rooms."
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Controls Bar */}
        <div className="bg-white border border-[#dcd7cb] rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#736046]">
              <LayoutGrid className="w-4 h-4 text-[#736046]" />
              <span>Architectural Space Matrix</span>
            </div>
            <h2 className="text-xl font-serif font-bold text-[#1f231d] mt-1">
              Custom Space Catalog ({spaces.length} Spaces)
            </h2>
            <p className="text-xs text-[#42463b] mt-0.5">
              Active spaces are selectable by clients choosing &quot;Customize&quot; under Interior Space Type.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSeedSpaces}
              disabled={syncing}
              className="btn-admin-secondary px-4 py-2 text-xs rounded-lg flex items-center gap-1.5"
              title="Seed all 13 standard architectural spaces to Firestore"
            >
              {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>Sync Standard 13 Spaces</span>
            </button>
          </div>
        </div>

        {/* Spaces List Table */}
        <div className="bg-white border border-[#dcd7cb] rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f7f5f0] border-b border-[#dcd7cb] text-[#42463b] uppercase tracking-wider font-bold">
                  <th className="py-3.5 px-4 w-12 text-center">#</th>
                  <th className="py-3.5 px-4">Space Name</th>
                  <th className="py-3.5 px-4 hidden md:table-cell">Subtitle & Architectural Scope</th>
                  <th className="py-3.5 px-4">Baseline Range</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ebe8df]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#42463b]">
                      <div className="flex flex-col items-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-[#736046]" />
                        <span>Loading space options...</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  spaces.map((space) => (
                    <tr
                      key={space.id}
                      className={`hover:bg-[#faf9f5] transition-colors ${
                        !space.isActive ? 'opacity-60 bg-[#fbfbfa]' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 text-center font-bold text-[#736046]">
                        {space.order}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-sm text-[#1f231d]">{space.name}</div>
                        <div className="font-mono text-[10px] text-[#736046]">{space.id}</div>
                      </td>
                      <td className="py-3.5 px-4 hidden md:table-cell max-w-xs">
                        <div className="font-medium text-[#1f231d]">{space.subtitle}</div>
                        <div className="text-[11px] text-[#42463b] line-clamp-1">{space.description}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#1f231d]">
                        {formatPrice(space.baseMinPrice)} – {formatPrice(space.baseMaxPrice)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleToggleStatus(space)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase transition-colors ${
                            space.isActive
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-stone-200 text-stone-700 border border-stone-300'
                          }`}
                        >
                          {space.isActive ? (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Disabled</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => setEditingSpace(space)}
                          className="btn-admin-secondary px-2.5 py-1 text-xs rounded inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit Modal */}
        {editingSpace && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl border border-[#dcd7cb] shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-6 py-4 bg-[#f7f5f0] border-b border-[#dcd7cb] flex items-center justify-between">
                <div>
                  <h3 className="font-serif font-bold text-lg text-[#1f231d]">
                    Edit Custom Space: {editingSpace.name}
                  </h3>
                  <p className="text-xs text-[#736046] font-mono">{editingSpace.id}</p>
                </div>
                <button
                  onClick={() => setEditingSpace(null)}
                  className="p-1 rounded-md text-[#42463b] hover:bg-[#ebe8df]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editingSpace.name}
                    onChange={(e) => setEditingSpace({ ...editingSpace, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:border-[#736046] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Subtitle / Scope Tag
                  </label>
                  <input
                    type="text"
                    required
                    value={editingSpace.subtitle}
                    onChange={(e) => setEditingSpace({ ...editingSpace, subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:border-[#736046] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                    Architectural Description
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editingSpace.description}
                    onChange={(e) => setEditingSpace({ ...editingSpace, description: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:border-[#736046] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                      Baseline Min Price (₹)
                    </label>
                    <input
                      type="number"
                      step={5000}
                      value={editingSpace.baseMinPrice || 0}
                      onChange={(e) => setEditingSpace({ ...editingSpace, baseMinPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:border-[#736046] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#42463b] mb-1">
                      Baseline Max Price (₹)
                    </label>
                    <input
                      type="number"
                      step={5000}
                      value={editingSpace.baseMaxPrice || 0}
                      onChange={(e) => setEditingSpace({ ...editingSpace, baseMaxPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-[#dcd7cb] rounded-md focus:border-[#736046] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="space-active-toggle"
                    checked={editingSpace.isActive}
                    onChange={(e) => setEditingSpace({ ...editingSpace, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-[#1f231d] border-[#dcd7cb] focus:ring-[#736046]"
                  />
                  <label htmlFor="space-active-toggle" className="text-xs font-bold uppercase tracking-wider text-[#1f231d]">
                    Enable this space in the customer questionnaire
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#ebe8df]">
                  <button
                    type="button"
                    onClick={() => setEditingSpace(null)}
                    className="btn-admin-secondary px-4 py-2 text-xs rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="btn-admin-primary px-5 py-2 text-xs rounded-lg flex items-center gap-1.5"
                  >
                    {savingEdit ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save Changes</span>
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
