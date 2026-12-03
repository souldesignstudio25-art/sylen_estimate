'use client'

import React, { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { AdminLayout } from '@/components/admin/admin-layout'
import { RefreshCw, ArrowRight } from 'lucide-react'

function FinishesRedirectInner() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'exterior-services') {
      router.replace('/admin/exterior/service-images')
    } else {
      router.replace('/admin/interior/finishes')
    }
  }, [router, searchParams])

  return (
    <div className="py-20 text-center text-slate-500 space-y-4">
      <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
      <div>
        <p className="text-sm font-bold text-slate-800">
          Finish Galleries have moved to dedicated Interior and Architecture areas.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Redirecting you automatically...
        </p>
      </div>
      <div className="pt-4 flex items-center justify-center gap-3">
        <Link
          href="/admin/interior/finishes"
          className="px-4 py-2 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
        >
          <span>Interior Finish Galleries</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
        <Link
          href="/admin/exterior/service-images"
          className="px-4 py-2 rounded-xl bg-pink-500 text-white font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
        >
          <span>Architecture Service Images</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )
}

export default function AdminFinishesRedirectPage() {
  return (
    <AdminLayout title="Redirecting to Finish Galleries...">
      <Suspense
        fallback={
          <div className="py-20 text-center text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
          </div>
        }
      >
        <FinishesRedirectInner />
      </Suspense>
    </AdminLayout>
  )
}
