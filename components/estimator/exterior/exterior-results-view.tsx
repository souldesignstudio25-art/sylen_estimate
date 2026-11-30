'use client'

import React from 'react'
import {
  Download,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  Building2,
  FileText,
  Ruler,
  Hammer,
  PenTool,
} from 'lucide-react'
import type {
  CalculationBreakdown,
  ExteriorPackageTier,
  ExteriorServiceType,
  SelectedRoomItem,
} from '@/types'

interface ExteriorResultsViewProps {
  estimateId: string
  customerName: string
  mobileNumber: string
  e164PhoneNumber: string
  serviceType: ExteriorServiceType
  packageTier: ExteriorPackageTier
  breakdown?: CalculationBreakdown
  onStartNew: () => void
  onDownloadPdf: () => void
  isDownloadingPdf?: boolean
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  return '₹' + amount.toLocaleString('en-IN')
}

export function ExteriorResultsView({
  estimateId,
  customerName,
  mobileNumber,
  e164PhoneNumber,
  serviceType,
  packageTier,
  breakdown,
  onStartNew,
  onDownloadPdf,
  isDownloadingPdf = false,
}: ExteriorResultsViewProps) {
  const roomsCalc = breakdown?.customizationRooms
  const constructionCalc = breakdown?.constructionCost
  const designCalc = breakdown?.designCost

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Brand & Reference Header */}
      <div className="bg-gradient-to-b from-stone-900 to-stone-950 border border-stone-800 rounded-3xl p-6 sm:p-8 text-center sm:text-left relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-800 pb-6">
          <div>
            <span className="text-[11px] font-semibold tracking-widest text-amber-400 uppercase">
              SYLEN DESIGNS • ARCHITECTURAL ESTIMATION
            </span>
            <h2 className="text-2xl sm:text-3xl font-light text-white tracking-tight mt-1">
              Residential Estimate Summary
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              Prepared exclusively for <strong className="text-stone-200">{customerName}</strong> ({e164PhoneNumber || mobileNumber})
            </p>
          </div>

          <div className="sm:text-right">
            <span className="text-[11px] text-stone-500 block uppercase tracking-wider font-mono">
              Enquiry Reference
            </span>
            <span className="text-sm font-mono font-medium text-amber-400 bg-amber-400/10 px-3 py-1 rounded-full border border-amber-400/20 inline-block mt-1">
              {estimateId}
            </span>
          </div>
        </div>

        {/* Highlight Banner depending on Service */}
        <div className="pt-6">
          {serviceType === 'customization-rooms' && roomsCalc && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-950/70 p-6 rounded-2xl border border-stone-800">
                <div>
                  <span className="text-xs uppercase font-semibold text-amber-400 tracking-wider">
                    Calculated Built-up Area ({packageTier.toUpperCase()} STANDARD)
                  </span>
                  <div className="text-3xl sm:text-4xl font-light text-white mt-1">
                    {roomsCalc.estimatedBuiltUpArea} <span className="text-lg font-normal text-stone-400">sq.ft</span>
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    Based on {roomsCalc.totalRoomsCount} configured rooms ({roomsCalc.netRoomArea} sq.ft net area) + {roomsCalc.allowancePercent}% circulation allowance.
                  </p>
                </div>

                <div className="px-4 py-2 rounded-xl bg-amber-400/10 border border-amber-400/20 text-xs text-amber-300 font-medium self-start sm:self-auto">
                  Residential Area Planning
                </div>
              </div>

              {/* Area Breakdown Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-stone-900/60 rounded-xl border border-stone-800">
                  <span className="text-[11px] text-stone-400 block">Enclosed Area</span>
                  <span className="text-lg font-light text-stone-200 mt-1 block">
                    {roomsCalc.enclosedArea} sq.ft
                  </span>
                </div>
                <div className="p-3.5 bg-stone-900/60 rounded-xl border border-stone-800">
                  <span className="text-[11px] text-stone-400 block">Covered / Porch</span>
                  <span className="text-lg font-light text-stone-200 mt-1 block">
                    {roomsCalc.coveredArea} sq.ft
                  </span>
                </div>
                <div className="p-3.5 bg-stone-900/60 rounded-xl border border-stone-800">
                  <span className="text-[11px] text-stone-400 block">Open to Sky</span>
                  <span className="text-lg font-light text-amber-400 mt-1 block">
                    {roomsCalc.openToSkyArea} sq.ft
                  </span>
                </div>
                <div className="p-3.5 bg-stone-900/60 rounded-xl border border-stone-800">
                  <span className="text-[11px] text-stone-400 block">Wall Allowance</span>
                  <span className="text-lg font-light text-stone-200 mt-1 block">
                    +{roomsCalc.wallCirculationAllowanceArea} sq.ft
                  </span>
                </div>
              </div>

              {/* Detailed Room Table */}
              <div className="mt-4 bg-stone-950/80 rounded-2xl border border-stone-800 overflow-hidden">
                <div className="p-4 border-b border-stone-800 flex items-center justify-between">
                  <h4 className="text-xs uppercase font-semibold text-stone-300 tracking-wider">
                    Configured Room Dimensions & Classifications
                  </h4>
                  <span className="text-xs text-stone-400">
                    {roomsCalc.selectedRooms.length} room types
                  </span>
                </div>

                <div className="divide-y divide-stone-800/60 max-h-80 overflow-y-auto">
                  {roomsCalc.selectedRooms.map((r: SelectedRoomItem, idx: number) => (
                    <div
                      key={idx}
                      className="p-3.5 flex items-center justify-between text-xs hover:bg-stone-900/40 transition-colors"
                    >
                      <div>
                        <span className="font-medium text-stone-200 block">
                          {r.name} <span className="text-stone-400 font-normal">× {r.quantity}</span>
                        </span>
                        <span className="text-[11px] text-stone-400">
                          {r.isCustomDimension
                            ? `Custom: ${r.customLength}ft × ${r.customWidth}ft`
                            : 'Package Standard Default'}{' '}
                          • Classification: <strong className="text-stone-300 capitalize">{(r.coverage || 'enclosed').replace(/_/g, ' ')}</strong>
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-stone-200 block">
                          {r.totalArea} sq.ft
                        </span>
                        <span className="text-[10px] text-stone-400">
                          ({r.areaPerUnit} sq.ft / unit)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-stone-400 italic">
                * Note: Customization Rooms calculates approximate residential planning square footage. It does not constitute a construction quotation.
              </p>
            </div>
          )}

          {serviceType === 'construction-cost' && constructionCalc && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-950/70 p-6 rounded-2xl border border-stone-800">
                <div>
                  <span className="text-xs uppercase font-semibold text-amber-400 tracking-wider">
                    Turnkey Construction Quotation Range ({packageTier.toUpperCase()})
                  </span>
                  <div className="text-3xl sm:text-4xl font-light text-white mt-1">
                    {formatPriceINR(constructionCalc.minQuotation)} – {formatPriceINR(constructionCalc.maxQuotation)}
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    For {constructionCalc.totalSquareFootage.toLocaleString('en-IN')} sq.ft built-up area at ₹{constructionCalc.minRate.toLocaleString('en-IN')}–₹{constructionCalc.maxRate.toLocaleString('en-IN')} / sq.ft.
                  </p>
                </div>

                <div className="px-4 py-2 rounded-xl bg-amber-400/10 border border-amber-400/20 text-xs text-amber-300 font-medium self-start sm:self-auto">
                  ✓ Full Architectural Design Included
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 bg-stone-950/60 rounded-xl border border-stone-800">
                  <span className="text-xs text-stone-400 block">Total Area</span>
                  <span className="text-xl font-light text-stone-100 mt-1 block">
                    {constructionCalc.totalSquareFootage.toLocaleString('en-IN')} sq.ft
                  </span>
                </div>
                <div className="p-4 bg-stone-950/60 rounded-xl border border-stone-800">
                  <span className="text-xs text-stone-400 block">Selected Package</span>
                  <span className="text-xl font-medium text-amber-400 mt-1 block uppercase">
                    {packageTier}
                  </span>
                </div>
                <div className="p-4 bg-stone-950/60 rounded-xl border border-stone-800">
                  <span className="text-xs text-stone-400 block">Quotation Rate Range</span>
                  <span className="text-xl font-light text-stone-100 mt-1 block">
                    ₹{constructionCalc.minRate} – ₹{constructionCalc.maxRate} <span className="text-xs font-normal text-stone-400">/ sq.ft</span>
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-stone-400 italic">
                * Note: This indicative quotation includes turnkey structural construction, exterior finishes, and comprehensive architectural design. Final costing is subject to site surveys and architectural specifications.
              </p>
            </div>
          )}

          {serviceType === 'design-cost' && designCalc && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-950/70 p-6 rounded-2xl border border-stone-800">
                <div>
                  <span className="text-xs uppercase font-semibold text-amber-400 tracking-wider">
                    Architectural Design Quotation ({designCalc.packageName})
                  </span>
                  <div className="text-3xl sm:text-4xl font-light text-white mt-1">
                    {designCalc.minDesignFee === designCalc.maxDesignFee
                      ? formatPriceINR(designCalc.minDesignFee)
                      : `${formatPriceINR(designCalc.minDesignFee)} – ${formatPriceINR(designCalc.maxDesignFee)}`}
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    Calculated for assigned package area of {designCalc.assignedArea} sq.ft at{' '}
                    {designCalc.minRate === designCalc.maxRate
                      ? `₹${designCalc.minRate}/sq.ft`
                      : `₹${designCalc.minRate}–₹${designCalc.maxRate}/sq.ft`}
                    .
                  </p>
                </div>

                <div className="px-4 py-2 rounded-xl bg-amber-400/10 border border-amber-400/20 text-xs text-amber-300 font-medium self-start sm:self-auto">
                  Architectural Consultancy
                </div>
              </div>

              {/* Deliverables List */}
              <div className="p-5 bg-stone-950/80 rounded-2xl border border-stone-800 space-y-2">
                <span className="text-xs uppercase tracking-wider font-semibold text-stone-300 block mb-2">
                  Package Deliverables Included:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {designCalc.deliverables.map((item: string, idx: number) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-stone-300">
                      <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-stone-400 italic">
                * Note: Pure architectural design services only. Does not include civil execution or construction contractor fees.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-stone-800">
        <button
          type="button"
          onClick={onStartNew}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-white text-xs font-semibold uppercase tracking-wider transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Calculate Another Enquiry
        </button>

        <button
          type="button"
          onClick={onDownloadPdf}
          disabled={isDownloadingPdf}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-semibold text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 disabled:opacity-50 transition-all"
        >
          <Download className="w-4 h-4" />
          {isDownloadingPdf ? 'Generating PDF...' : 'Download Detailed PDF'}
        </button>
      </div>
    </div>
  )
}
