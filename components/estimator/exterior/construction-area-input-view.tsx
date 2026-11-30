'use client'

import React from 'react'
import { Building2, Info, Sparkles } from 'lucide-react'

interface ConstructionAreaInputViewProps {
  totalSquareFootage: number
  onSquareFootageChange: (sqft: number) => void
  onContinue?: () => void
}

const COMMON_BENCHMARKS = [
  { label: '1,500 sq.ft', value: 1500, note: 'Compact 3 BHK Villa' },
  { label: '2,000 sq.ft', value: 2000, note: 'Spacious 3 BHK Residence' },
  { label: '2,500 sq.ft', value: 2500, note: 'Contemporary 4 BHK Villa' },
  { label: '3,500 sq.ft', value: 3500, note: 'Grand Luxury Estate' },
]

export function ConstructionAreaInputView({
  totalSquareFootage,
  onSquareFootageChange,
  onContinue,
}: ConstructionAreaInputViewProps) {
  return (
    <div className="max-w-xl mx-auto space-y-6 pt-2">
      <form
        className="details-form space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (onContinue) onContinue()
        }}
        noValidate
      >
        <div>
          <label htmlFor="exterior-total-area" className="flex items-center justify-between">
            <span>Total Residential Construction Area</span>
            <span className="text-[11px] font-normal text-[#736046] lowercase tracking-normal">
              in square feet (sq.ft)
            </span>
          </label>

          <div className="relative">
            <input
              id="exterior-total-area"
              type="number"
              min={100}
              max={50000}
              step={10}
              placeholder="e.g. 2500"
              value={totalSquareFootage || ''}
              onChange={(e) => onSquareFootageChange(Math.max(0, Number(e.target.value)))}
              autoFocus
              className="pr-16 text-lg font-bold font-mono"
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-xs font-bold text-[#736046] uppercase tracking-wider bg-[#ebe8df] px-2 py-1 rounded">
              sq.ft
            </div>
          </div>

          <p className="field-note">
            Enter the approximate required built-up area for your residential property. This figure will be used to calculate your complete construction quotation range.
          </p>
        </div>

        {/* Quick Planning Benchmarks */}
        <div className="space-y-2 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#42463b] block">
            Common Planning Benchmarks:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {COMMON_BENCHMARKS.map((b) => {
              const isSelected = totalSquareFootage === b.value
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onSquareFootageChange(b.value)}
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
            <span className="font-bold text-[#1f231d] block">Turnkey Architectural Guarantee</span>
            <p className="leading-relaxed">
              Every SYLEN DESIGNS construction quotation includes complete architectural plans, 3D elevation renders, structural engineering drawings, and turnkey on-site execution.
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}
