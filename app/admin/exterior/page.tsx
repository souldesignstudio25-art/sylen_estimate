'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Building2,
  Layers,
  Ruler,
  Hammer,
  PenTool,
  ImageIcon,
  SlidersHorizontal,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type {
  AreaCalculationSettings,
  ExteriorConstructionRateConfig,
  ExteriorCustomizationRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorRoomSpec,
  ExteriorServiceConfig,
} from '@/types/exterior'

export default function AdminExteriorDashboardPage() {
  const [services, setServices] = useState<ExteriorServiceConfig[]>([])
  const [rooms, setRooms] = useState<ExteriorRoomSpec[]>([])
  const [customizationRates, setCustomizationRates] = useState<ExteriorCustomizationRateConfig[]>([])
  const [constructionRates, setConstructionRates] = useState<ExteriorConstructionRateConfig[]>([])
  const [designPackages, setDesignPackages] = useState<ExteriorDesignPackageConfig[]>([])
  const [areaSettings, setAreaSettings] = useState<AreaCalculationSettings | null>(null)
  const [loading, setLoading] = useState(true)

  async function loadExteriorOverview() {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return
      const headers = { Authorization: `Bearer ${token}` }

      const [servicesRes, roomsRes, customRes, constrRes, designRes, settingsRes] = await Promise.all([
        fetch('/api/admin/exterior/services', { headers }),
        fetch('/api/admin/exterior/rooms', { headers }),
        fetch('/api/admin/exterior/customization', { headers }),
        fetch('/api/admin/exterior/construction', { headers }),
        fetch('/api/admin/exterior/design', { headers }),
        fetch('/api/admin/exterior/settings', { headers }),
      ])

      const [servicesData, roomsData, customData, constrData, designData, settingsData] = await Promise.all([
        servicesRes.json(),
        roomsRes.json(),
        customRes.json(),
        constrRes.json(),
        designRes.json(),
        settingsRes.json(),
      ])

      if (servicesData.success && Array.isArray(servicesData.data)) setServices(servicesData.data)
      if (roomsData.success && Array.isArray(roomsData.data)) setRooms(roomsData.data)
      if (customData.success && Array.isArray(customData.data)) setCustomizationRates(customData.data)
      if (constrData.success && Array.isArray(constrData.data)) setConstructionRates(constrData.data)
      if (designData.success && Array.isArray(designData.data)) setDesignPackages(designData.data)
      if (settingsData.success && settingsData.data) setAreaSettings(settingsData.data)
    } catch (err) {
      console.error('Error loading exterior overview:', err)
      toast.error('Load Error', { description: 'Could not fetch Exterior configuration stats.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadExteriorOverview()
  }, [])

  // Derived Health Metrics
  const activeServicesCount = services.filter((s) => s.isActive).length
  const servicesWithImagesCount = services.filter((s) => Boolean(s.imageUrl)).length
  const activeRoomsCount = rooms.filter((r) => r.isActive).length
  const missingDesignAreas = designPackages.filter((p) => !p.assignedArea || p.assignedArea <= 0).length

  return (
    <AdminLayout
      title="Exterior Management Dashboard"
      subtitle="Operational command center for the 3-service exterior architecture estimator, room catalog, and rates"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Exterior Header Banner */}
        <div className="bg-gradient-to-r from-sky-950/80 via-slate-900 to-indigo-950/70 text-white rounded-2xl p-6 sm:p-8 border border-sky-500/30 shadow-lg relative overflow-hidden">
          <div className="relative z-10 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/30 mb-3">
              <Building2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Exterior Architecture Practice</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-sans">
              Three-Service Exterior Architecture
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm mt-2 leading-relaxed font-normal">
              Manage the 3 independent exterior services: <strong>Customization Cost</strong> (14 residential rooms &amp; coverage rules),{' '}
              <strong>Construction Cost</strong> (turnkey rates with full architectural design included), and{' '}
              <strong>Design Cost</strong> (consultancy benchmarks &amp; deliverables).
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/admin/exterior/services"
                className="px-4 py-2 rounded-xl bg-sky-400 text-slate-950 font-bold text-xs uppercase tracking-wider hover:bg-sky-300 transition shadow-sm inline-flex items-center gap-1.5"
              >
                <span>Manage 3 Services</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/admin/exterior/customization"
                className="px-4 py-2 rounded-xl bg-slate-800 text-white font-semibold text-xs uppercase tracking-wider hover:bg-slate-700 border border-slate-700 transition inline-flex items-center gap-1.5"
              >
                <span>Customization Rooms</span>
              </Link>
              <Link
                href="/admin/exterior/construction"
                className="px-4 py-2 rounded-xl bg-slate-800 text-white font-semibold text-xs uppercase tracking-wider hover:bg-slate-700 border border-slate-700 transition inline-flex items-center gap-1.5"
              >
                <span>Construction Rates</span>
              </Link>
              <button
                type="button"
                onClick={loadExteriorOverview}
                disabled={loading}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
                title="Refresh stats"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* 6 Status Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Three Services */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Services Catalog</span>
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{services.length || 3}</span>
                <span className="text-xs text-slate-500 font-medium">Services Configured</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                <strong className="text-emerald-600 font-semibold">{activeServicesCount} of 3</strong> active in public Exterior journey.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Order: 1, 2, 3</span>
              <Link
                href="/admin/exterior/services"
                className="text-xs font-semibold text-sky-600 hover:text-sky-700 inline-flex items-center gap-1"
              >
                <span>Edit services</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2: Room Specifications */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Room Specifications</span>
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Ruler className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{rooms.length || 14}</span>
                <span className="text-xs text-slate-500 font-medium">Residential Room Types</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                <strong className="text-emerald-600 font-semibold">{activeRoomsCount}</strong> active room specs with Basic, Standard &amp; Premium dimensions.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Customization Cost</span>
              <Link
                href="/admin/exterior/customization"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                <span>Configure rooms</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3: Customization Pricing */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Customization Rates</span>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Ruler className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{customizationRates.length || 3}</span>
                <span className="text-xs text-slate-500 font-medium">Tiers Configured</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                Basic, Standard &amp; Premium per sq.ft rates applied to computed area.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">₹/sq.ft Pricing</span>
              <Link
                href="/admin/exterior/customization?tab=pricing"
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1"
              >
                <span>Edit rate tiers</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 4: Construction Rates */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Turnkey Construction</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Hammer className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">₹2,100 – ₹3,250</span>
                <span className="text-xs text-slate-500 font-medium">/ sq.ft Range</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                3 tiers: Basic (₹2,100–₹2,200), Standard (₹2,400–₹2,600), Premium (₹3,000–₹3,250).
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Full Design Included</span>
              <Link
                href="/admin/exterior/construction"
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
              >
                <span>Edit construction</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 5: Design Packages */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Design Consultancy</span>
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                  <PenTool className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">3 Packages</span>
                {missingDesignAreas > 0 ? (
                  <span className="text-xs font-bold text-rose-600 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {missingDesignAreas} Missing Area
                  </span>
                ) : (
                  <span className="text-xs text-emerald-600 font-semibold inline-flex items-center gap-1">
                    <Check className="w-3 h-3" /> All Areas Set
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                Basic (₹50), Standard (₹50–₹100), Premium (₹100–₹150) with assigned benchmarks.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Design Only</span>
              <Link
                href="/admin/exterior/design"
                className="text-xs font-semibold text-purple-600 hover:text-purple-700 inline-flex items-center gap-1"
              >
                <span>Edit design packages</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 6: Service Images */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Service Images</span>
                <div className="w-8 h-8 rounded-lg bg-pink-50 text-pink-600 flex items-center justify-center">
                  <ImageIcon className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{servicesWithImagesCount} / 3</span>
                <span className="text-xs text-slate-500 font-medium">Uploaded</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                Visual covers displayed on public service cards via Cloudinary CDN.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Finish Galleries</span>
              <Link
                href="/admin/exterior/service-images"
                className="text-xs font-semibold text-pink-600 hover:text-pink-700 inline-flex items-center gap-1"
              >
                <span>Manage service covers</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Detailed Modules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Module 1: Exterior Services */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center border border-sky-200/60">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Exterior Services (3 Core)</h3>
                  <p className="text-xs text-slate-500">Customization Cost, Construction Cost, Design Cost</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Configure the three foundational services in the Exterior journey. Update display names, subtitles,
                architectural descriptions, ordering, and active availability.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">3 Main Services</span>
              <Link
                href="/admin/exterior/services"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Configure Services</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Module 2: Customization Cost */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-200/60">
                  <Ruler className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Customization Cost</h3>
                  <p className="text-xs text-slate-500">14 Rooms, Pricing Rates &amp; Area Allowance Rules</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Manage room specifications, courtyard/patio coverage treatment, wall &amp; circulation allowance percentage,
                and per-square-foot customization pricing for Basic, Standard, and Premium tiers.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Room Planning</span>
              <Link
                href="/admin/exterior/customization"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Manage Customization</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Module 3: Construction Cost */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200/60">
                  <Hammer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Construction Cost</h3>
                  <p className="text-xs text-slate-500">Turnkey Rates: Basic, Standard &amp; Premium</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Configure rate ranges per square foot (Basic: ₹2,100–₹2,200, Standard: ₹2,400–₹2,600, Premium: ₹3,000–₹3,250),
                package descriptions, deliverables, and turnkey inclusions.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Turnkey Execution</span>
              <Link
                href="/admin/exterior/construction"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Edit Construction</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Module 4: Design Cost */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center border border-purple-200/60">
                  <PenTool className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Design Cost</h3>
                  <p className="text-xs text-slate-500">Assigned Benchmark Areas, Design Rates &amp; Scope</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Configure architectural design consultancy packages. Set assigned square footages for Basic, Standard, and Premium,
                design rates (₹50, ₹50–₹100, ₹100–₹150), and comprehensive deliverables.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Consultancy Only</span>
              <Link
                href="/admin/exterior/design"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Edit Design</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}
