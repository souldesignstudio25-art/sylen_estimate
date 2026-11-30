'use client'

import React from 'react'
import { Check, AlertCircle, FileText, Sparkles, CheckCircle2 } from 'lucide-react'
import type { ExteriorDesignPackageConfig, ExteriorPackageTier } from '@/types/exterior'

interface DesignCostViewProps {
  packageTier: ExteriorPackageTier
  onPackageChange: (tier: ExteriorPackageTier) => void
  packages: ExteriorDesignPackageConfig[]
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  return '₹' + amount.toLocaleString('en-IN')
}

export function DesignCostView({
  packageTier,
  onPackageChange,
  packages,
}: DesignCostViewProps) {
  const currentPkg = packages.find((p) => p.packageTier === packageTier) || {
    packageTier,
    packageName: packageTier === 'basic' ? 'Basic Design' : packageTier === 'standard' ? 'Detailed Design' : 'Premium Design',
    assignedArea: undefined,
    minRate: packageTier === 'basic' ? 50 : packageTier === 'standard' ? 50 : 100,
    maxRate: packageTier === 'basic' ? 50 : packageTier === 'standard' ? 100 : 150,
    deliverables: ['3D Architectural Visualisation', 'Working Drawings'],
    description: 'Architectural design services',
    isActive: true,
    displayOrder: 1,
  }

  const assignedArea = currentPkg.assignedArea
  const hasAssignedArea = Boolean(assignedArea && assignedArea > 0)
  const minFee = hasAssignedArea ? (assignedArea || 0) * currentPkg.minRate : 0
  const maxFee = hasAssignedArea ? (assignedArea || 0) * currentPkg.maxRate : 0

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
          Pure architectural design consultancy. Square footage specifications are configured per package by SYLEN DESIGNS administrators.
        </p>
      </div>

      {/* Package Selection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {packages.map((pkg) => {
          const isSelected = packageTier === pkg.packageTier
          const hasArea = Boolean(pkg.assignedArea && pkg.assignedArea > 0)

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

                <h4 className="text-lg font-medium text-stone-100 mt-1 group-hover:text-white">
                  {pkg.packageName}
                </h4>

                {/* Assigned Area & Rate badge */}
                <div className="mt-3 p-3 bg-stone-950/80 rounded-xl border border-stone-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-400">Assigned Area:</span>
                    <span className="font-semibold text-stone-200">
                      {hasArea ? `${pkg.assignedArea} sq.ft` : 'Admin Setting Pending'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-400">Design Rate:</span>
                    <span className="font-semibold text-amber-400">
                      {pkg.minRate === pkg.maxRate
                        ? `₹${pkg.minRate}/sq.ft`
                        : `₹${pkg.minRate}–₹${pkg.maxRate}/sq.ft`}
                    </span>
                  </div>
                </div>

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
                Pure Design Consultancy • No Construction
              </div>
            </button>
          )
        })}
      </div>

      {/* Live Fee Preview or Config Warning */}
      {hasAssignedArea ? (
        <div className="bg-gradient-to-r from-stone-900 via-stone-900/95 to-stone-950 border border-amber-500/30 rounded-2xl p-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-amber-400">
                Design Fee Quotation ({currentPkg.packageName})
              </span>
              <div className="text-2xl sm:text-3xl font-light text-stone-100 mt-1">
                {minFee === maxFee
                  ? formatPriceINR(minFee)
                  : `${formatPriceINR(minFee)} – ${formatPriceINR(maxFee)}`}
              </div>
              <p className="text-xs text-stone-400 mt-1">
                Calculated for assigned {assignedArea} sq.ft at{' '}
                {currentPkg.minRate === currentPkg.maxRate
                  ? `₹${currentPkg.minRate}/sq.ft`
                  : `₹${currentPkg.minRate}–₹${currentPkg.maxRate}/sq.ft`}
                .
              </p>
            </div>

            <div className="px-4 py-2.5 rounded-xl bg-amber-400/10 border border-amber-400/20 text-xs text-amber-300 self-start sm:self-auto">
              ✓ Full Architectural Blueprint Package
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200">
            <strong className="block font-medium mb-0.5">Assigned Square Footage Pending Configuration</strong>
            The administrator has not yet assigned a square footage benchmark for the {currentPkg.packageName} package. You can configure this in the Admin Panel under Exterior Pricing.
          </div>
        </div>
      )}
    </div>
  )
}
