'use client'

import React from 'react'
import { Check, CheckCircle2 } from 'lucide-react'
import type { ExteriorDesignPackageConfig, ExteriorPackageTier } from '@/types/exterior'

interface DesignCostViewProps {
  packageTier: ExteriorPackageTier
  onPackageChange: (tier: ExteriorPackageTier) => void
  packages: ExteriorDesignPackageConfig[]
}

export function DesignCostView({
  packageTier,
  onPackageChange,
  packages,
}: DesignCostViewProps) {
  return (
    <div className="space-y-6">
      {/* Information Header */}
      <div className="bg-stone-900/80 border border-stone-800 rounded-2xl p-5">
        <span className="text-xs font-semibold text-amber-500 uppercase tracking-wider block">
          Architectural Design Only
        </span>
        <h3 className="text-base font-medium text-stone-100 mt-1">
          Select Design Package & Scope
        </h3>
        <p className="text-xs text-stone-400 mt-1">
          Pure architectural design consultancy calculated on your customer-entered project square footage.
        </p>
      </div>

      {/* Package Selection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {packages.map((pkg) => {
          const isSelected = packageTier === pkg.packageTier

          return (
            <button
              key={pkg.packageTier}
              type="button"
              onClick={() => onPackageChange(pkg.packageTier)}
              className={`text-left p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between group ${
                isSelected
                  ? 'border-amber-400 bg-gradient-to-b from-stone-900 to-stone-950 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/50'
                  : 'border-stone-800 bg-stone-900/60 hover:bg-stone-900 hover:border-stone-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
                    Tier: {pkg.packageTier}
                  </span>
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                      isSelected
                        ? 'bg-amber-400 border-amber-400 text-stone-950'
                        : 'border-stone-700 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                </div>

                <h4 className="text-lg font-medium text-white mt-1 group-hover:text-white">
                  {pkg.packageName}
                </h4>

                <p className="text-xs text-stone-400 mt-3 leading-relaxed">
                  {pkg.description}
                </p>

                {/* Deliverables List */}
                <div className="mt-4 pt-4 border-t border-stone-800/80 space-y-1.5">
                  <span className="text-[11px] font-semibold text-stone-400 uppercase tracking-wide block mb-1">
                    Deliverables Included:
                  </span>
                  {pkg.deliverables.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-1.5 text-xs text-stone-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-stone-800 text-[11px] text-stone-500">
                Pure Design Consultancy • Calculated on Customer Area
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
