'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Home,
  LayoutGrid,
  Tags,
  Sparkles,
  Sliders,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Users,
  ChevronRight,
  RefreshCw,
  ExternalLink,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { EstimatorOptionItem, FinishLevel, FinishLevelGallery, PricingConfiguration } from '@/types'
import { computePricingCompleteness, type PricingCompletenessStats } from '@/lib/pricing/engine'

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Cr`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export default function AdminInteriorDashboardPage() {
  const [spaces, setSpaces] = useState<EstimatorOptionItem[]>([])
  const [pricingConfigs, setPricingConfigs] = useState<PricingConfiguration[]>([])
  const [completeness, setCompleteness] = useState<PricingCompletenessStats | null>(null)
  const [galleries, setGalleries] = useState<Record<FinishLevel, FinishLevelGallery> | null>(null)
  const [loading, setLoading] = useState(true)

  async function loadInteriorOverview() {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      if (!token) return
      const headers = { Authorization: `Bearer ${token}` }

      const [spacesRes, pricingRes, finishesRes] = await Promise.all([
        fetch('/api/admin/spaces?category=interior&status=all', { headers }),
        fetch('/api/admin/pricing', { headers }),
        fetch('/api/admin/finishes', { headers }),
      ])

      const [spacesData, pricingData, finishesData] = await Promise.all([
        spacesRes.json(),
        pricingRes.json(),
        finishesRes.json(),
      ])

      if (spacesData.success && Array.isArray(spacesData.data)) {
        setSpaces(spacesData.data)
      }
      if (pricingData.success && Array.isArray(pricingData.data)) {
        setPricingConfigs(pricingData.data)
        const stats = computePricingCompleteness(pricingData.data)
        setCompleteness(stats)
      }
      if (finishesData.success && finishesData.data) {
        setGalleries(finishesData.data)
      }
    } catch (err) {
      console.error('Error loading interior overview:', err)
      toast.error('Load Error', { description: 'Could not fetch Interior configuration stats.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInteriorOverview()
  }, [])

  const activeSpacesCount = spaces.filter((s) => s.isActive).length
  const totalFinishImages = galleries
    ? (galleries.essential?.images?.length || 0) +
      (galleries.premium?.images?.length || 0) +
      (galleries.luxury?.images?.length || 0)
    : 0

  return (
    <AdminLayout
      title="Interior Management Dashboard"
      subtitle="Comprehensive operational overview of interior spatial catalog, 36 pricing matrices, and finish galleries"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Banner */}
        <div className="bg-gradient-to-r from-amber-950/80 via-stone-900 to-amber-950/60 text-white rounded-2xl p-6 sm:p-8 border border-amber-500/30 shadow-lg relative overflow-hidden">
          <div className="relative z-10 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 mb-3">
              <Home className="w-3.5 h-3.5 text-amber-400" />
              <span>Residential Spatial Practice</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-sans">
              Interior Estimator Architecture
            </h2>
            <p className="text-stone-300 text-xs sm:text-sm mt-2 leading-relaxed font-normal">
              Manage the 13 modular spatial zones, 36 scope-and-finish pricing combinations, and curated finishes
              (Essential, Premium, Luxury) powering the customer-facing Interior cost estimator.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/admin/interior/spaces"
                className="px-4 py-2 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs uppercase tracking-wider hover:bg-amber-300 transition shadow-sm inline-flex items-center gap-1.5"
              >
                <span>Manage Spaces</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/admin/interior/pricing"
                className="px-4 py-2 rounded-xl bg-stone-800 text-white font-semibold text-xs uppercase tracking-wider hover:bg-stone-700 border border-stone-700 transition inline-flex items-center gap-1.5"
              >
                <span>Edit 36 Pricing Rules</span>
              </Link>
              <button
                type="button"
                onClick={loadInteriorOverview}
                disabled={loading}
                className="p-2 text-stone-400 hover:text-white rounded-xl hover:bg-stone-800 transition"
                title="Refresh stats"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Spaces */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Spatial Catalog</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <LayoutGrid className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{spaces.length || 13}</span>
              <span className="text-xs text-slate-500 font-medium">Spaces</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              <strong className="text-emerald-600 font-semibold">{activeSpacesCount}</strong> active spaces available for custom assembly.
            </p>
            <div className="mt-3 pt-3 border-t border-slate-100">
              <Link
                href="/admin/interior/spaces"
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1"
              >
                <span>View spatial inventory</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 2: Pricing Matrix */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Pricing Matrix</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Tags className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">
                {completeness?.active ?? pricingConfigs.filter((c) => c.isActive).length ?? 36}
              </span>
              <span className="text-xs text-slate-500 font-medium">/ 36 Active</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Coverage: <strong className="text-slate-700">{completeness ? Math.round((completeness.configured / completeness.total) * 100) : 100}%</strong> across property, scope &amp; finish levels.
            </p>
            <div className="mt-3 pt-3 border-t border-slate-100">
              <Link
                href="/admin/interior/pricing"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                <span>Inspect pricing combinations</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 3: Finish Galleries */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Finish Visuals</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{totalFinishImages}</span>
              <span className="text-xs text-slate-500 font-medium">Photos</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Essential, Premium, and Luxury galleries with Cloudinary CDN syncing.
            </p>
            <div className="mt-3 pt-3 border-t border-slate-100">
              <Link
                href="/admin/interior/finishes"
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
              >
                <span>Curate finish galleries</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Card 4: Settings */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Config Defaults</span>
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Sliders className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">Active</span>
              <span className="text-xs text-slate-500 font-medium">Estimator</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Default selections: 2 BHK, Premium Finish, Whole Renovation scope.
            </p>
            <div className="mt-3 pt-3 border-t border-slate-100">
              <Link
                href="/admin/interior/settings"
                className="text-xs font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <span>Adjust interior defaults</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Modules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Module 1: Space Options */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200/60">
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Interior Space Options</h3>
                  <p className="text-xs text-slate-500">Living Room, Master Suite, Culinary Kitchen &amp; 10 more</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Manage the catalog of standard property configurations and custom spaces. Add bespoke spaces, configure
                dimensions and baseline cost ranges, and toggle visibility.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">13 Core Spaces</span>
              <Link
                href="/admin/interior/spaces"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Configure Spaces</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Module 2: Pricing Matrix */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-200/60">
                  <Tags className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Interior Pricing Matrix</h3>
                  <p className="text-xs text-slate-500">36 Property × Scope × Finish combinations</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Configure baseline pricing rules, minimum and maximum brackets, and active statuses across 1 BHK, 2 BHK, 3 BHK, 4 BHK+
                for whole renovation, new space, and partial room scopes.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">36 Rules</span>
              <Link
                href="/admin/interior/pricing"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Configure Pricing</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Module 3: Finish Galleries */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200/60">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Finish Galleries</h3>
                  <p className="text-xs text-slate-500">Essential, Premium, and Luxury visual references</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Upload editorial photography for each tier to Cloudinary CDN, manage alt text for accessibility, reorder images,
                and choose the primary cover photo for the public selector.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">3 Tier Galleries</span>
              <Link
                href="/admin/interior/finishes"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Manage Photos</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Module 4: Settings */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center border border-slate-200">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Interior Settings</h3>
                  <p className="text-xs text-slate-500">Defaults, step progression, and allowance rules</p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed mt-2">
                Adjust baseline configuration parameters for the Interior questionnaire, default values, and customer experience rules.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Studio Defaults</span>
              <Link
                href="/admin/interior/settings"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Edit Defaults</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}
