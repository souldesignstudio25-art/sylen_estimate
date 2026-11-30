'use client'

import React from 'react'
import Link from 'next/link'
import { PenTool, ChevronLeft, Building2 } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { ExteriorPricingManager } from '@/components/admin/exterior-pricing-manager'

export default function AdminExteriorDesignPage() {
  return (
    <AdminLayout
      title="Design Cost Configuration"
      subtitle="Manage pure architectural consultancy packages (Basic ₹50/sq.ft, Standard ₹50–₹100/sq.ft, Premium ₹100–₹150/sq.ft), assigned benchmark areas, and deliverables"
    >
      <div className="space-y-6 max-w-7xl">
        {/* Back Link & Header Meta */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/exterior"
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Exterior Dashboard</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
              SERVICE 03 · PURE CONSULTANCY
            </span>
            <span className="font-mono text-xs text-slate-500 font-semibold">design-cost</span>
          </div>
        </div>

        {/* Dedicated Design Cost Manager */}
        <ExteriorPricingManager
          lockedServiceTab="design"
          hideTabs={true}
        />
      </div>
    </AdminLayout>
  )
}
