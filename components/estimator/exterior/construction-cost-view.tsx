'use client'

import React from 'react'
import { Check, ShieldCheck, Sparkles, Building2, Layers } from 'lucide-react'
import type { ExteriorConstructionRateConfig, ExteriorPackageTier } from '@/types/exterior'

interface ConstructionCostViewProps {
  totalSquareFootage: number
  onSquareFootageChange: (area: number) => void
  packageTier: ExteriorPackageTier
  onPackageChange: (tier: ExteriorPackageTier) => void
  rates: ExteriorConstructionRateConfig[]
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  return '₹' + amount.toLocaleString('en-IN')
}

export function ConstructionCostView({
  totalSquareFootage,
  onSquareFootageChange,
  packageTier,
  onPackageChange,
  rates,
}: ConstructionCostViewProps) {
  const currentRate = rates.find((r) => r.packageTier === packageTier) || {
    packageTier,
    packageName: packageTier.toUpperCase(),
    minRate: packageTier === 'basic' ? 2100 : packageTier === 'standard' ? 2400 : 3000,
    maxRate: packageTier === 'basic' ? 2200 : packageTier === 'standard' ? 2600 : 3250,
    isActive: true,
  }

  const validArea = Math.max(0, totalSquareFootage || 0)
  const minQuotation = validArea * currentRate.minRate
  const maxQuotation = validArea * currentRate.maxRate

  return (
    <div className="space-y-6">
      {/* Total Area Input Box */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-6 shadow-sm">
        <div className="max-w-xl">
          <span className="text-xs font-semibold text-amber-500 uppercase tracking-wider block">
            Residential Construction Area
          </span>
          <h3 className="text-lg font-medium text-stone-100 mt-1">
            Enter Total Required Square Footage
          </h3>
          <p className="text-xs text-stone-400 mt-1">
            Specify your desired residential built-up area in square feet. Full architectural design is bundled into this package.
          </p>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <input
                type="number"
                min="100"
                max="100000"
                step="50"
                placeholder="e.g. 1500"
                value={totalSquareFootage || ''}
                onChange={(e) => onSquareFootageChange(Number(e.target.value) || 0)}
                className="w-full bg-stone-950 border border-stone-700/80 rounded-xl px-4 py-3.5 text-xl font-light text-white tracking-wide placeholder-stone-600 focus:border-amber-400 focus:ring-1 focus:ring-amber-400 focus:outline-none"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-stone-400 font-medium">
                sq.ft
              </span>
            </div>

            <div className="flex items-center gap-2">
              {[1200, 1500, 2000, 2500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSquareFootageChange(preset)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    totalSquareFootage === preset
                      ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                      : 'bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {preset.toLocaleString()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Package Selection Cards (Basic, Standard, Premium) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-stone-300 uppercase tracking-wider">
            Select Construction Package (Includes Full Design)
          </h4>
          <span className="text-[11px] text-amber-500 font-medium">
            Architectural Design Included
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                tier: 'basic',
                name: 'BASIC',
                eyebrow: 'Everyday Quality',
                description: 'Durable construction with solid all-weather materials, standard fixtures, and complete architectural design.',
                minRate: 2100,
                maxRate: 2200,
                popular: false,
              },
              {
                tier: 'standard',
                name: 'STANDARD',
                eyebrow: 'Refined Construction',
                description: 'Noticeably upgraded civil specifications, architectural exterior cladding, and full comprehensive design.',
                minRate: 2400,
                maxRate: 2600,
                popular: true,
              },
              {
                tier: 'premium',
                name: 'PREMIUM',
                eyebrow: 'Luxury Turnkey',
                description: 'Turnkey luxury architectural execution, bespoke stone louvers, premium fixtures, and cinematic 3D visualisation.',
                minRate: 3000,
                maxRate: 3250,
                popular: false,
              },
            ] as const
          ).map((pkg) => {
            const isSelected = packageTier === pkg.tier
            const rateConfig = rates.find((r) => r.packageTier === pkg.tier)
            const min = rateConfig?.minRate ?? pkg.minRate
            const max = rateConfig?.maxRate ?? pkg.maxRate

            return (
              <button
                key={pkg.tier}
                type="button"
                onClick={() => onPackageChange(pkg.tier)}
                className={`text-left p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between relative group ${
                  isSelected
                    ? 'border-amber-400 bg-gradient-to-b from-stone-900 to-stone-950 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/50'
                    : 'border-stone-800 bg-stone-900/60 hover:bg-stone-900 hover:border-stone-700'
                }`}
              >
                {pkg.popular && (
                  <span className="absolute -top-2.5 right-4 text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400 text-stone-950 shadow">
                    Most Popular
                  </span>
                )}

                <div>
                  <span className="text-[11px] font-medium text-stone-400 uppercase tracking-wide block">
                    {pkg.eyebrow}
                  </span>
                  <div className="flex items-center justify-between mt-1">
                    <h5 className="text-xl font-medium text-stone-100 tracking-tight">
                      {pkg.name}
                    </h5>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                        isSelected
                          ? 'bg-amber-400 border-amber-400 text-stone-950'
                          : 'border-stone-700 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  </div>

                  <div className="mt-3 py-2 px-3 rounded-lg bg-stone-950/80 border border-stone-800/80">
                    <span className="text-xs text-stone-400 block">Quotation Rate Range</span>
                    <span className="text-base font-semibold text-amber-400 block mt-0.5">
                      ₹{min.toLocaleString('en-IN')} – ₹{max.toLocaleString('en-IN')}
                      <span className="text-xs text-stone-400 font-normal"> / sq.ft</span>
                    </span>
                  </div>

                  <p className="text-xs text-stone-400 leading-relaxed mt-3">
                    {pkg.description}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-stone-800/80 text-[11px] text-stone-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-stone-400" />
                  Full architectural design included
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Live Estimated Quotation Preview */}
      {validArea > 0 && (
        <div className="bg-gradient-to-r from-stone-900 via-stone-900/95 to-stone-950 border border-amber-500/30 rounded-2xl p-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-amber-400">
                Indicative Quotation Preview ({packageTier.toUpperCase()})
              </span>
              <div className="text-2xl sm:text-3xl font-light text-stone-100 mt-1">
                {formatPriceINR(minQuotation)} – {formatPriceINR(maxQuotation)}
              </div>
              <p className="text-xs text-stone-400 mt-1">
                Based on {validArea.toLocaleString('en-IN')} sq.ft at ₹{currentRate.minRate.toLocaleString('en-IN')}–₹{currentRate.maxRate.toLocaleString('en-IN')}/sq.ft.
              </p>
            </div>

            <div className="px-4 py-2.5 rounded-xl bg-amber-400/10 border border-amber-400/20 text-xs text-amber-300 self-start sm:self-auto">
              ✓ Turnkey Construction & Design
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
