'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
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
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'

export default function AdminFinishesPage() {
  const [galleries, setGalleries] = useState<Record<FinishLevel, FinishLevelGallery> | null>(null)
  const [activeTab, setActiveTab] = useState<FinishLevel>('premium')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Add Image Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [addMode, setAddMode] = useState<'upload' | 'url'>('url')
  const [newImageUrl, setNewImageUrl] = useState('')
  const [newImageAlt, setNewImageAlt] = useState('')
  const [newImageIsPrimary, setNewImageIsPrimary] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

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
        setGalleries(payload.data)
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

  const currentGallery = galleries ? galleries[activeTab] : null

  function updateCurrentImages(newImages: FinishLevelImage[]) {
    if (!galleries || !currentGallery) return
    setGalleries({
      ...galleries,
      [activeTab]: {
        ...currentGallery,
        images: newImages,
      },
    })
  }

  // Set primary
  function handleSetPrimary(id: string) {
    if (!currentGallery) return
    const updated = currentGallery.images.map((img) => ({
      ...img,
      isPrimary: img.id === id,
    }))
    updateCurrentImages(updated)
    toast.info('Primary cover updated', { description: 'Click "Save Gallery Changes" to persist.' })
  }

  // Toggle active
  function handleToggleActive(id: string) {
    if (!currentGallery) return
    const updated = currentGallery.images.map((img) =>
      img.id === id ? { ...img, isActive: !img.isActive } : img
    )
    updateCurrentImages(updated)
  }

  // Move image up / down
  function handleMove(index: number, direction: 'up' | 'down') {
    if (!currentGallery) return
    const list = [...currentGallery.images]
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= list.length) return

    const temp = list[index]!
    list[index] = list[targetIndex]!
    list[targetIndex] = temp

    // Re-assign sortOrder sequentially
    const reordered = list.map((item, idx) => ({ ...item, sortOrder: idx + 1 }))
    updateCurrentImages(reordered)
  }

  // Delete image
  function handleDelete(id: string) {
    if (!currentGallery) return
    if (!confirm('Are you sure you want to remove this image from the gallery?')) return
    const filtered = currentGallery.images
      .filter((img) => img.id !== id)
      .map((item, idx) => ({ ...item, sortOrder: idx + 1 }))

    // If we deleted the primary, make the first one primary
    if (filtered.length > 0 && !filtered.some((i) => i.isPrimary)) {
      filtered[0]!.isPrimary = true
    }

    updateCurrentImages(filtered)
    toast.success('Image removed from list', { description: 'Click "Save Gallery Changes" to persist.' })
  }

  // Save gallery to Firestore
  async function handleSaveGallery() {
    if (!currentGallery) return
    setSaving(true)
    const toastId = toast.loading(`Saving ${currentGallery.name} gallery changes...`)

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/finishes', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(currentGallery),
      })

      const payload = await res.json()
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Failed to save gallery.')

      toast.dismiss(toastId)
      toast.success('Gallery Saved Successfully', {
        description: `${currentGallery.name} gallery changes are immediately live on the estimator.`,
      })
      fetchGalleries()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save gallery.'
      toast.dismiss(toastId)
      toast.error('Save Failed', { description: msg })
    } finally {
      setSaving(false)
    }
  }

  // Add new image
  async function handleAddImageSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!currentGallery) return

    let finalImageUrl = newImageUrl.trim()

    if (addMode === 'upload') {
      if (!uploadFile) {
        toast.warning('Please select an image file to upload.')
        return
      }
      setUploading(true)
      const uploadToastId = toast.loading('Uploading image...')
      try {
        const token = await getAdminIdToken()
        const fd = new FormData()
        fd.append('file', uploadFile)
        fd.append('finishLevel', activeTab)

        const res = await fetch('/api/admin/finishes/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed.')

        finalImageUrl = data.imageUrl
        toast.dismiss(uploadToastId)
        toast.success('Image uploaded successfully')
      } catch (err: unknown) {
        toast.dismiss(uploadToastId)
        toast.error('Upload failed', { description: err instanceof Error ? err.message : 'Error' })
        setUploading(false)
        return
      } finally {
        setUploading(false)
      }
    }

    if (!finalImageUrl) {
      toast.warning('Please provide a valid image URL.')
      return
    }

    const newImage: FinishLevelImage = {
      id: `img-${Date.now()}`,
      imageUrl: finalImageUrl,
      altText: newImageAlt.trim() || `${currentGallery.name} architectural finish reference`,
      sortOrder: currentGallery.images.length + 1,
      isPrimary: newImageIsPrimary || currentGallery.images.length === 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    }

    const nextImages = newImage.isPrimary
      ? currentGallery.images.map((img) => ({ ...img, isPrimary: false })).concat(newImage)
      : [...currentGallery.images, newImage]

    updateCurrentImages(nextImages)
    setIsAddModalOpen(false)
    setNewImageUrl('')
    setNewImageAlt('')
    setNewImageIsPrimary(false)
    setUploadFile(null)
    toast.success('Image added to gallery', { description: 'Click "Save Gallery Changes" to persist.' })
  }

  return (
    <AdminLayout
      title="Finish Level Galleries"
      subtitle="Curate multiple architectural reference images, cover shots, and project visuals for each finish level"
    >
      <div className="space-y-6">
        {/* Top Controls & Finish Tabs */}
        <div className="bg-white border border-[#dcd7cb] p-4 rounded-lg shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Tabs */}
            <div className="flex items-center gap-1.5 bg-[#f7f5f0] p-1 rounded-md text-xs">
              {(
                [
                  { key: 'essential', label: 'Essential' },
                  { key: 'premium', label: 'Premium (Popular)' },
                  { key: 'luxury', label: 'Luxury' },
                ] as const
              ).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`px-4 py-2 rounded font-bold transition text-xs ${
                    activeTab === key
                      ? 'bg-[#1f231d] text-white shadow-sm'
                      : 'text-[#42463b] hover:text-[#1f231d]'
                  }`}
                >
                  {label} ({galleries ? galleries[key]?.images.length || 0 : '—'})
                </button>
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="btn-admin-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold shadow-sm transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Image</span>
              </button>

              <button
                type="button"
                onClick={handleSaveGallery}
                disabled={saving || !currentGallery}
                className="btn-admin-primary inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold shadow-sm transition disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{saving ? 'Saving...' : 'Save Gallery Changes'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fetchGalleries()
                  toast.info('Galleries reloaded')
                }}
                className="btn-admin-secondary p-2 rounded transition"
                title="Refresh from Firestore"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Current Finish Summary Info */}
          {currentGallery && (
            <div className="pt-3 border-t border-[#dedad0] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#575a4f] mb-1">
                  Eyebrow &amp; Designation
                </label>
                <input
                  type="text"
                  value={currentGallery.eyebrow || ''}
                  onChange={(e) => {
                    if (!galleries) return
                    setGalleries({
                      ...galleries,
                      [activeTab]: { ...currentGallery, eyebrow: e.target.value },
                    })
                  }}
                  className="w-full h-9 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d] font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#575a4f] mb-1">
                  Customer Description (Shown on Card)
                </label>
                <input
                  type="text"
                  value={currentGallery.description || ''}
                  onChange={(e) => {
                    if (!galleries) return
                    setGalleries({
                      ...galleries,
                      [activeTab]: { ...currentGallery, description: e.target.value },
                    })
                  }}
                  className="w-full h-9 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Gallery Image Grid */}
        <div className="bg-white border border-[#dcd7cb] rounded-lg p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#dedad0]">
            <div>
              <h3 className="text-sm font-bold text-[#1f231d] uppercase tracking-wider">
                {currentGallery?.name} Image Carousel Sequence
              </h3>
              <p className="text-xs text-[#575a4f]">
                Images are shown in the swipeable carousel in exact numerical order. The primary image is the default cover.
              </p>
            </div>
            <span className="text-xs font-bold text-[#736046]">
              {currentGallery?.images.length || 0} Total Images
            </span>
          </div>

          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-[#575a4f] space-y-3">
              <div className="w-6 h-6 border-2 border-[#1f231d] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs uppercase tracking-wider font-semibold">Loading finish images...</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-xs text-rose-700 bg-rose-50 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : !currentGallery || currentGallery.images.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#575a4f] space-y-3">
              <Layers className="w-8 h-8 mx-auto text-[#736046]" />
              <p className="font-bold text-sm text-[#1f231d]">No images configured for {activeTab}.</p>
              <p className="max-w-md mx-auto text-xs text-[#42463b]">
                Add architectural reference images using the &ldquo;Add Image&rdquo; button above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentGallery.images.map((img, index) => (
                <div
                  key={img.id}
                  className={`bg-[#faf9f6] border rounded-lg overflow-hidden flex flex-col justify-between transition shadow-sm ${
                    img.isPrimary ? 'border-[#736046] ring-1 ring-[#736046]' : 'border-[#dcd7cb]'
                  } ${!img.isActive ? 'opacity-55' : ''}`}
                >
                  {/* Image Container with Badges */}
                  <div className="relative aspect-[16/10] bg-[#eae7de] overflow-hidden">
                    <Image
                      src={img.imageUrl}
                      alt={img.altText || 'Finish Reference'}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover"
                      unoptimized={img.imageUrl.startsWith('data:')}
                    />

                    {/* Sequence Badge */}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white font-mono text-[10px] font-bold">
                      #{index + 1}
                    </span>

                    {/* Primary Badge */}
                    {img.isPrimary && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#736046] text-white text-[10px] font-bold flex items-center gap-1 shadow">
                        <Star className="w-3 h-3 fill-current" /> Cover Photo
                      </span>
                    )}

                    {/* Inactive Badge */}
                    {!img.isActive && (
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-amber-800 text-white text-[10px] font-bold">
                        Hidden from Customers
                      </span>
                    )}
                  </div>

                  {/* Image Details */}
                  <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#1f231d] text-xs line-clamp-2">
                        {img.altText || 'No descriptive alt text'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setEditingImage(img)}
                        className="text-[11px] text-[#736046] hover:underline font-bold mt-1 inline-block"
                      >
                        Edit caption / alt text
                      </button>
                    </div>

                    {/* Action Bar */}
                    <div className="pt-3 border-t border-[#dedad0] flex items-center justify-between gap-1">
                      {/* Reorder Buttons */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMove(index, 'up')}
                          className="btn-admin-secondary p-1 rounded disabled:opacity-30"
                          title="Move earlier in carousel"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === currentGallery.images.length - 1}
                          onClick={() => handleMove(index, 'down')}
                          className="btn-admin-secondary p-1 rounded disabled:opacity-30"
                          title="Move later in carousel"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Primary / Toggle / Delete */}
                      <div className="flex items-center gap-1.5">
                        {!img.isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleSetPrimary(img.id)}
                            className="btn-admin-secondary px-2 py-1 rounded text-[10px] font-bold"
                            title="Make this the cover image"
                          >
                            Set Cover
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleActive(img.id)}
                          className="btn-admin-secondary p-1 rounded"
                          title={img.isActive ? 'Hide image' : 'Show image'}
                        >
                          {img.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(img.id)}
                          className="btn-admin-danger p-1 rounded"
                          title="Remove image from gallery"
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

        {/* Add Image Modal */}
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-xl w-full max-w-md p-6 animate-in fade-in-50 zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-[#dedad0] mb-4">
                <div>
                  <h3 className="font-serif text-base font-bold text-[#1f231d]">
                    Add Image to {currentGallery?.name}
                  </h3>
                  <p className="text-xs text-[#575a4f]">Upload a photo or provide an external image URL.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1 text-[#575a4f] hover:text-[#1f231d]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Source Toggle */}
              <div className="flex items-center gap-2 mb-4 bg-[#f7f5f0] p-1 rounded text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setAddMode('url')}
                  className={`flex-1 py-1.5 rounded transition ${
                    addMode === 'url' ? 'bg-[#1f231d] text-white shadow-sm' : 'text-[#42463b]'
                  }`}
                >
                  Image URL / CDN
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('upload')}
                  className={`flex-1 py-1.5 rounded transition ${
                    addMode === 'upload' ? 'bg-[#1f231d] text-white shadow-sm' : 'text-[#42463b]'
                  }`}
                >
                  Upload File
                </button>
              </div>

              <form onSubmit={handleAddImageSubmit} className="space-y-4 text-xs">
                {addMode === 'url' ? (
                  <div>
                    <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                      Direct Image URL
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://images.unsplash.com/photo-..."
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                      Select Image File (Max 10MB)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      required
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                      className="w-full p-2 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                    Image Caption / Alt Text
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Master suite with fluted wall paneling and warm architectural lighting"
                    value={newImageAlt}
                    onChange={(e) => setNewImageAlt(e.target.value)}
                    className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-2 cursor-pointer p-2.5 bg-[#faf9f6] border border-[#dcd7cb] rounded">
                    <input
                      type="checkbox"
                      checked={newImageIsPrimary}
                      onChange={(e) => setNewImageIsPrimary(e.target.checked)}
                      className="w-4 h-4 text-[#1f231d]"
                    />
                    <span className="font-semibold text-xs text-[#1f231d]">
                      Set as primary cover photo for {currentGallery?.name}
                    </span>
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#dedad0]">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="btn-admin-secondary px-4 py-2 rounded font-semibold text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading}
                    className="btn-admin-primary px-4 py-2 rounded font-bold text-xs"
                  >
                    {uploading ? 'Uploading...' : 'Add to Gallery'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Alt Modal */}
        {editingImage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-xl w-full max-w-md p-6 animate-in fade-in-50 zoom-in-95 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#dedad0]">
                <h3 className="font-serif text-base font-bold text-[#1f231d]">Edit Image Caption</h3>
                <button
                  type="button"
                  onClick={() => setEditingImage(null)}
                  className="p-1 text-[#575a4f] hover:text-[#1f231d]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                  Accessible Description (Alt Text)
                </label>
                <textarea
                  rows={3}
                  value={editingImage.altText}
                  onChange={(e) => setEditingImage({ ...editingImage, altText: e.target.value })}
                  className="w-full p-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#dedad0]">
                <button
                  type="button"
                  onClick={() => setEditingImage(null)}
                  className="btn-admin-secondary px-4 py-2 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!currentGallery) return
                    const updated = currentGallery.images.map((img) =>
                      img.id === editingImage.id ? { ...img, altText: editingImage.altText } : img
                    )
                    updateCurrentImages(updated)
                    setEditingImage(null)
                    toast.success('Caption updated', { description: 'Click "Save Gallery Changes" to persist.' })
                  }}
                  className="btn-admin-primary px-4 py-2 rounded text-xs font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
