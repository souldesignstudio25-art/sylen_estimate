'use client'

import React from 'react'
import { Check, CheckCircle2, AlertCircle, Sparkles, Building, Layers, ShieldCheck } from 'lucide-react'
import type {
  AreaCalculationSettings,
  ExteriorConstructionRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorPackageTier,
  ExteriorRoomSpec,
  ExteriorServiceType,
  SpaceCoverageClassification,
} from '@/types/exterior'

interface ExteriorPackageSelectorProps {
  serviceType: ExteriorServiceType
  packageTier: ExteriorPackageTier
  onPackageChange: (tier: ExteriorPackageTier) => void
  // Customization Rooms Props
  roomSpecs?: ExteriorRoomSpec[]
  roomSelections?: Record<
    string,
    {
      quantity: number
      coverage?: SpaceCoverageClassification
      isCustomDimension?: boolean
      customLength?: number
      customWidth?: number
    }
  >
  customRooms?: Array<{
    id: string
    name: string
    quantity: number
    length: number
    width: number
    coverage: SpaceCoverageClassification
  }>
  areaSettings?: AreaCalculationSettings
  // Construction Cost Props
  totalSquareFootage?: number
  constructionRates?: ExteriorConstructionRateConfig[]
  // Design Cost Props
  designPackages?: ExteriorDesignPackageConfig[]
}

const PACKAGE_METADATA: Record<
  ExteriorPackageTier,
  {
    name: string
    eyebrow: string
    description: string
    popular?: boolean
  }
