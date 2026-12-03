'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import Image from 'next/image'
import {
  Upload,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Trash2,
  ImageIcon,
  Sparkles,
  Check,
  Loader2,
  FileText,
} from 'lucide-react'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { ExteriorServiceConfig, ExteriorServiceType } from '@/types/exterior'
import { DEFAULT_EXTERIOR_SERVICES } from '@/lib/exterior/defaults'

interface ExteriorServiceGalleryProps {
  cloudinaryConfigured: boolean
}

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

export function ExteriorServiceGallery({ cloudinaryConfigured }: ExteriorServiceGalleryProps) {
  const [services, setServices] = useState<ExteriorServiceConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Upload and delete states per service
  const [uploadingId, setUploadingId] = useState<ExteriorServiceType | null>(null)
  const [deletingId, setDeletingId] = useState<ExteriorServiceType | null>(null)
  const [savingAltId, setSavingAltId] = useState<ExteriorServiceType | null>(null)

  // Alt text drafts
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({})

  // File input refs for each of the 3 services
  const fileInputRefs = {
    'customization-rooms': useRef<HTMLInputElement>(null),
    'construction-cost': useRef<HTMLInputElement>(null),
    'design-cost': useRef<HTMLInputElement>(null),
  }

  const fetchServices = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getAdminIdToken()
      if (!token) {
        setError('Authentication required.')
        setLoading(false)
        return
      }

      const res = await fetch('/api/admin/exterior/services', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()

      if (data.success && Array.isArray(data.data)) {
        setServices(data.data)
        // Initialize alt drafts
        const drafts: Record<string, string> = {}
        data.data.forEach((s: ExteriorServiceConfig) => {
          drafts[s.id] = s.altText || ''
        })
        setAltDrafts(drafts)
      } else {
        // Fallback to defaults
        setServices(DEFAULT_EXTERIOR_SERVICES)
      }
    } catch (err) {
      console.error('Failed to fetch exterior services for galleries:', err)
      setError('Could not load exterior services.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchServices()
  }, [fetchServices])

  // Handle image upload / replace
  async function handleFileSelected(
    serviceId: ExteriorServiceType,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0]
    // Reset file input value so selecting the same file again triggers change
    e.target.value = ''

    if (!file) return

    // Validate file format
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
    if (!validTypes.includes(file.type.toLowerCase())) {
      toast.error('Invalid file format', {
        description: 'Please upload a JPEG, PNG, or WebP image.',
      })
      return
    }

    // Validate file size (5MB max)
    if (file.size > MAX_FILE_SIZE) {
      toast.error('File too large', {
        description: `Image size is ${(file.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed size is 5 MB.`,
      })
      return
    }

    const currentService = services.find((s) => s.id === serviceId)
    const oldPublicId = currentService?.cloudinaryPublicId || undefined

    setUploadingId(serviceId)
    const toastId = toast.loading(`Uploading image for ${currentService?.name || serviceId}...`)

    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Not authenticated')

      const formData = new FormData()
      formData.append('file', file)
      formData.append('serviceId', serviceId)
      if (altDrafts[serviceId]) {
        formData.append('altText', altDrafts[serviceId]!)
      }
      if (oldPublicId) {
        formData.append('replaceOldPublicId', oldPublicId)
      }

      const res = await fetch('/api/admin/exterior/services/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })

      const result = await res.json()
      toast.dismiss(toastId)

      if (!res.ok || !result.success) {
        throw new Error(result.error || 'Upload failed')
      }

      // Update state with updated service
      const updatedConfig = result.data as ExteriorServiceConfig
      setServices((prev) =>
        prev.map((item) => (item.id === serviceId ? { ...item, ...updatedConfig } : item))
      )

      toast.success('Image Uploaded Successfully', {
        description: `Image for ${updatedConfig.name} is now live in the estimator.`,
      })
    } catch (err: unknown) {
      toast.dismiss(toastId)
      const msg = err instanceof Error ? err.message : 'Upload failed'
      toast.error('Upload Failed', { description: msg })
    } finally {
      setUploadingId(null)
    }
  }

  // Handle image removal
  async function handleDeleteImage(service: ExteriorServiceConfig) {
    const confirmed = window.confirm(
      `Are you sure you want to remove the image for "${service.name}"?\n\nThe public Architecture Estimator will immediately revert to showing the default architectural icon badge.`
    )
    if (!confirmed) return

    setDeletingId(service.id)
    const toastId = toast.loading(`Removing image for ${service.name}...`)

    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Not authenticated')

      const res = await fetch('/api/admin/exterior/services/upload', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ serviceId: service.id }),
      })

      const result = await res.json()
      toast.dismiss(toastId)

      if (!res.ok || !result.success) {
        throw new Error(result.error || 'Failed to remove image')
      }

      // Update local state
      setServices((prev) =>
        prev.map((item) =>
          item.id === service.id
            ? {
                ...item,
                imageUrl: null,
                cloudinaryPublicId: null,
                altText: null,
                imageWidth: null,
                imageHeight: null,
                imageBytes: null,
              }
            : item
        )
      )

      // Clear draft alt
      setAltDrafts((prev) => ({ ...prev, [service.id]: '' }))

      toast.success('Image Removed', {
        description: `Cover image for ${service.name} has been removed. Estimator will use icon badge.`,
      })
    } catch (err: unknown) {
      toast.dismiss(toastId)
      const msg = err instanceof Error ? err.message : 'Removal failed'
      toast.error('Removal Failed', { description: msg })
    } finally {
      setDeletingId(null)
    }
  }

  // Handle alt text save
  async function handleSaveAlt(serviceId: ExteriorServiceType) {
    const currentService = services.find((s) => s.id === serviceId)
    if (!currentService) return

    const newAlt = altDrafts[serviceId] || ''
    setSavingAltId(serviceId)

    try {
      const token = await getAdminIdToken()
      if (!token) throw new Error('Not authenticated')

      const res = await fetch('/api/admin/exterior/services', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...currentService,
          altText: newAlt.trim(),
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update alt text')
      }

      setServices((prev) =>
        prev.map((s) => (s.id === serviceId ? { ...s, altText: newAlt.trim() } : s))
      )
      toast.success('Alt Text Saved', {
        description: `Accessibility label updated for ${currentService.name}.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save error'
      toast.error('Failed to Save Alt Text', { description: msg })
    } finally {
      setSavingAltId(null)
    }
  }

  // Order services by displayOrder
  const sortedServices = [...services].sort((a, b) => a.displayOrder - b.displayOrder)

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner / Explanation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Architecture Main Service Cover Images
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
              3 Architecture Services
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Upload, replace, and curate individual cover photos for each of the three main Architecture
            services. Uploaded images are stored in Cloudinary folder{' '}
            <code className="text-slate-700 font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
              sylen-enquiries/exterior-services/
            </code>{' '}
            and appear automatically on the public service selector cards.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchServices}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            title="Refresh from database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 space-y-3 bg-white border border-slate-200 rounded-xl">
          <Loader2 className="w-6 h-6 text-slate-900 animate-spin" />
          <span className="text-xs font-medium">Loading exterior service images...</span>
        </div>
      ) : error ? (
        <div className="p-6 text-center text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sortedServices.map((service, idx) => {
            const isUploading = uploadingId === service.id
            const isDeleting = deletingId === service.id
            const isSavingAlt = savingAltId === service.id
            const currentAlt = altDrafts[service.id] ?? (service.altText || '')
            const altIsDirty = (service.altText || '') !== currentAlt

            return (
              <div
                key={service.id}
                className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col justify-between transition-all hover:border-slate-300"
              >
                {/* Hidden File Input */}
                <input
                  type="file"
                  ref={fileInputRefs[service.id]}
                  onChange={(e) => handleFileSelected(service.id, e)}
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                />

                {/* Card Header */}
                <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/50">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <h4 className="font-semibold text-sm text-slate-900">{service.name}</h4>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                        {service.id}
                      </span>
                      {service.badge && (
                        <span className="text-[10px] font-semibold tracking-wider uppercase text-slate-500">
                          {service.badge}
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      service.isActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {service.isActive ? 'Active' : 'Disabled'}
                  </span>
                </div>

                {/* Image Preview Area */}
                <div className="p-4 space-y-3">
                  <div className="relative w-full h-48 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center group">
                    {/* Uploading / Deleting Spinner Overlay */}
                    {(isUploading || isDeleting) && (
                      <div className="absolute inset-0 bg-white/80 backdrop-blur-xs z-20 flex flex-col items-center justify-center space-y-2">
                        <Loader2 className="w-6 h-6 text-slate-900 animate-spin" />
                        <span className="text-xs font-semibold text-slate-800">
                          {isUploading ? 'Uploading to Cloudinary...' : 'Removing image...'}
                        </span>
                      </div>
                    )}

                    {service.imageUrl ? (
                      <>
                        <Image
                          src={service.imageUrl}
                          alt={service.altText || service.name}
                          fill
                          className="object-cover"
                          sizes="(max-width: 768px) 100vw, 33vw"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                        {/* Top-Right Active Badge */}
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-600/90 text-white backdrop-blur-xs flex items-center gap-1 shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                          <span>Active Public Cover</span>
                        </span>

                        {/* Bottom Overlay Info on Hover */}
                        <div className="absolute bottom-2 left-2 right-2 text-white text-[11px] opacity-0 group-hover:opacity-100 transition-opacity truncate">
                          {service.cloudinaryPublicId || 'Cloudinary Image'}
                        </div>
                      </>
                    ) : (
                      <div className="text-center p-4 space-y-2">
                        <div className="w-10 h-10 rounded-full bg-slate-200/80 text-slate-500 flex items-center justify-center mx-auto">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-700">No Custom Image</p>
                          <p className="text-[11px] text-slate-400 max-w-xs mt-0.5">
                            Estimator selector currently uses the default service icon.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Metadata Bar (Dimensions & File info) */}
                  {service.imageUrl && (
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-150 text-[11px] text-slate-600 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          {service.imageWidth && service.imageHeight
                            ? `${service.imageWidth} × ${service.imageHeight} px`
                            : 'Optimized Image'}
                          {service.imageBytes
                            ? ` · ${(service.imageBytes / 1024).toFixed(0)} KB`
                            : ''}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 truncate max-w-[120px]">
                        Cloudinary
                      </span>
                    </div>
                  )}

                  {/* Alt Text Input */}
                  <div className="space-y-1 pt-1">
                    <label className="block text-[11px] font-medium text-slate-600 flex items-center justify-between">
                      <span>Image Alt Text (SEO &amp; Accessibility)</span>
                      {altIsDirty && (
                        <span className="text-[10px] text-amber-600 font-semibold">Unsaved</span>
                      )}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={currentAlt}
                        onChange={(e) =>
                          setAltDrafts((prev) => ({ ...prev, [service.id]: e.target.value }))
                        }
                        placeholder={`e.g. SYLEN DESIGNS ${service.name}`}
                        className="flex-1 h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                      />
                      {altIsDirty && (
                        <button
                          type="button"
                          onClick={() => handleSaveAlt(service.id)}
                          disabled={isSavingAlt}
                          className="px-2.5 h-8 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition disabled:opacity-50 shrink-0"
                          title="Save Alt Text"
                        >
                          {isSavingAlt ? 'Saving...' : 'Save'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="p-4 pt-2 border-t border-slate-100 flex items-center gap-2 bg-slate-50/30">
                  <button
                    type="button"
                    onClick={() => fileInputRefs[service.id].current?.click()}
                    disabled={isUploading || isDeleting}
                    className="flex-1 btn-admin-primary px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{service.imageUrl ? 'Replace Image' : 'Upload Image'}</span>
                  </button>

                  {service.imageUrl && (
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(service)}
                      disabled={isUploading || isDeleting}
                      className="px-3 py-2 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
                      title="Remove image from service"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
