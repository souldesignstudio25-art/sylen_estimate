'use client'

import React from 'react'
import Link from 'next/link'
import { Hammer, ChevronLeft, Building2 } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { ExteriorPricingManager } from '@/components/admin/exterior-pricing-manager'

export default function AdminExteriorConstructionPage() {
  return (
    <AdminLayout
      title="Construction Cost Configuration"
      subtitle="Manage turnkey residential construction rates (Basic ₹2,100–₹2,200, Standard ₹2,400–₹2,600, Premium ₹3,000–₹3,250), deliverables and descriptions"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Back Link & Header Meta */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/exterior"
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Architecture Dashboard</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              SERVICE 02 · FULL DESIGN INCLUDED
            </span>
            <span className="font-mono text-xs text-slate-500 font-semibold">construction-cost</span>
          </div>
        </div>

        {/* Dedicated Construction Cost Manager */}
        <ExteriorPricingManager
          lockedServiceTab="construction"
          hideTabs={true}
        />
      </div>
    </AdminLayout>
  )
}
