'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  Ruler,
  Hammer,
  PenTool,
  Sliders,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Save,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react'
import { getAdminIdToken } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type {
  AreaCalculationSettings,
  ExteriorConstructionRateConfig,
  ExteriorCustomizationRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorPackageTier,
  ExteriorRoomSpec,
  SpaceCoverageClassification,
} from '@/types/exterior'

export interface ExteriorPricingManagerProps {
  initialServiceTab?: 'customization' | 'construction' | 'design'
  initialCustomizationSubTab?: 'rooms' | 'pricing' | 'settings'
  lockedServiceTab?: 'customization' | 'construction' | 'design'
  hideTabs?: boolean
}

export function ExteriorPricingManager({
  initialServiceTab = 'customization',
  initialCustomizationSubTab = 'rooms',
  lockedServiceTab,
  hideTabs = false,
}: ExteriorPricingManagerProps = {}) {
  const [activeServiceTab, setActiveServiceTab] = useState<'customization' | 'construction' | 'design'>(
    lockedServiceTab || initialServiceTab
  )
  const [customizationSubTab, setCustomizationSubTab] = useState<'rooms' | 'pricing' | 'settings'>(
    initialCustomizationSubTab
  )
  const [loading, setLoading] = useState(true)

  // Data states
  const [rooms, setRooms] = useState<ExteriorRoomSpec[]>([])
  const [customizationRates, setCustomizationRates] = useState<ExteriorCustomizationRateConfig[]>([])
  const [constructionRates, setConstructionRates] = useState<ExteriorConstructionRateConfig[]>([])
  const [designPackages, setDesignPackages] = useState<ExteriorDesignPackageConfig[]>([])
  const [areaSettings, setAreaSettings] = useState<AreaCalculationSettings>({
    wallCirculationAllowancePercent: 20,
    openToSkyContributionPercent: 0,
    partiallyCoveredContributionPercent: 50,
    coveredContributionPercent: 100,
    enclosedContributionPercent: 100,
  })

  // Modal states
  const [editingRoom, setEditingRoom] = useState<ExteriorRoomSpec | null>(null)
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false)
  const [editingCustomizationRate, setEditingCustomizationRate] = useState<ExteriorCustomizationRateConfig | null>(null)
  const [isCustomizationModalOpen, setIsCustomizationModalOpen] = useState(false)
  const [editingConstructionRate, setEditingConstructionRate] = useState<ExteriorConstructionRateConfig | null>(null)
  const [isConstructionModalOpen, setIsConstructionModalOpen] = useState(false)
  const [editingDesignPackage, setEditingDesignPackage] = useState<ExteriorDesignPackageConfig | null>(null)
  const [isDesignModalOpen, setIsDesignModalOpen] = useState(false)

  // Fetch all exterior configurations
  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      const headers = { Authorization: `Bearer ${token}` }

      const [roomsRes, constrRes, designRes, settingsRes, customRes] = await Promise.all([
        fetch('/api/admin/exterior/rooms', { headers }),
        fetch('/api/admin/exterior/construction', { headers }),
        fetch('/api/admin/exterior/design', { headers }),
        fetch('/api/admin/exterior/settings', { headers }),
        fetch('/api/admin/exterior/customization', { headers }),
      ])

      const [roomsData, constrData, designData, settingsData, customData] = await Promise.all([
        roomsRes.json(),
        constrRes.json(),
        designRes.json(),
        settingsRes.json(),
        customRes.json(),
      ])

      if (roomsData.success && Array.isArray(roomsData.data)) setRooms(roomsData.data)
      if (constrData.success && Array.isArray(constrData.data)) setConstructionRates(constrData.data)
      if (designData.success && Array.isArray(designData.data)) setDesignPackages(designData.data)
      if (settingsData.success && settingsData.data) setAreaSettings(settingsData.data)
      if (customData.success && Array.isArray(customData.data)) setCustomizationRates(customData.data)
    } catch (err) {
      console.error('Failed to load exterior configurations:', err)
      toast.error('Load Error', { description: 'Could not fetch exterior pricing settings.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // ==========================================
  // ROOM CRUD
  // ==========================================
  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault()
    if (!editingRoom) return

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/exterior/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editingRoom),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save room')

      toast.success('Room Updated', { description: `${editingRoom.name} saved successfully.` })
      setIsRoomModalOpen(false)
      loadData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save room'
      toast.error('Save Failed', { description: msg })
    }
  }

  async function handleDeleteRoom(id: string, name: string) {
    if (!window.confirm(`Are you sure you want to delete room "${name}"?`)) return
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/exterior/rooms?id=${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to delete room')

      toast.success('Room Deleted', { description: `Room "${name}" removed.` })
      loadData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete room'
      toast.error('Delete Failed', { description: msg })
    }
  }

  // ==========================================
  // CUSTOMIZATION RATE CRUD
  // ==========================================
  async function handleSaveCustomizationRate(e: React.FormEvent) {
    e.preventDefault()
    if (!editingCustomizationRate) return

    if (editingCustomizationRate.minRate > editingCustomizationRate.maxRate) {
      toast.warning('Invalid Rates', { description: 'Minimum rate cannot exceed maximum rate.' })
      return
    }

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/exterior/customization', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editingCustomizationRate),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save customization rate')

      toast.success('Rate Updated', {
        description: `${editingCustomizationRate.packageTier.toUpperCase()} customization rates updated.`,
      })
      setIsCustomizationModalOpen(false)
      loadData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update rates'
      toast.error('Update Failed', { description: msg })
    }
  }

  // ==========================================
  // CONSTRUCTION RATE CRUD
  // ==========================================
  async function handleSaveConstructionRate(e: React.FormEvent) {
    e.preventDefault()
    if (!editingConstructionRate) return

    if (editingConstructionRate.minRate > editingConstructionRate.maxRate) {
      toast.warning('Invalid Rates', { description: 'Minimum rate cannot exceed maximum rate.' })
      return
    }

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/exterior/construction', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editingConstructionRate),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save rates')

      toast.success('Rate Updated', {
        description: `${editingConstructionRate.packageTier.toUpperCase()} rates updated.`,
      })
      setIsConstructionModalOpen(false)
      loadData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update rates'
      toast.error('Update Failed', { description: msg })
    }
  }

  // ==========================================
  // DESIGN PACKAGE CRUD
  // ==========================================
  async function handleSaveDesignPackage(e: React.FormEvent) {
    e.preventDefault()
    if (!editingDesignPackage) return

    if (!editingDesignPackage.packageName.trim()) {
      toast.warning('Package Name Required', { description: 'Please enter a valid design package name.' })
      return
    }

    if (
      !Number.isFinite(editingDesignPackage.minRate) ||
      !Number.isFinite(editingDesignPackage.maxRate) ||
      editingDesignPackage.minRate <= 0 ||
      editingDesignPackage.maxRate <= 0
    ) {
      toast.warning('Invalid Rates', { description: 'Minimum and maximum design rates must be greater than zero.' })
      return
    }

    if (editingDesignPackage.minRate > editingDesignPackage.maxRate) {
      toast.warning('Invalid Rates', { description: 'Minimum design rate cannot exceed maximum rate.' })
      return
    }

    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/exterior/design', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editingDesignPackage),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save design package')

      toast.success('Package Updated', {
        description: `${editingDesignPackage.packageName} configuration saved.`,
      })
      setIsDesignModalOpen(false)
      loadData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update package'
      toast.error('Update Failed', { description: msg })
    }
  }

  // ==========================================
  // AREA SETTINGS SAVE
  // ==========================================
  async function handleSaveAreaSettings(e: React.FormEvent) {
    e.preventDefault()
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/exterior/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(areaSettings),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save settings')

      toast.success('Settings Saved', {
        description: 'Wall allowance and space coverage settings updated.',
      })
      loadData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update settings'
      toast.error('Update Failed', { description: msg })
    }
  }

  return (
    <div className="space-y-6">
      {/* ==================================================== */}
      {/* 3 TOP-LEVEL EXTERIOR SERVICES NAVIGATION */}
      {/* ==================================================== */}
      {!hideTabs && !lockedServiceTab && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-stone-900/80 p-2.5 rounded-2xl border border-stone-800">
          <div className="flex flex-wrap items-center gap-2">
            {/* Service 1: Customization Cost */}
            <button
              type="button"
              onClick={() => setActiveServiceTab('customization')}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide uppercase transition-all ${
                activeServiceTab === 'customization'
                  ? 'bg-amber-400 text-stone-950 shadow-md font-bold'
                  : 'text-stone-300 hover:text-white hover:bg-stone-800/80'
              }`}
            >
              <Ruler className="w-4 h-4" />
              <div className="text-left">
                <span>1. Customization Cost</span>
                <span className={`block text-[10px] font-normal normal-case ${activeServiceTab === 'customization' ? 'text-stone-900 font-medium' : 'text-stone-400'}`}>
                  Rooms, Rates & Area Rules
                </span>
              </div>
            </button>

            {/* Service 2: Construction Cost */}
            <button
              type="button"
              onClick={() => setActiveServiceTab('construction')}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide uppercase transition-all ${
                activeServiceTab === 'construction'
                  ? 'bg-amber-400 text-stone-950 shadow-md font-bold'
                  : 'text-stone-300 hover:text-white hover:bg-stone-800/80'
              }`}
            >
              <Hammer className="w-4 h-4" />
              <div className="text-left">
                <span>2. Construction Cost</span>
                <span className={`block text-[10px] font-normal normal-case ${activeServiceTab === 'construction' ? 'text-stone-900 font-medium' : 'text-stone-400'}`}>
                  Turnkey Rates & Design Included
                </span>
              </div>
            </button>

            {/* Service 3: Design Cost */}
            <button
              type="button"
              onClick={() => setActiveServiceTab('design')}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wide uppercase transition-all ${
                activeServiceTab === 'design'
                  ? 'bg-amber-400 text-stone-950 shadow-md font-bold'
                  : 'text-stone-300 hover:text-white hover:bg-stone-800/80'
              }`}
            >
              <PenTool className="w-4 h-4" />
              <div className="text-left">
                <span>3. Design Cost</span>
                <span className={`block text-[10px] font-normal normal-case ${activeServiceTab === 'design' ? 'text-stone-900 font-medium' : 'text-stone-400'}`}>
                  Design Rates &amp; Package Scope
                </span>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="p-2.5 text-stone-400 hover:text-white rounded-xl hover:bg-stone-800 transition-colors self-end sm:self-center"
            title="Refresh All Architecture Data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      )}

      {/* ==================================================== */}
      {/* SERVICE 1: CUSTOMIZATION COST */}
      {/* ==================================================== */}
      {activeServiceTab === 'customization' && (
        <div className="space-y-6">
          {/* Customization Sub-Tab Navigation */}
          <div className="flex flex-wrap items-center gap-2 border-b border-stone-800 pb-3">
            <button
              type="button"
              onClick={() => setCustomizationSubTab('rooms')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wider uppercase transition-colors ${
                customizationSubTab === 'rooms'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              <span>Room Specifications ({rooms.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizationSubTab('pricing')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wider uppercase transition-colors ${
                customizationSubTab === 'pricing'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Customization Pricing ({customizationRates.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizationSubTab('settings')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wider uppercase transition-colors ${
                customizationSubTab === 'settings'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Area & Allowance Rules</span>
            </button>
          </div>

          {/* Sub-section A: Room Specifications (14 rooms) */}
          {customizationSubTab === 'rooms' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-stone-200 uppercase tracking-wider">
                    Residential Room Area Standards
                  </h3>
                  <p className="text-xs text-stone-400 mt-0.5">
                    Default square footages applied when customers configure spaces in Customization Cost.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoom({
                      id: '',
                      name: '',
                      description: '',
                      displayOrder: rooms.length + 1,
                      basicArea: 80,
                      standardArea: 120,
                      premiumArea: 160,
                      defaultCoverage: 'enclosed',
                      supportsCoverageToggle: false,
                      isActive: true,
                      isSystem: false,
                    })
                    setIsRoomModalOpen(true)
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-semibold text-xs tracking-wider uppercase transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Room Type
                </button>
              </div>

              <div className="bg-stone-900 border border-stone-800 rounded-2xl overflow-hidden shadow-lg">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-950/80 text-stone-400 uppercase tracking-wider text-[11px] border-b border-stone-800">
                      <tr>
                        <th className="py-3 px-4">#</th>
                        <th className="py-3 px-4">Room Name</th>
                        <th className="py-3 px-4">Basic (sq.ft)</th>
                        <th className="py-3 px-4">Standard (sq.ft)</th>
                        <th className="py-3 px-4">Premium (sq.ft)</th>
                        <th className="py-3 px-4">Coverage</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/60 text-stone-300">
                      {rooms.map((room, idx) => (
                        <tr key={room.id} className="hover:bg-stone-800/30 transition-colors">
                          <td className="py-3 px-4 text-stone-500 font-mono">{idx + 1}</td>
                          <td className="py-3 px-4 font-medium text-stone-100">
                            {room.name}
                            {room.isSystem && (
                              <span className="ml-2 text-[10px] text-amber-500/90 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded">
                                Core
                              </span>
                            )}
                            {room.description && (
                              <span className="block text-[11px] text-stone-500 font-normal">
                                {room.description}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono">{room.basicArea}</td>
                          <td className="py-3 px-4 font-mono text-amber-300">{room.standardArea}</td>
                          <td className="py-3 px-4 font-mono">{room.premiumArea}</td>
                          <td className="py-3 px-4">
                            <span className="capitalize text-stone-400">
                              {room.defaultCoverage.replace(/_/g, ' ')}
                            </span>
                            {room.supportsCoverageToggle && (
                              <span className="block text-[10px] text-amber-400">Supports Sky/Covered</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {room.isActive ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3 h-3" /> Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                                <XCircle className="w-3 h-3" /> Inactive
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoom(room)
                                setIsRoomModalOpen(true)
                              }}
                              className="p-1.5 text-stone-400 hover:text-amber-400 hover:bg-stone-800 rounded transition-colors"
                              title="Edit Room Specifications"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {!room.isSystem && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRoom(room.id, room.name)}
                                className="p-1.5 text-stone-500 hover:text-red-400 hover:bg-stone-800 rounded transition-colors"
                                title="Delete Custom Room"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Sub-section B: Customization Pricing (Basic, Standard, Premium rate ranges) */}
          {customizationSubTab === 'pricing' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-stone-200 uppercase tracking-wider">
                  Customization Cost Quotation Rates
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  Quotation rate ranges (₹/sq.ft) applied to calculate estimated customization cost based on calculated built-up area.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {customizationRates.map((rate) => (
                  <div
                    key={rate.packageTier}
                    className="p-5 rounded-2xl bg-stone-900 border border-stone-800 flex flex-col justify-between space-y-4 shadow-lg"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                          Tier: {rate.packageTier}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-800 text-stone-300">
                          {rate.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      <h4 className="text-xl font-medium text-white mt-1">
                        {rate.packageName}
                      </h4>

                      <div className="mt-4 p-4 rounded-xl bg-stone-950 border border-stone-800">
                        <span className="text-[11px] text-stone-500 uppercase tracking-wider block">
                          Customization Quotation Range
                        </span>
                        <span className="text-xl font-semibold text-amber-300 mt-1 block">
                          ₹{rate.minRate.toLocaleString('en-IN')} – ₹{rate.maxRate.toLocaleString('en-IN')}
                          <span className="text-xs font-normal text-stone-400"> / sq.ft</span>
                        </span>
                      </div>

                      {rate.description && (
                        <p className="text-xs text-stone-400 mt-3">
                          {rate.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomizationRate(rate)
                        setIsCustomizationModalOpen(true)
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-stone-700 bg-stone-800/80 hover:bg-stone-800 text-xs font-semibold uppercase tracking-wider text-stone-200 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit Quotation Rates
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sub-section C: Area & Allowance Rules */}
          {customizationSubTab === 'settings' && (
            <form onSubmit={handleSaveAreaSettings} className="space-y-6">
              <div className="bg-stone-900 border border-stone-800 rounded-2xl p-6 shadow-lg max-w-2xl space-y-5">
                <div>
                  <h3 className="text-base font-medium text-stone-100">
                    Wall & Circulation Allowance Configuration
                  </h3>
                  <p className="text-xs text-stone-400 mt-1">
                    Allowance percentage applied to residential room areas to determine total estimated built-up area (10% to 30%).
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-stone-300">
                      Wall & Circulation Allowance
                    </label>
                    <span className="text-sm font-bold text-amber-400 font-mono">
                      {areaSettings.wallCirculationAllowancePercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="30"
                    step="1"
                    value={areaSettings.wallCirculationAllowancePercent}
                    onChange={(e) =>
                      setAreaSettings((prev) => ({
                        ...prev,
                        wallCirculationAllowancePercent: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-amber-400"
                  />
                  <div className="flex justify-between text-[10px] text-stone-500 mt-1">
                    <span>10% (Minimal)</span>
                    <span>20% (Default)</span>
                    <span>30% (Generous)</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-800 space-y-4">
                  <h4 className="text-xs font-semibold text-stone-300 uppercase tracking-wider">
                    Coverage Classification Contribution Rules
                  </h4>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-stone-400 block mb-1">
                        Enclosed Spaces (100% Structural)
                      </label>
                      <input
                        type="number"
                        disabled
                        value={100}
                        className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-stone-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-stone-400 block mb-1">
                        Covered Verandah / Porch (% Chargeable)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={areaSettings.coveredContributionPercent}
                        onChange={(e) =>
                          setAreaSettings((prev) => ({
                            ...prev,
                            coveredContributionPercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-stone-400 block mb-1">
                        Partially Covered Spaces (% Chargeable)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={areaSettings.partiallyCoveredContributionPercent}
                        onChange={(e) =>
                          setAreaSettings((prev) => ({
                            ...prev,
                            partiallyCoveredContributionPercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-stone-400 block mb-1">
                        Open to Sky (Courtyard/Terrace % Chargeable)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={areaSettings.openToSkyContributionPercent}
                        onChange={(e) =>
                          setAreaSettings((prev) => ({
                            ...prev,
                            openToSkyContributionPercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                      <span className="text-[10px] text-stone-500 mt-0.5 block">
                        Default 0% (Open-to-sky does not add to enclosed construction)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-800 flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-semibold text-xs tracking-wider uppercase transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    Save Area Settings
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* SERVICE 2: CONSTRUCTION COST */}
      {/* ==================================================== */}
      {activeServiceTab === 'construction' && (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-stone-200 uppercase tracking-wider">
              Turnkey Construction Quotation Rates
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Configurable quotation ranges per square foot (Includes full architectural design).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {constructionRates.map((rate) => (
              <div
                key={rate.packageTier}
                className="p-5 rounded-2xl bg-stone-900 border border-stone-800 flex flex-col justify-between space-y-4 shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Tier: {rate.packageTier}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-800 text-stone-300">
                      {rate.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <h4 className="text-xl font-medium text-white mt-1">
                    {rate.packageName}
                  </h4>

                  <div className="mt-4 p-4 rounded-xl bg-stone-950 border border-stone-800">
                    <span className="text-[11px] text-stone-500 uppercase tracking-wider block">
                      Quotation Range
                    </span>
                    <span className="text-xl font-semibold text-amber-300 mt-1 block">
                      ₹{rate.minRate.toLocaleString('en-IN')} – ₹{rate.maxRate.toLocaleString('en-IN')}
                      <span className="text-xs font-normal text-stone-400"> / sq.ft</span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingConstructionRate(rate)
                    setIsConstructionModalOpen(true)
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-stone-700 bg-stone-800/80 hover:bg-stone-800 text-xs font-semibold uppercase tracking-wider text-stone-200 transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit Quotation Rates
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* SERVICE 3: DESIGN COST */}
      {/* ==================================================== */}
      {activeServiceTab === 'design' && (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-stone-200 uppercase tracking-wider">
              Architectural Design Packages
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Configure pure design consultancy rates (₹/sq.ft), deliverables, and package details. Fees are calculated dynamically from customer-entered project square footage.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[...designPackages]
              .sort((a, b) => a.displayOrder - b.displayOrder)
              .map((pkg) => (
                <div
                  key={pkg.packageTier}
                  className="p-5 rounded-2xl bg-stone-900 border border-stone-800 flex flex-col justify-between space-y-4 shadow-lg"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                        Tier: {pkg.packageTier} · #{pkg.displayOrder}
                      </span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full ${
                          pkg.isActive
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-stone-800 text-stone-400'
                        }`}
                      >
                        {pkg.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <h4 className="text-lg font-medium text-white mt-1.5">
                      {pkg.packageName}
                    </h4>

                    {/* Min & Max Design Rates */}
                    <div className="mt-3 p-3.5 rounded-xl bg-stone-950 border border-stone-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-stone-400">Minimum Rate:</span>
                        <span className="font-semibold text-amber-300 font-mono">
                          ₹{pkg.minRate.toLocaleString('en-IN')}/sq.ft
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-stone-400">Maximum Rate:</span>
                        <span className="font-semibold text-amber-300 font-mono">
                          ₹{pkg.maxRate.toLocaleString('en-IN')}/sq.ft
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-stone-400 mt-3 line-clamp-2">
                      {pkg.description}
                    </p>

                    {/* Deliverables */}
                    <div className="mt-3 pt-3 border-t border-stone-800 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-stone-500 block">
                        Deliverables:
                      </span>
                      {pkg.deliverables.slice(0, 3).map((d, i) => (
                        <span key={i} className="text-[11px] text-stone-300 block truncate">
                          • {d}
                        </span>
                      ))}
                      {pkg.deliverables.length > 3 && (
                        <span className="text-[10px] text-stone-500">
                          +{pkg.deliverables.length - 3} more deliverables
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingDesignPackage({ ...pkg })
                      setIsDesignModalOpen(true)
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-stone-700 bg-stone-800/80 hover:bg-stone-800 text-xs font-semibold uppercase tracking-wider text-stone-200 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit Package
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* ROOM EDIT MODAL */}
      {/* ==================================================== */}
      {isRoomModalOpen && editingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveRoom}
            className="bg-stone-900 border border-stone-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-white">
              {editingRoom.id ? 'Edit Room Specification' : 'Add New Room Type'}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-stone-300 block mb-1">Room Name</label>
                <input
                  type="text"
                  required
                  value={editingRoom.name}
                  onChange={(e) => setEditingRoom({ ...editingRoom, name: e.target.value })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs text-stone-300 block mb-1">Description</label>
                <input
                  type="text"
                  value={editingRoom.description || ''}
                  onChange={(e) => setEditingRoom({ ...editingRoom, description: e.target.value })}
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Basic (sq.ft)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingRoom.basicArea}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, basicArea: Number(e.target.value) || 1 })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Standard (sq.ft)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingRoom.standardArea}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, standardArea: Number(e.target.value) || 1 })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Premium (sq.ft)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingRoom.premiumArea}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, premiumArea: Number(e.target.value) || 1 })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Default Coverage</label>
                  <select
                    value={editingRoom.defaultCoverage}
                    onChange={(e) =>
                      setEditingRoom({
                        ...editingRoom,
                        defaultCoverage: e.target.value as SpaceCoverageClassification,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="enclosed">Enclosed (100% Wall)</option>
                    <option value="covered">Covered / Porch</option>
                    <option value="partially_covered">Partially Covered</option>
                    <option value="open_to_sky">Open to Sky</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-stone-300 block mb-1">Display Order</label>
                  <input
                    type="number"
                    value={editingRoom.displayOrder}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, displayOrder: Number(e.target.value) || 1 })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 pt-2">
                <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingRoom.supportsCoverageToggle}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, supportsCoverageToggle: e.target.checked })
                    }
                    className="accent-amber-400"
                  />
                  <span>Allow Customer to Change Coverage (Courtyard/Patio)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingRoom.isActive}
                    onChange={(e) => setEditingRoom({ ...editingRoom, isActive: e.target.checked })}
                    className="accent-amber-400"
                  />
                  <span>Active</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-800">
              <button
                type="button"
                onClick={() => setIsRoomModalOpen(false)}
                className="px-4 py-2 text-xs text-stone-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-lg"
              >
                Save Room Spec
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================================================== */}
      {/* CUSTOMIZATION RATE EDIT MODAL */}
      {/* ==================================================== */}
      {isCustomizationModalOpen && editingCustomizationRate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCustomizationRate}
            className="bg-stone-900 border border-stone-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-white">
              Edit {editingCustomizationRate.packageTier.toUpperCase()} Customization Rates
            </h3>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-stone-300 block mb-1">Package Name</label>
                <input
                  type="text"
                  required
                  value={editingCustomizationRate.packageName}
                  onChange={(e) =>
                    setEditingCustomizationRate({
                      ...editingCustomizationRate,
                      packageName: e.target.value,
                    })
                  }
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Minimum Rate (₹/sq.ft)</label>
                  <input
                    type="number"
                    min="100"
                    max="20000"
                    required
                    value={editingCustomizationRate.minRate}
                    onChange={(e) =>
                      setEditingCustomizationRate({
                        ...editingCustomizationRate,
                        minRate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-stone-300 block mb-1">Maximum Rate (₹/sq.ft)</label>
                  <input
                    type="number"
                    min="100"
                    max="20000"
                    required
                    value={editingCustomizationRate.maxRate}
                    onChange={(e) =>
                      setEditingCustomizationRate({
                        ...editingCustomizationRate,
                        maxRate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-stone-300 block mb-1">Description</label>
                <input
                  type="text"
                  value={editingCustomizationRate.description || ''}
                  onChange={(e) =>
                    setEditingCustomizationRate({
                      ...editingCustomizationRate,
                      description: e.target.value,
                    })
                  }
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingCustomizationRate.isActive}
                  onChange={(e) =>
                    setEditingCustomizationRate({
                      ...editingCustomizationRate,
                      isActive: e.target.checked,
                    })
                  }
                  className="accent-amber-400"
                />
                <span>Active Package</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-800">
              <button
                type="button"
                onClick={() => setIsCustomizationModalOpen(false)}
                className="px-4 py-2 text-xs text-stone-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-lg"
              >
                Save Rate Range
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================================================== */}
      {/* CONSTRUCTION RATE EDIT MODAL */}
      {/* ==================================================== */}
      {isConstructionModalOpen && editingConstructionRate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveConstructionRate}
            className="bg-stone-900 border border-stone-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-white">
              Edit {editingConstructionRate.packageTier.toUpperCase()} Construction Rates
            </h3>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Minimum Rate (₹/sq.ft)</label>
                  <input
                    type="number"
                    min="500"
                    max="20000"
                    required
                    value={editingConstructionRate.minRate}
                    onChange={(e) =>
                      setEditingConstructionRate({
                        ...editingConstructionRate,
                        minRate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-stone-300 block mb-1">Maximum Rate (₹/sq.ft)</label>
                  <input
                    type="number"
                    min="500"
                    max="20000"
                    required
                    value={editingConstructionRate.maxRate}
                    onChange={(e) =>
                      setEditingConstructionRate({
                        ...editingConstructionRate,
                        maxRate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingConstructionRate.isActive}
                  onChange={(e) =>
                    setEditingConstructionRate({
                      ...editingConstructionRate,
                      isActive: e.target.checked,
                    })
                  }
                  className="accent-amber-400"
                />
                <span>Active Package</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-800">
              <button
                type="button"
                onClick={() => setIsConstructionModalOpen(false)}
                className="px-4 py-2 text-xs text-stone-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-lg"
              >
                Save Rate Range
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================================================== */}
      {/* DESIGN PACKAGE EDIT MODAL */}
      {/* ==================================================== */}
      {isDesignModalOpen && editingDesignPackage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveDesignPackage}
            className="bg-stone-900 border border-stone-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-white">
              Configure {editingDesignPackage.packageName}
            </h3>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-xs text-stone-300 block mb-1">Package Name</label>
                  <input
                    type="text"
                    required
                    value={editingDesignPackage.packageName}
                    onChange={(e) =>
                      setEditingDesignPackage({ ...editingDesignPackage, packageName: e.target.value })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Display Order</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    required
                    value={editingDesignPackage.displayOrder}
                    onChange={(e) =>
                      setEditingDesignPackage({
                        ...editingDesignPackage,
                        displayOrder: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Min Rate (₹/sq.ft)</label>
                  <input
                    type="number"
                    min="1"
                    max="5000"
                    step="any"
                    required
                    value={editingDesignPackage.minRate}
                    onChange={(e) =>
                      setEditingDesignPackage({
                        ...editingDesignPackage,
                        minRate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Max Rate (₹/sq.ft)</label>
                  <input
                    type="number"
                    min="1"
                    max="5000"
                    step="any"
                    required
                    value={editingDesignPackage.maxRate}
                    onChange={(e) =>
                      setEditingDesignPackage({
                        ...editingDesignPackage,
                        maxRate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-stone-300 block mb-1">Description</label>
                <input
                  type="text"
                  value={editingDesignPackage.description}
                  onChange={(e) =>
                    setEditingDesignPackage({ ...editingDesignPackage, description: e.target.value })
                  }
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs text-stone-300 block mb-1">
                  Deliverables (Comma separated)
                </label>
                <textarea
                  rows={3}
                  value={editingDesignPackage.deliverables.join(', ')}
                  onChange={(e) =>
                    setEditingDesignPackage({
                      ...editingDesignPackage,
                      deliverables: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingDesignPackage.isActive}
                  onChange={(e) =>
                    setEditingDesignPackage({ ...editingDesignPackage, isActive: e.target.checked })
                  }
                  className="accent-amber-400"
                />
                <span>Active Package</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-800">
              <button
                type="button"
                onClick={() => setIsDesignModalOpen(false)}
                className="px-4 py-2 text-xs text-stone-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-lg"
              >
                Save Package Configuration
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
