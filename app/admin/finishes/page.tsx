'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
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
  Cloud,
  CloudUpload,
  ArrowLeftRight,
  GripVertical,
  Check,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { FinishLevel, FinishLevelGallery, FinishLevelImage } from '@/types'

export default function AdminFinishesPage() {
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

  // Add Image Modal state (supports multiple uploads)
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

  // Migration state
  const [migrating, setMigrating] = useState(false)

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

  const currentGallery = galleries ? galleries[activeTab] : null

  const isDirty = useMemo(() => {
    if (!galleries || !serverGalleries || !currentGallery) return false
    const currentImages = currentGallery.images || []
    const serverImages = serverGalleries[activeTab]?.images || []
    if (currentImages.length !== serverImages.length) return true
    if (currentGallery.eyebrow !== serverGalleries[activeTab]?.eyebrow) return true
    if (currentGallery.description !== serverGalleries[activeTab]?.description) return true
    return JSON.stringify(currentImages) !== JSON.stringify(serverImages)
  }, [galleries, serverGalleries, currentGallery, activeTab])

  function handleDiscardChanges() {
    if (!serverGalleries) return
    setGalleries(JSON.parse(JSON.stringify(serverGalleries)))
    toast.info('Changes discarded', { description: 'Reverted to the last saved configuration.' })
  }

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
    toast.info('Primary cover updated', { description: 'Click "Save Gallery Changes" to publish.' })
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

  // Drag and Drop reordering
  function handleDropReorder(targetIndex: number) {
    if (draggedIndex === null || draggedIndex === targetIndex || !currentGallery) {
      setDraggedIndex(null)
      setDragOverIndex(null)
      return
    }

    const list = [...currentGallery.images]
    const [movedItem] = list.splice(draggedIndex, 1)
    if (!movedItem) return

    list.splice(targetIndex, 0, movedItem)
    const reordered = list.map((item, idx) => ({ ...item, sortOrder: idx + 1 }))

    updateCurrentImages(reordered)
    setDraggedIndex(null)
    setDragOverIndex(null)
    toast.info('Order rearranged', { description: 'Click "Save Gallery Changes" to persist.' })
  }

  // Delete image with immediate persistence to Firestore & Cloudinary
  async function handleDelete(id: string) {
    if (!currentGallery) return
    const imageToDelete = currentGallery.images.find((img) => img.id === id)
    const label = imageToDelete?.altText ? `"${imageToDelete.altText.slice(0, 30)}..."` : 'this image'
    if (
      !confirm(
        `Are you sure you want to permanently delete ${label} from the ${currentGallery.name} gallery? This will immediately remove it from Firestore and Cloudinary.`
      )
    ) {
      return
    }

    const filtered = currentGallery.images
      .filter((img) => img.id !== id)
      .map((item, idx) => ({ ...item, sortOrder: idx + 1 }))

    if (filtered.length > 0 && !filtered.some((i) => i.isPrimary)) {
      filtered[0]!.isPrimary = true
    }

    updateCurrentImages(filtered)

    const toastId = toast.loading('Deleting image from Cloudinary & Firestore...')
    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Authentication required.')

      const res = await fetch(`/api/admin/finishes?finishLevel=${activeTab}&imageId=${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })

      const payload = await res.json()
      if (!res.ok || !payload.success) {
        throw new Error(payload.error || 'Failed to delete image.')
      }

      toast.dismiss(toastId)
      toast.success('Image Deleted Successfully', {
        description: 'The asset was deleted from Cloudinary and Firestore, updating the estimator.',
      })
      await fetchGalleries()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete image.'
      toast.dismiss(toastId)
      toast.error('Deletion Failed', { description: msg })
      await fetchGalleries() // Re-sync in case of partial error
    }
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
      await fetchGalleries()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save gallery.'
      toast.dismiss(toastId)
      toast.error('Save Failed', { description: msg })
    } finally {
      setSaving(false)
    }
  }

  // Add new image(s) with multiple upload support
  async function handleAddImageSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!currentGallery) return

    if (addMode === 'upload') {
      if (uploadFiles.length === 0) {
        toast.warning('Please select at least one image file.')
        return
      }

      setUploading(true)
      const token = await getAdminIdToken()
      let uploadedCount = 0

      for (let i = 0; i < uploadFiles.length; i++) {
        const file = uploadFiles[i]!
        const uploadToastId = toast.loading(
          `Uploading (${i + 1}/${uploadFiles.length}): ${file.name}...`
        )

        try {
          const fd = new FormData()
          fd.append('file', file)
          fd.append('finishLevel', activeTab)
          fd.append('altText', newImageAlt.trim() || `${currentGallery.name} architectural finish`)
          fd.append('isPrimary', String(newImageIsPrimary && i === 0))

          const res = await fetch('/api/admin/finishes/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          })

          const data = await res.json()
          toast.dismiss(uploadToastId)

          if (!res.ok || !data.success) {
            throw new Error(data.error || `Upload failed for ${file.name}.`)
          }

          uploadedCount++
        } catch (uploadErr: unknown) {
          toast.dismiss(uploadToastId)
          const msg = uploadErr instanceof Error ? uploadErr.message : 'Upload failed'
          toast.error(`Upload Failed: ${file.name}`, { description: msg })
        }
      }

      setUploading(false)
      setIsAddModalOpen(false)
      setUploadFiles([])
      setNewImageAlt('')
      setNewImageIsPrimary(false)

      if (uploadedCount > 0) {
        toast.success(
          `${uploadedCount} image(s) uploaded to Cloudinary and published to ${currentGallery.name}.`
        )
        await fetchGalleries()
      }
      return
    }

    // Direct Image URL mode
    const finalImageUrl = newImageUrl.trim()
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
      updatedAt: new Date().toISOString(),
    }

    const nextImages = newImage.isPrimary
      ? currentGallery.images.map((img) => ({ ...img, isPrimary: false })).concat(newImage)
      : [...currentGallery.images, newImage]

    const updatedGallery: FinishLevelGallery = {
      ...currentGallery,
      images: nextImages,
    }

    const saveToastId = toast.loading('Saving to Firestore...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/finishes', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updatedGallery),
      })
      const payload = await res.json()
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Failed to save gallery.')

      toast.dismiss(saveToastId)
      toast.success('Image Added & Published Live', {
        description: `${currentGallery.name} gallery updated in Firestore and live on the estimator.`,
      })
      setIsAddModalOpen(false)
      setNewImageUrl('')
      setNewImageAlt('')
      setNewImageIsPrimary(false)
      await fetchGalleries()
    } catch (err: unknown) {
      toast.dismiss(saveToastId)
      const msg = err instanceof Error ? err.message : 'Failed to save gallery.'
      toast.error('Save Failed', { description: msg })
    }
  }

  // Handle in-place Image Replacement
  async function handleReplaceSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!replacingImage || !replaceFile || !currentGallery) return

    setReplacing(true)
    const replaceToastId = toast.loading('Replacing image on Cloudinary & Firestore...')

    try {
      const token = await getAdminIdToken()
      const fd = new FormData()
      fd.append('file', replaceFile)
      fd.append('finishLevel', activeTab)
      fd.append('replaceImageId', replacingImage.id)
      fd.append('altText', replaceAlt.trim() || replacingImage.altText)

      const res = await fetch('/api/admin/finishes/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      })

      const data = await res.json()
      toast.dismiss(replaceToastId)

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to replace image.')
      }

      toast.success('Image Replaced Successfully', {
        description: 'New asset uploaded to Cloudinary, replacing the previous photo in-place.',
      })
      setReplacingImage(null)
      setReplaceFile(null)
      setReplaceAlt('')
      await fetchGalleries()
    } catch (replaceErr: unknown) {
      toast.dismiss(replaceToastId)
      const msg = replaceErr instanceof Error ? replaceErr.message : 'Replacement error'
      toast.error('Replacement Failed', { description: msg })
    } finally {
      setReplacing(false)
    }
  }

  // Handle Cloudinary Migration
  async function handleRunMigration() {
    if (!confirm('Run Cloudinary migration across Essential, Premium, and Luxury galleries? This will upload unmigrated images to Cloudinary and update Firestore.')) {
      return
    }

    setMigrating(true)
    const migToastId = toast.loading('Running Cloudinary image migration...')

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/finishes/migrate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      toast.dismiss(migToastId)

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Migration failed.')
      }

      toast.success('Cloudinary Migration Complete', {
        description: `Checked: ${data.report.totalChecked}, Migrated: ${data.report.newlyMigrated}, Already Cloudinary: ${data.report.alreadyMigrated}`,
      })
      await fetchGalleries()
    } catch (err: unknown) {
      toast.dismiss(migToastId)
      const msg = err instanceof Error ? err.message : 'Migration failed'
      toast.error('Migration Failed', { description: msg })
    } finally {
      setMigrating(false)
    }
  }

  return (
    <AdminLayout
      title="Finish Level Galleries"
      subtitle="Curate multiple architectural reference images, Cloudinary cover shots, and project visuals for each finish level"
    >
      <div className="space-y-6">
        {/* Unsaved Changes Alert Banner */}
        {isDirty && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-2 text-amber-950 font-medium">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                You have unsaved changes in the <strong>{currentGallery?.name}</strong> gallery. Click <strong>Save Changes Now</strong> to publish them live to the customer estimator.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDiscardChanges}
                className="btn-admin-secondary px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={handleSaveGallery}
                disabled={saving}
                className="btn-admin-primary px-3.5 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 shadow-sm"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{saving ? 'Saving...' : 'Save Changes Now'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Top Controls & Cloudinary Status Bar */}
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

            {/* Cloudinary Status Indicator & Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {cloudinaryConfigured ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold">
                  <Cloud className="w-3.5 h-3.5 text-sky-600" />
                  <span>Cloudinary Connected</span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold"
                  title="Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Vercel"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Cloudinary Config Pending</span>
                </span>
              )}

              {cloudinaryConfigured && (
                <button
                  type="button"
                  onClick={handleRunMigration}
                  disabled={migrating}
                  className="btn-admin-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold shadow-sm transition"
                  title="Migrate legacy images to Cloudinary"
                >
                  <CloudUpload className="w-3.5 h-3.5 text-sky-600" />
                  <span>{migrating ? 'Migrating...' : 'Migrate to Cloudinary'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="btn-admin-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold shadow-sm transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Image(s)</span>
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
                  toast.info('Galleries reloaded from Firestore')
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

        {/* Gallery Image Grid with Drag-and-Drop */}
        <div className="bg-white border border-[#dcd7cb] rounded-lg p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#dedad0] gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1f231d] uppercase tracking-wider flex items-center gap-2">
                <span>{currentGallery?.name} Image Carousel Sequence</span>
                <span className="text-[10px] font-normal lowercase bg-[#f7f5f0] text-[#575a4f] px-2 py-0.5 rounded border border-[#dedad0]">
                  drag & drop cards to reorder
                </span>
              </h3>
              <p className="text-xs text-[#575a4f]">
                Images are delivered via Cloudinary CDN and ordered sequentially. The primary image is the cover shot.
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
                Add architectural reference images using the &ldquo;Add Image(s)&rdquo; button above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentGallery.images.map((img, index) => {
                const isCloudinary = Boolean(img.publicId || img.imageUrl.includes('res.cloudinary.com'))
                const isDragOver = dragOverIndex === index
                const isDragging = draggedIndex === index

                return (
                  <div
                    key={img.id}
                    draggable
                    onDragStart={() => setDraggedIndex(index)}
                    onDragOver={(e) => {
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (dragOverIndex !== index) setDragOverIndex(index)
                    }}
                    onDragLeave={() => {
                      if (dragOverIndex === index) setDragOverIndex(null)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      handleDropReorder(index)
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null)
                      setDragOverIndex(null)
                    }}
                    className={`bg-[#faf9f6] border rounded-lg overflow-hidden flex flex-col justify-between transition-all shadow-sm ${
                      isDragOver
                        ? 'border-sky-500 ring-2 ring-sky-300 scale-[1.02]'
                        : img.isPrimary
                        ? 'border-[#736046] ring-1 ring-[#736046]'
                        : 'border-[#dcd7cb]'
                    } ${isDragging ? 'opacity-40' : ''} ${!img.isActive ? 'opacity-60' : ''}`}
                  >
                    {/* Image Container with Badges */}
                    <div className="relative aspect-[16/10] bg-[#eae7de] overflow-hidden group">
                      <Image
                        src={img.secureUrl || img.imageUrl}
                        alt={img.altText || 'Finish Reference'}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover"
                        unoptimized={img.imageUrl.startsWith('data:')}
                      />

                      {/* Sequence Badge + Drag Handle */}
                      <div className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 text-white font-mono text-[10px] font-bold cursor-grab active:cursor-grabbing">
                        <GripVertical className="w-3 h-3 text-neutral-300" />
                        <span>#{index + 1}</span>
                      </div>

                      {/* Primary Cover Badge */}
                      {img.isPrimary && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#736046] text-white text-[10px] font-bold flex items-center gap-1 shadow">
                          <Star className="w-3 h-3 fill-current" /> Cover Photo
                        </span>
                      )}

                      {/* Storage / Cloudinary Provider Badge */}
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[9px] font-mono flex items-center gap-1">
                        {isCloudinary ? (
                          <>
                            <Cloud className="w-2.5 h-2.5 text-sky-400" />
                            <span>Cloudinary</span>
                            {img.format && <span>• {img.format.toUpperCase()}</span>}
                            {img.bytes && <span>• {Math.round(img.bytes / 1024)}KB</span>}
                          </>
                        ) : (
                          <span>External URL</span>
                        )}
                      </span>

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
                        {img.width && img.height && (
                          <p className="text-[10px] text-[#575a4f] font-mono mt-0.5">
                            {img.width} × {img.height} px
                          </p>
                        )}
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
                        {/* Reorder Buttons (for mobile accessibility) */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMove(index, 'up')}
                            className="btn-admin-secondary p-1 rounded disabled:opacity-30"
                            title="Move earlier"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === currentGallery.images.length - 1}
                            onClick={() => handleMove(index, 'down')}
                            className="btn-admin-secondary p-1 rounded disabled:opacity-30"
                            title="Move later"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Replace / Cover / Toggle / Delete Actions */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReplacingImage(img)
                              setReplaceAlt(img.altText)
                            }}
                            className="btn-admin-secondary px-2 py-1 rounded text-[10px] font-bold inline-flex items-center gap-1"
                            title="Replace this image file in-place on Cloudinary"
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            <span>Replace</span>
                          </button>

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
                            title="Delete image from Cloudinary & Firestore"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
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
                    Add Image(s) to {currentGallery?.name}
                  </h3>
                  <p className="text-xs text-[#575a4f]">Upload multiple files to Cloudinary or provide an image URL.</p>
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
                  onClick={() => setAddMode('upload')}
                  className={`flex-1 py-1.5 rounded transition ${
                    addMode === 'upload' ? 'bg-[#1f231d] text-white shadow-sm' : 'text-[#42463b]'
                  }`}
                >
                  Upload File(s) to Cloudinary
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('url')}
                  className={`flex-1 py-1.5 rounded transition ${
                    addMode === 'url' ? 'bg-[#1f231d] text-white shadow-sm' : 'text-[#42463b]'
                  }`}
                >
                  Image URL / CDN
                </button>
              </div>

              <form onSubmit={handleAddImageSubmit} className="space-y-4 text-xs">
                {addMode === 'upload' ? (
                  <div>
                    <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                      Select Photos (Supports multiple, max 12MB each)
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      multiple
                      required
                      onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
                      className="w-full p-2 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                    />
                    {uploadFiles.length > 0 && (
                      <p className="text-[11px] text-[#736046] font-semibold mt-1">
                        ✓ {uploadFiles.length} file(s) selected for Cloudinary upload
                      </p>
                    )}
                  </div>
                ) : (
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
                )}

                <div>
                  <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                    Image Caption / Alt Text
                  </label>
                  <input
                    type="text"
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
                    {uploading ? 'Uploading to Cloudinary...' : 'Add to Gallery'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Replace Image Modal */}
        {replacingImage && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white border border-[#dcd7cb] rounded-lg shadow-xl w-full max-w-md p-6 animate-in fade-in-50 zoom-in-95 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#dedad0]">
                <div>
                  <h3 className="font-serif text-base font-bold text-[#1f231d]">Replace Finish Photo</h3>
                  <p className="text-xs text-[#575a4f]">
                    Upload a new photo to replace this asset in-place on Cloudinary.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplacingImage(null)}
                  className="p-1 text-[#575a4f] hover:text-[#1f231d]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Current Preview */}
              <div className="flex items-center gap-3 p-2 bg-[#f7f5f0] border border-[#dcd7cb] rounded">
                <div className="relative w-16 h-12 bg-[#eae7de] rounded overflow-hidden shrink-0">
                  <Image
                    src={replacingImage.secureUrl || replacingImage.imageUrl}
                    alt="Current image"
                    fill
                    className="object-cover"
                    unoptimized={replacingImage.imageUrl.startsWith('data:')}
                  />
                </div>
                <div className="text-xs overflow-hidden">
                  <p className="font-bold text-[#1f231d] truncate">{replacingImage.altText || 'Untitled photo'}</p>
                  <p className="text-[10px] text-[#575a4f] font-mono">
                    Sort Order: #{replacingImage.sortOrder} {replacingImage.isPrimary && '• Primary Cover'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleReplaceSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                    Select Replacement Photo (Max 12MB)
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    required
                    onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                    className="w-full p-2 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase font-bold text-[#1f231d] mb-1">
                    Update Caption / Alt Text (Optional)
                  </label>
                  <input
                    type="text"
                    value={replaceAlt}
                    onChange={(e) => setReplaceAlt(e.target.value)}
                    placeholder={replacingImage.altText}
                    className="w-full h-10 px-3 bg-[#faf9f6] border border-[#dcd7cb] rounded text-xs text-[#1f231d]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#dedad0]">
                  <button
                    type="button"
                    onClick={() => setReplacingImage(null)}
                    className="btn-admin-secondary px-4 py-2 rounded text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={replacing || !replaceFile}
                    className="btn-admin-primary px-4 py-2 rounded text-xs font-bold"
                  >
                    {replacing ? 'Uploading to Cloudinary...' : 'Confirm Replacement'}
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
