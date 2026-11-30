'use client'

import React, { useState } from 'react'
import {
  Plus,
  Minus,
  Sliders,
  Trash2,
  X,
  Sun,
  Umbrella,
  Cloud,
  Check,
  RotateCcw,
} from 'lucide-react'
import type {
  ExteriorRoomSpec,
  SpaceCoverageClassification,
} from '@/types/exterior'

interface CustomizationRoomsViewProps {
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
  onClearAll?: () => void
}

export function CustomizationRoomsView({
  roomSpecs,
  roomSelections,
  onUpdateRoom,
  customRooms,
  onAddCustomRoom,
  onRemoveCustomRoom,
  onClearAll,
}: CustomizationRoomsViewProps) {
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingCustomDimensionsFor, setEditingCustomDimensionsFor] = useState<string | null>(null)
  const [newRoomName, setNewRoomName] = useState('')
  const [newRoomLength, setNewRoomLength] = useState(12)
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

  // Count configured rooms and total quantity
  let configuredRoomTypesCount = 0
  let totalUnitsCount = 0

  roomSpecs.forEach((spec) => {
    const sel = roomSelections[spec.id]
    const qty = sel?.quantity || 0
    if (qty > 0) {
      configuredRoomTypesCount++
      totalUnitsCount += qty
    }
  })

  customRooms.forEach((c) => {
    if (c.quantity > 0) {
      configuredRoomTypesCount++
      totalUnitsCount += c.quantity
    }
  })

  return (
    <div className="space-y-5 pt-1">
      {/* Top Toolbar matching Interior Custom Spaces Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#1f231d]">
            Configured Rooms:
          </span>
          <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-[#1f231d] text-white">
            {configuredRoomTypesCount} types ({totalUnitsCount} spaces)
          </span>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {configuredRoomTypesCount > 0 && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="btn-admin-secondary px-3 py-1.5 text-xs rounded-md font-bold uppercase tracking-wider inline-flex items-center gap-1.5 text-[#42463b] hover:text-[#1f231d]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="btn-admin-secondary px-3 py-1.5 text-xs rounded-md font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Room</span>
          </button>
        </div>
      </div>

      {/* 14 Default Residential Rooms Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {roomSpecs.map((spec, idx) => {
          const sel = roomSelections[spec.id] || { quantity: 0 }
          const qty = sel.quantity || 0
          const isSelected = qty > 0
          const isEditingDim = editingCustomDimensionsFor === spec.id
          const hasCustomDim = Boolean(sel.isCustomDimension && sel.customLength && sel.customWidth)
          const currentCoverage = sel.coverage || spec.defaultCoverage || 'enclosed'
          const isCourtyardOrPatio = spec.id === 'courtyard' || spec.id === 'patio' || spec.supportsCoverageToggle

          return (
            <div
              key={spec.id}
              className={`p-4 rounded-xl border-2 transition-all duration-200 flex flex-col justify-between ${
                isSelected
                  ? 'border-[#1f231d] bg-white shadow-sm ring-1 ring-[#1f231d]'
                  : 'border-[#dcd7cb] bg-white hover:border-[#736046]'
              }`}
            >
              <div>
                {/* Header: Index, Title, Quantity Stepper */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-[#ebe8df] text-[#1f231d] text-[10px] font-bold flex items-center justify-center shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h4 className="font-bold text-sm text-[#1f231d] truncate" title={spec.name}>
                      {spec.name}
                    </h4>
                  </div>

                  {/* Stepper Controls */}
                  <div className="flex items-center gap-1.5 shrink-0 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateRoom(spec.id, { quantity: Math.max(0, qty - 1) })}
                      disabled={qty <= 0}
                      className="w-7 h-7 rounded flex items-center justify-center text-[#1f231d] hover:bg-[#1f231d] hover:text-white transition disabled:opacity-30 disabled:pointer-events-none"
                      aria-label={`Decrease ${spec.name} quantity`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold text-[#1f231d]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateRoom(spec.id, { quantity: qty + 1 })}
                      className="w-7 h-7 rounded flex items-center justify-center text-[#1f231d] hover:bg-[#1f231d] hover:text-white transition"
                      aria-label={`Increase ${spec.name} quantity`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Subtitle / Description */}
                <div className="mt-2 text-[11px] text-[#736046] font-medium flex items-center justify-between">
                  <span>
                    {spec.category === 'courtyard'
                      ? 'Courtyard Space'
                      : spec.category === 'patio'
                      ? 'Patio & Deck'
                      : spec.defaultCoverage === 'covered'
                      ? 'Covered Space'
                      : 'Enclosed Room'}
                  </span>
                  {hasCustomDim && (
                    <span className="text-[10px] uppercase font-bold text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded">
                      Custom Size
                    </span>
                  )}
                </div>

                {/* Courtyard / Patio Coverage Classification Toggle */}
                {isCourtyardOrPatio && qty > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-[#ebe8df]">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-[#42463b] block mb-1">
                      Coverage Type:
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'open_to_sky', label: 'Open', icon: Sun },
                          { id: 'covered', label: 'Covered', icon: Umbrella },
                          { id: 'partially_covered', label: 'Partial', icon: Cloud },
                        ] as const
                      ).map((c) => {
                        const active = currentCoverage === c.id
                        const CoverageIcon = c.icon
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onUpdateRoom(spec.id, { coverage: c.id })}
                            className={`py-1 px-1.5 text-[10px] font-bold rounded flex items-center justify-center gap-1 transition ${
                              active
                                ? 'bg-[#1f231d] text-white shadow-xs'
                                : 'bg-[#f7f5f0] text-[#42463b] hover:bg-[#ebe8df]'
                            }`}
                          >
                            <CoverageIcon className="w-2.5 h-2.5" />
                            <span>{c.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Custom Dimensions Form */}
                {isEditingDim && (
                  <div className="mt-2.5 p-2.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg space-y-2 animate-in fade-in-50">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#1f231d]">
                      <span>Custom Dimensions (ft)</span>
                      <button
                        type="button"
                        onClick={() => setEditingCustomDimensionsFor(null)}
                        className="text-[#736046] hover:text-[#1f231d]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-[#42463b] block mb-0.5">Length (ft)</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={sel.customLength || 12}
                          onChange={(e) =>
                            onUpdateRoom(spec.id, {
                              isCustomDimension: true,
                              customLength: Number(e.target.value) || 1,
                              customWidth: sel.customWidth || 10,
                            })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#dcd7cb] rounded bg-white text-[#1f231d] outline-none focus:border-[#736046]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[#42463b] block mb-0.5">Width (ft)</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={sel.customWidth || 10}
                          onChange={(e) =>
                            onUpdateRoom(spec.id, {
                              isCustomDimension: true,
                              customLength: sel.customLength || 12,
                              customWidth: Number(e.target.value) || 1,
                            })
                          }
                          className="w-full h-8 px-2 text-xs border border-[#dcd7cb] rounded bg-white text-[#1f231d] outline-none focus:border-[#736046]"
                        />
                      </div>
                    </div>

                    <div className="text-[10px] text-[#736046] flex items-center justify-between pt-1">
                      <span>Area: {(sel.customLength || 12) * (sel.customWidth || 10)} sq.ft</span>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateRoom(spec.id, {
                            isCustomDimension: false,
                            customLength: undefined,
                            customWidth: undefined,
                          })
                          setEditingCustomDimensionsFor(null)
                        }}
                        className="text-rose-700 hover:underline font-semibold"
                      >
                        Reset to default
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Card Footer: Dimensions Button */}
              <div className="mt-3 pt-2 border-t border-[#ebe8df] flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setEditingCustomDimensionsFor(isEditingDim ? null : spec.id)
                  }
                  className="inline-flex items-center gap-1 text-[#736046] hover:text-[#1f231d] font-bold tracking-wide"
                >
                  <Sliders className="w-3 h-3" />
                  <span>{hasCustomDim ? `${sel.customLength}×${sel.customWidth}ft` : 'Set L × W'}</span>
                </button>

                <span className="text-[10px] text-[#42463b] font-medium">
                  {qty > 0 ? `${qty} unit${qty > 1 ? 's' : ''}` : 'Not selected'}
                </span>
              </div>
            </div>
          )
        })}

        {/* Customer Added Custom Rooms */}
        {customRooms.map((c) => (
          <div
            key={c.id}
            className="p-4 rounded-xl border-2 border-[#1f231d] bg-[#fbfaf7] shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-[#1f231d] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    +
                  </span>
                  <h4 className="font-bold text-sm text-[#1f231d] truncate">
                    {c.name}
                  </h4>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveCustomRoom(c.id)}
                  className="text-rose-600 hover:text-rose-800 p-1 transition"
                  title="Remove custom room"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-2 text-[11px] text-[#736046] font-medium">
                Custom Space · {c.length}ft × {c.width}ft ({c.length * c.width} sq.ft)
              </div>
              <div className="text-[10px] text-[#42463b] capitalize mt-0.5">
                Classification: {c.coverage.replace(/_/g, ' ')}
              </div>
            </div>

            <div className="mt-3 pt-2 border-t border-[#ebe8df] flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#1f231d]">
                Total: {c.length * c.width * c.quantity} sq.ft
              </span>
              <span className="text-[10px] text-[#42463b] font-medium">
                {c.quantity} unit
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Add Custom Room Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in-50">
          <div className="bg-white border border-[#dcd7cb] rounded-xl shadow-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between border-b border-[#ebe8df] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#1f231d]">
                Add Custom Residential Space
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[#42463b] hover:text-[#1f231d]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 details-form">
              <div>
                <label htmlFor="custom-room-name">Space Name</label>
                <input
                  id="custom-room-name"
                  type="text"
                  placeholder="e.g. Prayer / Meditation Sanctum"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="custom-room-length">Length (ft)</label>
                  <input
                    id="custom-room-length"
                    type="number"
                    min={1}
                    max={150}
                    value={newRoomLength}
                    onChange={(e) => setNewRoomLength(Number(e.target.value) || 1)}
                  />
                </div>
                <div>
                  <label htmlFor="custom-room-width">Width (ft)</label>
                  <input
                    id="custom-room-width"
                    type="number"
                    min={1}
                    max={150}
                    value={newRoomWidth}
                    onChange={(e) => setNewRoomWidth(Number(e.target.value) || 1)}
                  />
                </div>
              </div>

              <div>
                <label>Coverage Classification</label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  {(
                    [
                      { id: 'enclosed', label: 'Enclosed', icon: Umbrella },
                      { id: 'covered', label: 'Covered', icon: Cloud },
                      { id: 'open_to_sky', label: 'Open to Sky', icon: Sun },
                    ] as const
                  ).map((c) => {
                    const active = newRoomCoverage === c.id
                    const CIcon = c.icon
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewRoomCoverage(c.id)}
                        className={`py-2 px-2 text-xs font-bold rounded-lg border flex flex-col items-center gap-1 transition ${
                          active
                            ? 'border-[#1f231d] bg-[#1f231d] text-white shadow-xs'
                            : 'border-[#dcd7cb] bg-white text-[#42463b] hover:bg-[#f7f5f0]'
                        }`}
                      >
                        <CIcon className="w-3.5 h-3.5" />
                        <span>{c.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg text-xs text-[#42463b]">
                Estimated Area: <strong className="text-[#1f231d]">{newRoomLength * newRoomWidth} sq.ft</strong>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#ebe8df]">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="btn-admin-secondary px-4 py-2 text-xs rounded-md font-bold uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateCustomRoom}
                disabled={!newRoomName.trim()}
                className="btn-admin-primary px-4 py-2 text-xs rounded-md font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Add Room</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
