'use client'

import React from 'react'
import Link from 'next/link'
import { Ruler, ChevronLeft } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { ExteriorPricingManager } from '@/components/admin/exterior-pricing-manager'

export default function AdminCustomizationPricingPage() {
  return (
    <AdminLayout
      title="Customization Pricing Rates"
      subtitle="Configure per-square-foot baseline customization rate brackets for Basic, Standard, and Premium tiers"
    >
      <div className="space-y-6 max-w-7xl">
        <div className="flex items-center justify-between">
          <Link
            href="/admin/exterior/customization"
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Customization Overview</span>
          </Link>
        </div>
        <ExteriorPricingManager
          lockedServiceTab="customization"
          initialCustomizationSubTab="pricing"
          hideTabs={true}
        />
      </div>
    </AdminLayout>
  )
}
