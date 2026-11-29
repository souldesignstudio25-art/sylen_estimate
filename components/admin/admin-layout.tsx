'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Users,
  Tags,
  Sparkles,
  LayoutGrid,
  Type,
  ShieldCheck,
  Settings,
  History,
  LogOut,
  Menu,
  X,
  ExternalLink,
  ChevronRight,
} from 'lucide-react'
import { useAdminAuth, logoutAdmin } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'

interface AdminLayoutProps {
  children: React.ReactNode
  title: string
  subtitle?: string
}

export function AdminLayout({ children, title, subtitle }: AdminLayoutProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { adminProfile, loading } = useAdminAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Redirect to login if not authenticated and not loading
  React.useEffect(() => {
    if (!loading && !adminProfile) {
      router.push('/admin/login')
    }
  }, [loading, adminProfile, router])

  const navItems = [
    { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'All Enquiries', href: '/admin/enquiries', icon: Users },
    { label: 'Pricing Management', href: '/admin/pricing', icon: Tags },
    { label: 'Space Options', href: '/admin/spaces', icon: LayoutGrid },
    { label: 'Finish Galleries', href: '/admin/finishes', icon: Sparkles },
    { label: 'Appearance & Typography', href: '/admin/appearance', icon: Type },
    ...(adminProfile?.role === 'Super Admin'
      ? [
          { label: 'Admin Users', href: '/admin/users', icon: ShieldCheck },
          { label: 'Audit Logs', href: '/admin/audit-logs', icon: History },
        ]
      : []),
    { label: 'Application Settings', href: '/admin/settings', icon: Settings },
  ]

  async function handleLogout() {
    await logoutAdmin()
    toast.info('Signed Out', {
      description: 'You have exited the studio management session.',
    })
    router.push('/admin/login')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f5f0] text-[#1f231d]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-3 border-[#1f231d] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs uppercase tracking-widest font-bold">Authenticating SYLEN Admin...</span>
        </div>
      </div>
    )
  }

  if (!adminProfile) {
    return null
  }

  return (
    <div className="min-h-screen flex bg-[#f7f5f0] text-[#1f231d]">
      {/* Sidebar for Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#1f231d] text-[#ffffff] border-r border-[#343a30]">
        {/* Brand Lockup */}
        <div className="p-6 border-b border-[#343a30]/80">
          <Link href="/admin/dashboard" className="block text-white no-underline tracking-widest font-serif text-lg font-bold">
            SYLEN<span className="block text-[10px] tracking-[0.34em] font-sans text-[#dedad0] font-normal">MANAGEMENT</span>
          </Link>
          <div className="mt-3 flex items-center justify-between text-xs text-[#dedad0] font-bold">
            <span>{adminProfile.role}</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
        </div>

        {/* Navigation Links (WCAG AA High-Contrast on Dark Charcoal) */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto" aria-label="Admin Navigation">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/admin/dashboard' && pathname.startsWith(item.href))
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-md text-xs transition ${
                  isActive
                    ? 'bg-[#343a30] text-white font-bold shadow-sm'
                    : 'text-[#dedad0] hover:text-white hover:bg-[#2d3129] font-medium'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#dedad0]'}`} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-[#343a30]/80 space-y-2">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between px-3 py-2 rounded text-xs text-[#dedad0] hover:text-white hover:bg-[#2d3129] transition font-semibold"
          >
            <span className="text-xs">View Public Estimator</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#dedad0]" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="btn-admin-danger w-full flex items-center justify-center gap-2.5 px-3 py-2 text-xs rounded transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-16 px-6 bg-white border-b border-[#dcd7cb] flex items-center justify-between sticky top-0 z-20 shadow-xs">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="btn-admin-secondary lg:hidden p-2 rounded"
              aria-label="Open mobile menu"
            >
              <Menu className="w-5 h-5 text-[#1f231d]" />
            </button>
            <div>
              <h1 className="text-sm font-bold tracking-wider uppercase text-[#1f231d]">{title}</h1>
              {subtitle && <p className="text-xs text-[#42463b] font-medium">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <span className="block text-xs font-bold text-[#1f231d]">{adminProfile.fullName}</span>
              <span className="block text-xs text-[#42463b] font-medium">{adminProfile.email}</span>
            </div>
            <div className="w-9 h-9 rounded-full bg-[#1f231d] text-white flex items-center justify-center font-serif text-sm font-bold shadow-sm">
              {adminProfile.fullName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 bg-[#1f231d] text-white flex flex-col z-10">
              <div className="p-4 border-b border-[#343a30] flex items-center justify-between">
                <span className="font-serif text-base tracking-widest font-bold">SYLEN DESIGNS</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-white hover:bg-[#343a30] rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex-1 p-4 space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon
                  const isActive = pathname === item.href
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded text-xs transition ${
                        isActive ? 'bg-[#343a30] text-white font-bold' : 'text-[#dedad0] font-medium hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-white" />
                        <span>{item.label}</span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#dedad0]" />
                    </Link>
                  )
                })}
              </nav>

              <div className="p-4 border-t border-[#343a30]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-admin-danger w-full flex items-center justify-center gap-2 px-3 py-2 text-xs rounded"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content Area */}
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
