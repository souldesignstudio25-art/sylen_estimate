'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { ImageIcon, ChevronLeft, Building2 } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { ExteriorServiceGallery } from '@/components/admin/exterior-service-gallery'
import { getAdminIdToken } from '@/lib/auth/client'

export default function AdminExteriorServiceImagesPage() {
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(true)

  useEffect(() => {
    async function checkCloudinary() {
      try {
        const token = await getAdminIdToken()
        if (!token) return
        const res = await fetch('/api/admin/finishes', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (data.success) {
          setCloudinaryConfigured(Boolean(data.cloudinaryConfigured))
        }
      } catch (err) {
        console.error(err)
      }
    }
    checkCloudinary()
  }, [])

  return (
    <AdminLayout
      title="Architecture Service Images"
      subtitle="Manage cover photography and visual references for Customization Cost, Construction Cost, and Design Cost via Cloudinary CDN"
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
            <span className="text-[10px] font-bold uppercase tracking-wider text-pink-800 bg-pink-50 px-2 py-0.5 rounded border border-pink-200">
              SERVICE COVERS
            </span>
            <span className="font-mono text-xs text-slate-500 font-semibold">3 Services</span>
          </div>
        </div>

        {/* Dedicated Service Images Gallery */}
        <ExteriorServiceGallery cloudinaryConfigured={cloudinaryConfigured} />
      </div>
    </AdminLayout>
  )
}
