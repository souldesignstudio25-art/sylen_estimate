'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  Sparkles,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Star,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Upload,
  Link as LinkIcon,
  X,
  Eye,
  EyeOff,
  Layers,
  RotateCcw,
  Cloud,
  CloudUpload,
  ArrowLeftRight,
  GripVertical,
  Check,
  ChevronLeft,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'

export default function AdminInteriorFinishesPage() {
  const [galleries, setGalleries] = useState<Record<FinishLevel, FinishLevelGallery> | null>(null)
  const [serverGalleries, setServerGalleries] = useState<Record<FinishLevel, FinishLevelGallery> | null>(null)
  const [activeTab, setActiveTab] = useState<FinishLevel>('premium')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(false)

  // Drag and Drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Add Image Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [addMode, setAddMode] = useState<'upload' | 'url'>('upload')
  const [newImageUrl, setNewImageUrl] = useState('')
  const [newImageAlt, setNewImageAlt] = useState('')
  const [newImageIsPrimary, setNewImageIsPrimary] = useState(false)
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)

  // Image Replacement Modal state
  const [replacingImage, setReplacingImage] = useState<FinishLevelImage | null>(null)
  const [replaceFile, setReplaceFile] = useState<File | null>(null)
  const [replaceAlt, setReplaceAlt] = useState('')
  const [replacing, setReplacing] = useState(false)

  // Edit Alt Modal state
  const [editingImage, setEditingImage] = useState<FinishLevelImage | null>(null)

  const fetchGalleries = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const res = await fetch('/api/admin/finishes', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data) {
        setGalleries(JSON.parse(JSON.stringify(payload.data)))
        setServerGalleries(JSON.parse(JSON.stringify(payload.data)))
        setCloudinaryConfigured(Boolean(payload.cloudinaryConfigured))
      } else {
        setError(payload.error || 'Failed to load finish galleries.')
        toast.error('Error loading galleries', { description: payload.error })
      }
    } catch (err) {
      console.error(err)
      setError('An error occurred while loading finish galleries.')
      toast.error('Connection error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchGalleries()
  }, [fetchGalleries])

  // Current active gallery
  const currentGallery = useMemo(() => {
    if (!galleries || !galleries[activeTab]) return null
    return galleries[activeTab]
  }, [galleries, activeTab])

  // Has unsaved changes check
  const isDirty = useMemo(() => {
    if (!galleries || !serverGalleries) return false
    return JSON.stringify(galleries[activeTab]) !== JSON.stringify(serverGalleries[activeTab])
  }, [galleries, serverGalleries, activeTab])

  // Save changes
  async function handleSaveChanges() {
    if (!currentGallery) return
    setSaving(true)
    const toastId = toast.loading('Saving gallery changes...')

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/finishes', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          finishLevel: activeTab,
          gallery: currentGallery,
        }),
      })

      const payload = await res.json()
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Failed to save changes.')

      setServerGalleries((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          [activeTab]: JSON.parse(JSON.stringify(currentGallery)),
        }
      })

      toast.success('Gallery Saved', {
        id: toastId,
        description: `Changes for ${activeTab.toUpperCase()} saved.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setSaving(false)
    }
  }

  // Set Primary Image
  function handleSetPrimary(imageId: string) {
    if (!currentGallery) return
    const updatedImages = currentGallery.images.map((img) => ({
      ...img,
      isPrimary: img.id === imageId,
    }))
    setGalleries((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        [activeTab]: {
          ...currentGallery,
          images: updatedImages,
        },
      }
    })
  }

  // Delete Image
  async function handleDeleteImage(id: string) {
    if (!confirm('Are you sure you want to delete this image?')) return
    const toastId = toast.loading('Removing photo...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/finishes?finishLevel=${activeTab}&imageId=${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed')

      toast.success('Photo Removed', { id: toastId, description: 'Image deleted from gallery.' })
      fetchGalleries()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed'
      toast.error('Delete Failed', { id: toastId, description: msg })
    }
  }

  // Move image up/down
  function handleMove(index: number, direction: 'up' | 'down') {
    if (!currentGallery) return
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= currentGallery.images.length) return

    const newImages = [...currentGallery.images]
    const temp = newImages[index]!
    newImages[index] = newImages[targetIndex]!
    newImages[targetIndex] = temp

    // Update display orders
    newImages.forEach((img, idx) => {
      img.sortOrder = idx + 1
    })

    setGalleries((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        [activeTab]: {
          ...currentGallery,
          images: newImages,
        },
      }
    })
  }

  // Handle Add Images
  async function handleAddImages(e: React.FormEvent) {
    e.preventDefault()
    setUploading(true)
    const toastId = toast.loading('Uploading photo(s)...')

    try {
      const token = await getAdminIdToken()
      if (addMode === 'upload' && uploadFiles.length > 0) {
        // Upload file via API
        for (const file of uploadFiles) {
          const form = new FormData()
          form.append('file', file)
          form.append('finishLevel', activeTab)
          form.append('altText', newImageAlt || file.name)
          if (newImageIsPrimary) form.append('isPrimary', 'true')

          const res = await fetch('/api/admin/finishes/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: form,
          })
          const data = await res.json()
          if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed')
        }
      } else if (addMode === 'url' && newImageUrl.trim()) {
        const res = await fetch('/api/admin/finishes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            finishLevel: activeTab,
            imageUrl: newImageUrl,
            altText: newImageAlt || 'Interior finish reference',
            isPrimary: newImageIsPrimary,
          }),
        })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Add failed')
      }

      toast.success('Photos Added', { id: toastId, description: 'Added new photo(s) to gallery.' })
      setIsAddModalOpen(false)
      setUploadFiles([])
      setNewImageUrl('')
      setNewImageAlt('')
      fetchGalleries()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed'
      toast.error('Upload Failed', { id: toastId, description: msg })
    } finally {
      setUploading(false)
    }
  }

  return (
    <AdminLayout
      title="Interior Finish Galleries"
      subtitle="Curate the Essential, Premium, and Luxury editorial visual references that appear on the interior estimator cards"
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

          {isDirty && (
            <button
              type="button"
              onClick={handleSaveChanges}
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Order Changes'}</span>
            </button>
          )}
        </div>

        {/* 3 Tier Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200 w-fit">
          {(['essential', 'premium', 'luxury'] as const).map((tier) => {
            const count = galleries ? galleries[tier]?.images?.length || 0 : 0
            const isSelected = activeTab === tier
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setActiveTab(tier)}
                className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition inline-flex items-center gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Sparkles className={`w-3.5 h-3.5 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`} />
                <span>{tier} ({count} Photos)</span>
              </button>
            )
          })}
        </div>

        {/* Gallery Content Area */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                {activeTab.toUpperCase()} FINISH PALETTE
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-1 capitalize font-sans">
                {activeTab} Gallery ({currentGallery?.images?.length || 0} Images)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                The primary photo appears as the default cover card in the customer questionnaire.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="px-4 py-2 text-xs font-bold bg-amber-400 hover:bg-amber-500 text-stone-950 rounded-xl shadow-xs transition inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Photos</span>
              </button>
            </div>
          </div>

          {/* Photo Grid */}
          {loading ? (
            <div className="py-20 text-center text-slate-500">
              <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2" />
              <span className="text-xs uppercase tracking-wider font-semibold">Loading gallery photos...</span>
            </div>
          ) : !currentGallery || currentGallery.images.length === 0 ? (
            <div className="py-16 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <Sparkles className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No photos uploaded for this tier yet.</p>
              <p className="text-xs text-slate-400 mt-1">Click &quot;Upload Photos&quot; to add visual references.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {currentGallery.images.map((img, idx) => (
                <div
                  key={img.id}
                  className={`group relative bg-white border rounded-xl overflow-hidden shadow-xs flex flex-col justify-between transition-all duration-200 ${
                    img.isPrimary ? 'border-amber-400 ring-2 ring-amber-400/20' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Photo Thumbnail */}
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                    <Image
                      src={img.imageUrl}
                      alt={img.altText || 'Interior finish image'}
                      fill
                      className="object-cover transition-transform duration-300 group-hover:scale-102"
                    />
                    {img.isPrimary && (
                      <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500 text-stone-950 shadow-xs inline-flex items-center gap-1">
                        <Star className="w-2.5 h-2.5 fill-current" /> Primary Cover
                      </span>
                    )}
                    <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded bg-black/60 text-white font-mono text-[10px] font-bold">
                      #{idx + 1}
                    </span>
                  </div>

                  {/* Photo Meta & Controls */}
                  <div className="p-3 space-y-2.5">
                    <p className="text-xs text-slate-600 line-clamp-1 font-medium" title={img.altText || ''}>
                      {img.altText || 'No caption added'}
                    </p>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 rounded transition"
                          title="Move Left/Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 'down')}
                          disabled={idx === currentGallery.images.length - 1}
                          className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 rounded transition"
                          title="Move Right/Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!img.isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleSetPrimary(img.id)}
                            className="text-[11px] font-semibold text-amber-700 hover:text-amber-800 transition"
                          >
                            Set Primary
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteImage(img.id)}
                          className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                          title="Delete photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal: Add Photos */}
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">
                  Add Photos to {activeTab.toUpperCase()}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddImages} className="space-y-3.5">
                <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setAddMode('upload')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                      addMode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    File Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddMode('url')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                      addMode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    External URL
                  </button>
                </div>

                {addMode === 'upload' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Select Image File</label>
                    <input
                      type="file"
                      accept="image/*"
                      required
                      onChange={(e) => setUploadFiles(e.target.files ? Array.from(e.target.files) : [])}
                      className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Image URL</label>
                    <input
                      type="url"
                      required
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Caption / Alt Text</label>
                  <input
                    type="text"
                    value={newImageAlt}
                    onChange={(e) => setNewImageAlt(e.target.value)}
                    placeholder="e.g. Italian marble living room finish reference"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="set-primary-checkbox"
                    checked={newImageIsPrimary}
                    onChange={(e) => setNewImageIsPrimary(e.target.checked)}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="set-primary-checkbox" className="text-xs font-medium text-slate-700 cursor-pointer">
                    Set as primary cover photo for this finish tier
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className="px-4 py-1.5 text-xs font-bold text-stone-950 bg-amber-400 hover:bg-amber-500 rounded-lg shadow-xs transition"
                  >
                    {uploading ? 'Processing...' : 'Upload & Save'}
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
