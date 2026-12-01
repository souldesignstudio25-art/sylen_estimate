'use client'

import React from 'react'
import { Info, PenTool } from 'lucide-react'
import type { ExteriorPackageTier } from '@/types/exterior'

export function parseDesignSquareFootage(rawValue: string): number | null {
  const trimmed = rawValue.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) return null
  return Math.round(num * 100) / 100
}

interface DesignAreaInputViewProps {
  selectedPackageName: string
  selectedPackageTier: ExteriorPackageTier
  areaInput: string
  onAreaInputChange: (value: string) => void
  onContinue?: () => void
}

const COMMON_DESIGN_AREAS = [
  { label: '1,200 sq.ft', value: '1200', note: 'Compact Residence' },
  { label: '1,500 sq.ft', value: '1500', note: 'Standard 3 BHK Home' },
  { label: '2,200 sq.ft', value: '2200', note: 'Spacious 4 BHK Villa' },
  { label: '3,200 sq.ft', value: '3200', note: 'Luxury Residence' },
]

export function DesignAreaInputView({
  selectedPackageName,
  selectedPackageTier,
  areaInput,
  onAreaInputChange,
  onContinue,
}: DesignAreaInputViewProps) {
  const trimmed = areaInput.trim()
  const parsed = parseDesignSquareFootage(areaInput)
  const hasInvalidNonEmpty = trimmed.length > 0 && parsed === null

  return (
    <div className="max-w-xl mx-auto space-y-6 pt-2">
      {/* Selected Package Reminder */}
      <div className="p-4 bg-[#f7f5f0] border border-[#dcd7cb] rounded-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#1f231d] text-white flex items-center justify-center shrink-0">
            <PenTool className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#736046] block">
              Selected Design Package
            </span>
            <span className="font-serif text-base font-bold text-[#1f231d]">
              {selectedPackageName}
            </span>
          </div>
        </div>
        <span className="px-2.5 py-1 bg-white border border-[#dcd7cb] rounded text-[10px] font-bold uppercase tracking-wider text-[#1f231d] shrink-0">
          {selectedPackageTier} Tier
        </span>
      </div>

      <form
        className="details-form space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (onContinue) onContinue()
        }}
        noValidate
      >
        <div>
          <label htmlFor="design-project-area" className="flex items-center justify-between">
            <span>Total Project Area (sq.ft)</span>
            <span className="text-[11px] font-normal text-[#736046] lowercase tracking-normal">
              decimals supported
            </span>
          </label>

          <div className="relative">
            <input
              id="design-project-area"
              type="number"
              inputMode="decimal"
              min="0.01"
              max="1000000"
              step="any"
              placeholder="e.g. 1500"
              value={areaInput}
              onKeyDown={(e) => {
                if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
                  e.preventDefault()
                }
              }}
              onChange={(e) => {
                const val = e.target.value
                if (val === '') {
                  onAreaInputChange('')
                  return
                }
                const num = Number(val)
                if (!Number.isNaN(num) && num < 0) return
                onAreaInputChange(val)
              }}
              autoFocus
              className="pr-16 text-lg font-bold font-mono"
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-xs font-bold text-[#736046] uppercase tracking-wider bg-[#ebe8df] px-2 py-1 rounded">
              sq.ft
            </div>
          </div>

          {hasInvalidNonEmpty ? (
            <p className="text-xs font-semibold text-rose-700 mt-1.5" role="alert">
              Please enter a positive square footage greater than zero (up to 1,000,000 sq.ft).
            </p>
          ) : (
            <p className="field-note">
              Enter your total built-up or planned project area in square feet. You can go back to change your package at any time without losing this value.
            </p>
          )}
        </div>

        {/* Quick Planning Benchmarks */}
        <div className="space-y-2 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#42463b] block">
            Quick Area Presets:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {COMMON_DESIGN_AREAS.map((b) => {
              const isSelected = parsed === Number(b.value)
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onAreaInputChange(b.value)}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    isSelected
                      ? 'border-[#1f231d] bg-[#fbfaf7] ring-1 ring-[#1f231d]'
                      : 'border-[#dcd7cb] bg-white hover:border-[#736046]'
                  }`}
                >
                  <span className="text-xs font-bold text-[#1f231d] block font-mono">
                    {b.label}
                  </span>
                  <span className="text-[10px] text-[#736046] block truncate">
                    {b.note}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Informational Callout */}
        <div className="p-4 bg-[#fbfaf7] border border-[#dcd7cb] rounded-xl flex items-start gap-3 text-xs text-[#42463b]">
          <Info className="w-4 h-4 text-[#736046] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold text-[#1f231d] block">Pure Architectural Consultancy</span>
            <p className="leading-relaxed">
              Your architectural design fee is calculated directly on your entered square footage for the {selectedPackageName} package.
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}