> = {
  basic: {
    name: 'BASIC',
    eyebrow: 'Everyday Quality',
    description:
      'Solid, climate-resilient residential construction with reliable materials, standard fixtures, and complete architectural documentation.',
  },
  standard: {
    name: 'STANDARD',
    eyebrow: 'Refined Construction',
    description:
      'Noticeably upgraded structural and civil specifications, premium exterior stone louvers, and full architectural detailing.',
    popular: true,
  },
  premium: {
    name: 'PREMIUM',
    eyebrow: 'Luxury Turnkey',
    description:
      'Turnkey luxury execution with imported materials, bespoke facade cladding, smart automation integration, and high-end detailing.',
  },
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Crore`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export function ExteriorPackageSelector({
  serviceType,
  packageTier,
  onPackageChange,
  roomSpecs = [],
  roomSelections = {},
  customRooms = [],
  areaSettings,
  totalSquareFootage = 1500,
  constructionRates = [],
  designPackages = [],
}: ExteriorPackageSelectorProps) {
  // 1. Calculate live area metrics for Customization Rooms
  let netRoomArea = 0
  let enclosedArea = 0
  let coveredArea = 0
  let openToSkyArea = 0
  let totalRoomCount = 0

  if (serviceType === 'customization-rooms') {
    roomSpecs.forEach((spec) => {
      const sel = roomSelections[spec.id]
      const qty = sel?.quantity || 0
      if (qty > 0) {
        totalRoomCount += qty
        let unitArea = spec.standardArea
        if (packageTier === 'basic') unitArea = spec.basicArea
        if (packageTier === 'premium') unitArea = spec.premiumArea

        if (sel.isCustomDimension && sel.customLength && sel.customWidth) {
          unitArea = Math.round(sel.customLength * sel.customWidth * 100) / 100
        }

        const roomTotalArea = unitArea * qty
        netRoomArea += roomTotalArea

        const cov = sel.coverage || spec.defaultCoverage || 'enclosed'
        if (cov === 'enclosed') enclosedArea += roomTotalArea
        else if (cov === 'covered' || cov === 'partially_covered') coveredArea += roomTotalArea
        else if (cov === 'open_to_sky') openToSkyArea += roomTotalArea
      }
    })

    customRooms.forEach((c) => {
      if (c.quantity > 0) {
        totalRoomCount += c.quantity
        const roomTotal = c.length * c.width * c.quantity
        netRoomArea += roomTotal
        if (c.coverage === 'enclosed') enclosedArea += roomTotal
        else if (c.coverage === 'covered' || c.coverage === 'partially_covered') coveredArea += roomTotal
        else if (c.coverage === 'open_to_sky') openToSkyArea += roomTotal
      }
    })
  }

  const allowancePercent = Math.min(
    30,
    Math.max(10, areaSettings?.wallCirculationAllowancePercent ?? 20)
  )
  const chargeableArea = enclosedArea + coveredArea
  const allowanceArea = Math.round(chargeableArea * (allowancePercent / 100))
  const estimatedBuiltUpArea = Math.round(chargeableArea + allowanceArea)

  return (
    <div className="space-y-6 pt-1">
      {/* 3 Package Cards Grid matching Interior finish-card styling */}
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-7"
        role="group"
        aria-label="Select package tier"
      >
        {(['basic', 'standard', 'premium'] as ExteriorPackageTier[]).map((tier) => {
          const isSelected = packageTier === tier
          const meta = PACKAGE_METADATA[tier]

          // Rate config for Construction Cost
          const rateConfig = constructionRates.find((r) => r.packageTier === tier)
          const minRate = rateConfig?.minRate ?? (tier === 'basic' ? 2100 : tier === 'standard' ? 2400 : 3000)
          const maxRate = rateConfig?.maxRate ?? (tier === 'basic' ? 2200 : tier === 'standard' ? 2600 : 3250)
          const minQuotation = Math.round((totalSquareFootage || 0) * minRate)
          const maxQuotation = Math.round((totalSquareFootage || 0) * maxRate)

          // Design Package Config
          const designPkg = designPackages.find((p) => p.packageTier === tier)
          const assignedArea = designPkg?.assignedArea
          const isDesignConfigured = Boolean(assignedArea && assignedArea > 0)
          const designMinFee = isDesignConfigured ? Math.round(assignedArea! * (designPkg?.minRate || 50)) : 0
          const designMaxFee = isDesignConfigured ? Math.round(assignedArea! * (designPkg?.maxRate || 50)) : 0

          return (
            <div
              key={tier}
              data-package={tier}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onClick={() => onPackageChange(tier)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault()
                  onPackageChange(tier)
                }
              }}
              className={`group relative flex flex-col justify-between bg-white border-2 rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shadow-sm p-6 ${
                isSelected
                  ? 'border-[#1f231d] bg-[#fbfaf7] ring-1 ring-[#1f231d] shadow-md'
                  : 'border-[#dcd7cb] hover:border-[#736046] hover:bg-[#faf9f6]'
              }`}
            >
              {/* Popular Tag */}
              {meta.popular && (
                <span className="popular-tag absolute top-3 right-3 z-20">
                  MOST POPULAR
                </span>
              )}

              <div>
                {/* Eyebrow & Title */}
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6e5c43]">
                    {meta.eyebrow}
                  </span>
                </div>

                <h3 className="font-serif text-2xl font-bold text-[#1f231d] tracking-tight mt-1">
                  {serviceType === 'design-cost' && designPkg?.packageName
                    ? designPkg.packageName
                    : meta.name}
                </h3>

                <p className="text-xs text-[#42463b] leading-relaxed mt-2.5">
                  {meta.description}
                </p>

                {/* Service-Specific Metrics Box inside Card */}
                <div className="mt-4 pt-3.5 border-t border-[#ebe8df] space-y-2">
                  {/* Case A: Customization Rooms */}
                  {serviceType === 'customization-rooms' && (
                    <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#736046] block mb-1">
                        Specification Standards:
                      </span>
                      <p className="text-xs text-[#1f231d] font-medium leading-snug">
                        {tier === 'basic'
                          ? 'Optimized functional areas (e.g. Living 120 sq.ft, Master Bed 120 sq.ft)'
                          : tier === 'standard'
                          ? 'Generous contemporary areas (e.g. Living 180 sq.ft, Master Bed 150 sq.ft)'
                          : 'Grand luxury areas (e.g. Living 240 sq.ft, Master Bed 200 sq.ft)'}
                      </p>
                    </div>
                  )}

                  {/* Case B: Construction Cost (No pricing rates shown; features & inclusions only) */}
                  {serviceType === 'construction-cost' && (
                    <div className="space-y-3">
                      <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#736046]">
                            Planned Construction Area:
                          </span>
                          <span className="font-bold text-[#1f231d]">
                            {totalSquareFootage.toLocaleString('en-IN')} sq.ft
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#1f231d] font-semibold pt-1 border-t border-[#ebe8df]">
                          <ShieldCheck className="w-4 h-4 text-[#736046] shrink-0" />
                          <span>Full Architectural Design Included</span>
                        </div>
                      </div>

                      {/* Package Deliverables / Features */}
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#42463b] block">
                          Package Scope & Features:
                        </span>
                        <ul className="space-y-1.5 text-[11px] text-[#42463b]">
                          {tier === 'basic' && (
                            <>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Complete structural planning & blueprint documentation</span>
                              </li>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Durable RCC framing, brickwork & all-weather masonry</span>
                              </li>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Turnkey project execution with quality supervision</span>
                              </li>
                            </>
                          )}
                          {tier === 'standard' && (
                            <>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Comprehensive architectural blueprints & 3D exterior elevation</span>
                              </li>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Upgraded civil specifications & weather-resistant exterior cladding</span>
                              </li>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Dedicated on-site supervision & structural inspection</span>
                              </li>
                            </>
                          )}
                          {tier === 'premium' && (
                            <>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Cinematic 3D CGI visualisations & bespoke architectural detailing</span>
                              </li>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Bespoke stone louvers, luxury exterior finishes & smart automation conduits</span>
                              </li>
                              <li className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>Turnkey luxury concierge execution & end-to-end site management</span>
                              </li>
                            </>
                          )}
                        </ul>
                      </div>
                    </div>
                  )}

                  {/* Case C: Design Cost (No pricing rates shown; assigned area benchmark & deliverables only) */}
                  {serviceType === 'design-cost' && (
                    <div className="space-y-3">
                      {isDesignConfigured ? (
                        <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#736046] block mb-0.5">
                            Assigned Planning Benchmark:
                          </span>
                          <span className="font-serif text-lg font-bold text-[#1f231d] block">
                            {assignedArea} sq.ft
                          </span>
                          <span className="text-[10px] text-[#42463b] block mt-0.5 font-medium">
                            Pure Architectural Design Consultancy
                          </span>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                          <span>Assigned area benchmark configured by SYLEN DESIGNS studio.</span>
                        </div>
                      )}

                      {/* Deliverables list */}
                      {designPkg?.deliverables && designPkg.deliverables.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#42463b] block">
                            Included Deliverables:
                          </span>
                          <ul className="space-y-1.5 text-[11px] text-[#42463b]">
                            {designPkg.deliverables.map((d, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                                <span>{d}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Selection Mark Footer */}
              <div className="mt-5 pt-3.5 border-t border-[#ebe8df] flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#1f231d]">
                <span>{isSelected ? 'Selected Package' : 'Select Package'}</span>
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-[#1f231d] text-white shadow-xs'
                      : 'border border-[#dcd7cb] bg-white group-hover:border-[#736046]'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Summary Banner for Customization Rooms */}
      {serviceType === 'customization-rooms' && (
        <div className="p-5 bg-white border-2 border-[#1f231d] rounded-xl shadow-xs space-y-4 animate-in fade-in-50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#ebe8df] pb-3">
            <div>
              <span className="eyebrow text-[#6e5c43]">CALIBRATED AREA SUMMARY</span>
              <h4 className="font-serif text-lg font-bold text-[#1f231d] mt-0.5">
                Approximate Built-up Residential Area
              </h4>
            </div>
            <div className="px-3 py-1 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-mono text-xs font-bold text-[#1f231d]">
              {PACKAGE_METADATA[packageTier].name} SPECIFICATIONS
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
              <span className="text-[10px] uppercase font-bold text-[#736046] tracking-wider block">
                Total Rooms
              </span>
              <span className="text-xl font-bold font-mono text-[#1f231d] mt-1 block">
                {totalRoomCount}
              </span>
            </div>

            <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
              <span className="text-[10px] uppercase font-bold text-[#736046] tracking-wider block">
                Net Room Area
              </span>
              <span className="text-xl font-bold font-mono text-[#1f231d] mt-1 block">
                {Math.round(netRoomArea)} <span className="text-xs font-normal">sq.ft</span>
              </span>
            </div>

            <div className="p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
              <span className="text-[10px] uppercase font-bold text-[#736046] tracking-wider block">
                Wall Allowance ({allowancePercent}%)
              </span>
              <span className="text-xl font-bold font-mono text-[#736046] mt-1 block">
                +{allowanceArea} <span className="text-xs font-normal">sq.ft</span>
              </span>
            </div>

            <div className="p-3 bg-[#1f231d] text-white rounded-lg shadow-sm">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#dcd7cb] block">
                Estimated Built-up
              </span>
              <span className="text-xl font-bold font-mono text-white mt-1 block">
                {estimatedBuiltUpArea} <span className="text-xs font-normal">sq.ft</span>
              </span>
            </div>
          </div>

          {/* Breakdown Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#42463b]">
            <span className="px-2.5 py-1 bg-[#f7f5f0] border border-[#dcd7cb] rounded">
              Enclosed: <strong className="text-[#1f231d] font-bold">{Math.round(enclosedArea)} sq.ft</strong>
            </span>
            <span className="px-2.5 py-1 bg-[#f7f5f0] border border-[#dcd7cb] rounded">
              Covered / Semi: <strong className="text-[#1f231d] font-bold">{Math.round(coveredArea)} sq.ft</strong>
            </span>
            <span className="px-2.5 py-1 bg-[#f7f5f0] border border-[#dcd7cb] rounded">
              Open to Sky: <strong className="text-[#1f231d] font-bold">{Math.round(openToSkyArea)} sq.ft</strong> (non-chargeable)
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
