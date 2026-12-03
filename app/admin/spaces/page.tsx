'use client'

import React, { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { AdminLayout } from '@/components/admin/admin-layout'
import { RefreshCw, ArrowRight } from 'lucide-react'

function SpacesRedirectInner() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const category = searchParams.get('category')
    if (category === 'exterior') {
      router.replace('/admin/exterior/services')
    } else {
      router.replace('/admin/interior/spaces')
    }
  }, [router, searchParams])

  return (
    <div className="py-20 text-center text-slate-500 space-y-4">
      <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
      <div>
        <p className="text-sm font-bold text-slate-800">
          Admin Space Options has moved to dedicated management areas.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Redirecting you automatically...
        </p>
      </div>
      <div className="pt-4 flex items-center justify-center gap-3">
        <Link
          href="/admin/interior/spaces"
          className="px-4 py-2 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
        >
          <span>Go to Interior Spaces</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
        <Link
          href="/admin/exterior/services"
          className="px-4 py-2 rounded-xl bg-sky-500 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
        >
          <span>Go to Architecture Services</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )
}

export default function AdminSpacesRedirectPage() {
  return (
    <AdminLayout title="Redirecting to Space Management...">
      <Suspense
        fallback={
          <div className="py-20 text-center text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
          </div>
        }
      >
        <SpacesRedirectInner />
      </Suspense>
    </AdminLayout>
  )
}
