'use client'

import React, { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { ExteriorPricingManager } from '@/components/admin/exterior-pricing-manager'

function CustomizationContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab') as 'rooms' | 'pricing' | 'settings' | null

  return (
    <ExteriorPricingManager
      lockedServiceTab="customization"
      initialCustomizationSubTab={tabParam || 'rooms'}
    />
  )
}

export default function AdminExteriorCustomizationPage() {
  return (
    <AdminLayout
      title="Customization Cost Configuration"
      subtitle="Manage residential room specifications, per-square-foot customization rates, and spatial allowance rules"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Back Link */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/exterior"
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Architecture Dashboard</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
              SERVICE 01
            </span>
            <span className="font-mono text-xs text-slate-500 font-semibold">customization-rooms</span>
          </div>
        </div>

        {/* Dedicated Customization Cost Manager */}
        <Suspense fallback={<div className="py-12 text-center text-slate-400">Loading Customization Configuration...</div>}>
          <CustomizationContent />
        </Suspense>
      </div>
    </AdminLayout>
  )
}
