'use client'

import React, { useState } from 'react'
import { Plus, Minus, Settings2, Sparkles, Trash2, ShieldCheck, Sun, Cloud, Umbrella } from 'lucide-react'
import type {
  AreaCalculationSettings,
  ExteriorPackageTier,
  ExteriorRoomSpec,
  SelectedRoomItem,
  SpaceCoverageClassification,
} from '@/types/exterior'

interface CustomizationRoomsViewProps {
  packageTier: ExteriorPackageTier
  onPackageChange: (tier: ExteriorPackageTier) => void
  roomSpecs: ExteriorRoomSpec[]
  roomSelections: Record<
    string,
    {
      quantity: number
      coverage?: SpaceCoverageClassification
      isCustomDimension?: boolean
      customLength?: number
      customWidth?: number
    }
  >
  onUpdateRoom: (
    roomId: string,
    updates: Partial<{
      quantity: number
      coverage: SpaceCoverageClassification
      isCustomDimension: boolean
      customLength: number
      customWidth: number
    }>
  ) => void
  customRooms: Array<{
    id: string
    name: string
    quantity: number
    length: number
    width: number
    coverage: SpaceCoverageClassification
  }>
  onAddCustomRoom: (room: {
    name: string
    quantity: number
    length: number
    width: number
    coverage: SpaceCoverageClassification
  }) => void
  onRemoveCustomRoom: (id: string) => void
  areaSettings: AreaCalculationSettings
}

export function CustomizationRoomsView({
  packageTier,
  onPackageChange,
  roomSpecs,
  roomSelections,
  onUpdateRoom,
  customRooms,
  onAddCustomRoom,
  onRemoveCustomRoom,
  areaSettings,
}: CustomizationRoomsViewProps) {
  const [showAddModal, setShowAddModal] = useState(false)
  const [newRoomName, setNewRoomName] = useState('')
  const [newRoomLength, setNewRoomLength] = useState(10)
  const [newRoomWidth, setNewRoomWidth] = useState(10)
  const [newRoomCoverage, setNewRoomCoverage] = useState<SpaceCoverageClassification>('enclosed')

  function handleCreateCustomRoom() {
    if (!newRoomName.trim()) return
    onAddCustomRoom({
      name: newRoomName.trim(),
      quantity: 1,
      length: Number(newRoomLength) || 10,
      width: Number(newRoomWidth) || 10,
      coverage: newRoomCoverage,
    })
    setNewRoomName('')
    setShowAddModal(false)
  }

  // Calculate live preview metrics
  let netRoomArea = 0
  let enclosedArea = 0
  let coveredArea = 0
  let openToSkyArea = 0
  let totalRoomCount = 0

  roomSpecs.forEach((spec) => {
    const sel = roomSelections[spec.id]
    const qty = sel?.quantity || 0
    if (qty > 0) {
      totalRoomCount += qty
      let defaultArea = spec.standardArea
      if (packageTier === 'basic') defaultArea = spec.basicArea
      if (packageTier === 'premium') defaultArea = spec.premiumArea

      let unitArea = defaultArea
      if (sel?.isCustomDimension && sel.customLength && sel.customWidth) {
        unitArea = sel.customLength * sel.customWidth
      }
      const roomTotal = unitArea * qty
      netRoomArea += roomTotal

      const cov = sel?.coverage || spec.defaultCoverage
      if (cov === 'enclosed') enclosedArea += roomTotal
      else if (cov === 'covered' || cov === 'partially_covered') coveredArea += roomTotal
      else if (cov === 'open_to_sky') openToSkyArea += roomTotal
    }
  })

  customRooms.forEach((c) => {
    if (c.quantity > 0) {
      totalRoomCount += c.quantity
      const unitArea = (c.length || 0) * (c.width || 0)
      const roomTotal = unitArea * c.quantity
      netRoomArea += roomTotal

      if (c.coverage === 'enclosed') enclosedArea += roomTotal
      else if (c.coverage === 'covered' || c.coverage === 'partially_covered') coveredArea += roomTotal
      else if (c.coverage === 'open_to_sky') openToSkyArea += roomTotal
    }
  })

  const allowancePercent = areaSettings.wallCirculationAllowancePercent || 20
  const chargeableBase =
    enclosedArea +
    coveredArea * ((areaSettings.coveredContributionPercent ?? 100) / 100) +
    openToSkyArea * ((areaSettings.openToSkyContributionPercent ?? 0) / 100)

  const allowanceArea = Math.round(chargeableBase * (allowancePercent / 100))
  const estimatedBuiltUpArea = Math.round(chargeableBase + allowanceArea)

  return (
    <div className="space-y-6">
      {/* Package Selector */}
      <div className="bg-stone-900/80 border border-stone-800 rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold text-amber-500 uppercase tracking-wider">
              Planning Tier
            </span>
            <h3 className="text-base font-medium text-stone-100">
              Select Residential Space Standard
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Updates suggested default dimensions for all 14 room types while keeping your room quantities intact.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 bg-stone-950 p-1.5 rounded-xl border border-stone-800 self-start sm:self-auto">
            {(['basic', 'standard', 'premium'] as ExteriorPackageTier[]).map((tier) => {
              const active = packageTier === tier
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onPackageChange(tier)}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg tracking-wider uppercase transition-all ${
                    active
                      ? 'bg-amber-400 text-stone-950 shadow-md font-bold'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {tier}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Live Area Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gradient-to-br from-stone-900 via-stone-900/90 to-stone-950 border border-stone-800/90 p-4 rounded-2xl">
        <div className="p-3 bg-stone-950/60 rounded-xl border border-stone-800/60">
          <span className="text-[11px] font-medium text-stone-400 block">Rooms Configured</span>
          <span className="text-xl font-light text-stone-100 mt-1 block">
            {totalRoomCount} <span className="text-xs text-stone-400 font-normal">spaces</span>
          </span>
        </div>

        <div className="p-3 bg-stone-950/60 rounded-xl border border-stone-800/60">
          <span className="text-[11px] font-medium text-stone-400 block">Net Room Area</span>
          <span className="text-xl font-light text-stone-100 mt-1 block">
            {Math.round(netRoomArea)} <span className="text-xs text-stone-400 font-normal">sq.ft</span>
          </span>
        </div>

        <div className="p-3 bg-stone-950/60 rounded-xl border border-stone-800/60">
          <span className="text-[11px] font-medium text-stone-400 block">
            Wall & Circ. ({allowancePercent}%)
          </span>
          <span className="text-xl font-light text-amber-400/90 mt-1 block">
            +{allowanceArea} <span className="text-xs text-stone-400 font-normal">sq.ft</span>
          </span>
        </div>

        <div className="p-3 bg-amber-400/10 rounded-xl border border-amber-400/30">
          <span className="text-[11px] font-semibold text-amber-400 block tracking-wide">
            Estimated Built-up
          </span>
          <span className="text-xl font-medium text-amber-400 mt-1 block">
            {estimatedBuiltUpArea} <span className="text-xs font-normal">sq.ft</span>
          </span>
        </div>
      </div>

      {/* Coverage Breakdown pill */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-stone-400 px-1">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-blue-400" />
          Enclosed: <strong className="text-stone-300 font-medium">{Math.round(enclosedArea)} sq.ft</strong>
        </span>
        <span className="text-stone-700">•</span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          Covered / Semi: <strong className="text-stone-300 font-medium">{Math.round(coveredArea)} sq.ft</strong>
        </span>
        <span className="text-stone-700">•</span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          Open-to-sky: <strong className="text-stone-300 font-medium">{Math.round(openToSkyArea)} sq.ft</strong> (non-chargeable)
        </span>
      </div>

      {/* Room Selection Grid (14 Default Rooms) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium text-stone-300 uppercase tracking-wider text-xs">
            Residential Rooms & Quantities
          </h4>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Custom Space
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {roomSpecs.map((spec) => {
            const sel = roomSelections[spec.id] || { quantity: 0 }
            const qty = sel.quantity || 0

            let defaultPackageArea = spec.standardArea
            if (packageTier === 'basic') defaultPackageArea = spec.basicArea
            if (packageTier === 'premium') defaultPackageArea = spec.premiumArea

            const isCustom = Boolean(sel.isCustomDimension)
            const unitArea = isCustom && sel.customLength && sel.customWidth
              ? sel.customLength * sel.customWidth
              : defaultPackageArea

            const totalArea = unitArea * qty
            const effectiveCoverage = sel.coverage || spec.defaultCoverage

            return (
              <div
                key={spec.id}
                className={`p-4 rounded-xl border transition-all ${
                  qty > 0
                    ? 'border-stone-700 bg-stone-900/90 shadow-sm'
                    : 'border-stone-800/80 bg-stone-900/30 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h5 className="text-sm font-medium text-stone-200 truncate">
                        {spec.name}
                      </h5>
                      {qty > 0 && (
                        <span className="text-[11px] font-semibold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full">
                          {totalArea} sq.ft
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-400 mt-0.5 line-clamp-1">
                      {spec.description}
                    </p>
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center gap-2 bg-stone-950 border border-stone-800 rounded-lg p-1">
                    <button
                      type="button"
                      aria-label={`Decrease ${spec.name} quantity`}
                      onClick={() => onUpdateRoom(spec.id, { quantity: Math.max(0, qty - 1) })}
                      disabled={qty <= 0}
                      className="w-7 h-7 rounded flex items-center justify-center text-stone-400 hover:text-white hover:bg-stone-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-semibold text-stone-100">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${spec.name} quantity`}
                      onClick={() => onUpdateRoom(spec.id, { quantity: qty + 1 })}
                      className="w-7 h-7 rounded flex items-center justify-center text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Sub-controls when selected */}
                {qty > 0 && (
                  <div className="mt-3 pt-3 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {/* Coverage Toggle for Courtyard, Patio, Sitout */}
                    {spec.supportsCoverageToggle ? (
                      <div className="flex items-center gap-1 bg-stone-950 p-1 rounded-md border border-stone-800">
                        <button
                          type="button"
                          onClick={() => onUpdateRoom(spec.id, { coverage: 'open_to_sky' })}
                          className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                            effectiveCoverage === 'open_to_sky'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'text-stone-400 hover:text-stone-300'
                          }`}
                        >
                          Open to Sky
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateRoom(spec.id, { coverage: 'partially_covered' })}
                          className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                            effectiveCoverage === 'partially_covered'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'text-stone-400 hover:text-stone-300'
                          }`}
                        >
                          Partial
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateRoom(spec.id, { coverage: 'covered' })}
                          className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                            effectiveCoverage === 'covered'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'text-stone-400 hover:text-stone-300'
                          }`}
                        >
                          Covered
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-stone-400">
                        Default: <strong className="text-stone-300 font-medium">{defaultPackageArea} sq.ft</strong> / unit
                      </span>
                    )}

                    {/* Custom dimension toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRoom(spec.id, {
                          isCustomDimension: !isCustom,
                          customLength: isCustom ? undefined : Math.round(Math.sqrt(defaultPackageArea)),
                          customWidth: isCustom ? undefined : Math.round(Math.sqrt(defaultPackageArea)),
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                        isCustom
                          ? 'bg-amber-400/10 border-amber-400/40 text-amber-300'
                          : 'bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <Settings2 className="w-3 h-3" />
                      {isCustom ? 'Custom Size Active' : 'Custom L × W'}
                    </button>
                  </div>
                )}

                {/* Custom Dimensions Inputs */}
                {qty > 0 && isCustom && (
                  <div className="mt-2.5 p-2.5 bg-stone-950/80 rounded-lg border border-amber-500/20 flex items-center gap-3">
                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-xs text-stone-400">Length:</span>
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={sel.customLength || 10}
                        onChange={(e) =>
                          onUpdateRoom(spec.id, { customLength: Number(e.target.value) || 1 })
                        }
                        className="w-16 bg-stone-900 border border-stone-800 rounded px-2 py-1 text-xs text-white text-center focus:border-amber-400 focus:outline-none"
                      />
                      <span className="text-xs text-stone-400">ft</span>
                    </div>

                    <span className="text-stone-600">×</span>

                    <div className="flex-1 flex items-center gap-2">
                      <span className="text-xs text-stone-400">Width:</span>
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={sel.customWidth || 10}
                        onChange={(e) =>
                          onUpdateRoom(spec.id, { customWidth: Number(e.target.value) || 1 })
                        }
                        className="w-16 bg-stone-900 border border-stone-800 rounded px-2 py-1 text-xs text-white text-center focus:border-amber-400 focus:outline-none"
                      />
                      <span className="text-xs text-stone-400">ft</span>
                    </div>

                    <span className="text-xs font-semibold text-amber-400 pl-2">
                      = {(sel.customLength || 10) * (sel.customWidth || 10)} sq.ft
                    </span>
                  </div>
                )}
              </div>
            )
          })}

          {/* Custom user-added spaces */}
          {customRooms.map((custom) => (
            <div
              key={custom.id}
              className="p-4 rounded-xl border border-amber-500/30 bg-stone-900/90 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h5 className="text-sm font-medium text-amber-300 truncate">
                      {custom.name}
                    </h5>
                    <span className="text-[10px] uppercase font-bold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded">
                      Custom Space
                    </span>
                  </div>
                  <p className="text-xs text-stone-400 mt-0.5">
                    {custom.length}ft × {custom.width}ft ({custom.length * custom.width} sq.ft / unit)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-stone-200">
                    {custom.length * custom.width * custom.quantity} sq.ft
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove custom room ${custom.name}`}
                    onClick={() => onRemoveCustomRoom(custom.id)}
                    className="p-1 text-stone-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Custom Space Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-stone-900 border border-stone-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-medium text-white">Add Custom Architectural Room</h3>
            <p className="text-xs text-stone-400">
              Provide room name and dimensions. Area will automatically be included in your residential built-up estimate.
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-stone-300 block mb-1">Room Name</label>
                <input
                  type="text"
                  placeholder="e.g., Home Theater, Library, Prayer Alcove"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Length (feet)</label>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={newRoomLength}
                    onChange={(e) => setNewRoomLength(Number(e.target.value) || 1)}
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-stone-300 block mb-1">Width (feet)</label>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={newRoomWidth}
                    onChange={(e) => setNewRoomWidth(Number(e.target.value) || 1)}
                    className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-stone-300 block mb-1">Coverage Classification</label>
                <select
                  value={newRoomCoverage}
                  onChange={(e) => setNewRoomCoverage(e.target.value as SpaceCoverageClassification)}
                  className="w-full bg-stone-950 border border-stone-800 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                >
                  <option value="enclosed">Enclosed (100% Structural)</option>
                  <option value="covered">Covered / Verandah</option>
                  <option value="partially_covered">Partially Covered</option>
                  <option value="open_to_sky">Open to Sky (Courtyard/Terrace)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-medium text-stone-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateCustomRoom}
                disabled={!newRoomName.trim()}
                className="px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-lg disabled:opacity-40 transition-colors"
              >
                Add Space
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
