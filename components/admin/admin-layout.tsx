'use client'

import React, { useState, useEffect } from 'react'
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
  ChevronDown,
  Home,
  Building2,
  Layers,
  Ruler,
  Hammer,
  PenTool,
  ImageIcon,
  Sliders,
  SlidersHorizontal,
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

  // Collapsible navigation groups
  const isInteriorActive = pathname.startsWith('/admin/interior') || pathname === '/admin/spaces' || pathname === '/admin/finishes' || (pathname === '/admin/pricing' && !pathname.includes('exterior'))
  const isExteriorActive = pathname.startsWith('/admin/exterior')

  const [interiorOpen, setInteriorOpen] = useState(true)
  const [exteriorOpen, setExteriorOpen] = useState(true)

  // Automatically ensure active section is open
  useEffect(() => {
    if (isInteriorActive) setInteriorOpen(true)
    if (isExteriorActive) setExteriorOpen(true)
  }, [isInteriorActive, isExteriorActive])

  // Redirect to login if not authenticated and not loading
  useEffect(() => {
    if (!loading && !adminProfile) {
      router.push('/admin/login')
    }
  }, [loading, adminProfile, router])

  // Core Modules
  const coreNavItems = [
    { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'All Enquiries', href: '/admin/enquiries', icon: Users },
    { label: 'Lead Verification', href: '/admin/lead-verification', icon: ShieldCheck },
  ]

  // Interior Management Items
  const interiorNavItems = [
    { label: 'Interior Dashboard', href: '/admin/interior', icon: Home },
    { label: 'Interior Space Options', href: '/admin/interior/spaces', icon: LayoutGrid },
    { label: 'Interior Pricing', href: '/admin/interior/pricing', icon: Tags },
    { label: 'Interior Finish Galleries', href: '/admin/interior/finishes', icon: Sparkles },
    { label: 'Interior Settings', href: '/admin/interior/settings', icon: Sliders },
  ]

  // Architecture Management Items
  const exteriorNavItems = [
    { label: 'Architecture Dashboard', href: '/admin/exterior', icon: Building2 },
    { label: 'Architecture Services', href: '/admin/exterior/services', icon: Layers },
    { label: 'Customization Cost', href: '/admin/exterior/customization', icon: Ruler },
    { label: 'Construction Cost', href: '/admin/exterior/construction', icon: Hammer },
    { label: 'Design Cost', href: '/admin/exterior/design', icon: PenTool },
    { label: 'Architecture Service Images', href: '/admin/exterior/service-images', icon: ImageIcon },
    { label: 'Architecture Settings', href: '/admin/exterior/settings', icon: SlidersHorizontal },
  ]

  // System & Security Items
  const systemNavItems = [
    ...(adminProfile?.role === 'Super Admin'
      ? [
          { label: 'Admin Users', href: '/admin/users', icon: ShieldCheck },
          { label: 'Audit Logs', href: '/admin/audit-logs', icon: History },
        ]
      : []),
    { label: 'Appearance & Typography', href: '/admin/appearance', icon: Type },
    { label: 'Application Settings', href: '/admin/settings', icon: Settings },
  ]

  async function handleLogout() {
    await logoutAdmin()
    toast.info('Signed Out', {
      description: 'You have exited the studio management session.',
    })
    router.push('/admin/login')
  }

  // Breadcrumb section detection
  let sectionBadge = null
  let sectionLabel = null
  if (isInteriorActive) {
    sectionBadge = (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
        <Home className="w-2.5 h-2.5" /> INTERIOR
      </span>
    )
    sectionLabel = 'Interior Management'
  } else if (isExteriorActive) {
    sectionBadge = (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/10 text-sky-600 border border-sky-500/20">
        <Building2 className="w-2.5 h-2.5" /> ARCHITECTURE
      </span>
    )
    sectionLabel = 'Architecture Management'
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-900 font-sans">
        <div className="flex flex-col items-center gap-3 p-8 bg-white rounded-xl shadow-xs border border-slate-200">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-500">
            Authenticating SYLEN ENQUIRIES...
          </span>
        </div>
      </div>
    )
  }

  if (!adminProfile) {
    return null
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 font-sans antialiased">
      {/* Sidebar for Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-950 text-slate-200 border-r border-slate-800/80 select-none">
        {/* Brand Lockup */}
        <div className="p-4 border-b border-slate-800/80">
          <Link href="/admin/dashboard" className="flex items-center gap-3 no-underline group">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-sm group-hover:bg-indigo-500 transition">
              S
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-white font-sans">SYLEN</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  ENQUIRIES
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium">SaaS Operations Suite</p>
            </div>
          </Link>
          <div className="mt-3 pt-2.5 border-t border-slate-800/60 flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium truncate max-w-[130px]">{adminProfile.fullName}</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {adminProfile.role}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto" aria-label="Admin Navigation">
          {/* 1. Core Modules */}
          <div>
            <div className="px-3 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">
              Core Modules
            </div>
            <div className="space-y-0.5">
              {coreNavItems.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/admin/dashboard' && pathname.startsWith(item.href))
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-slate-800 text-white font-semibold shadow-xs border-l-2 border-indigo-500'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>

          {/* 2. INTERIOR MANAGEMENT GROUP */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setInteriorOpen(!interiorOpen)}
              className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase text-slate-300 hover:text-white group rounded-md transition"
            >
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="text-amber-200">Interior Management</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  interiorOpen ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>
            {interiorOpen && (
              <div className="space-y-0.5 mt-1 border-l border-amber-500/20 ml-3 pl-1.5">
                {interiorNavItems.map((item) => {
                  const isActive = pathname === item.href || (item.href !== '/admin/interior' && pathname.startsWith(item.href))
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-amber-950/40 text-amber-100 font-semibold border-l-2 border-amber-400 shadow-xs'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* 3. EXTERIOR MANAGEMENT GROUP */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setExteriorOpen(!exteriorOpen)}
              className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase text-slate-300 hover:text-white group rounded-md transition"
            >
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                <span className="text-sky-200">Architecture Management</span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  exteriorOpen ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </button>
            {exteriorOpen && (
              <div className="space-y-0.5 mt-1 border-l border-sky-500/20 ml-3 pl-1.5">
                {exteriorNavItems.map((item) => {
                  const isActive = pathname === item.href || (item.href !== '/admin/exterior' && pathname.startsWith(item.href))
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-sky-950/40 text-sky-100 font-semibold border-l-2 border-sky-400 shadow-xs'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* 4. System & Security */}
          <div className="pt-1">
            <div className="px-3 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">
              System &amp; Security
            </div>
            <div className="space-y-0.5">
              {systemNavItems.map((item) => {
                const isActive = pathname === item.href
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-slate-800 text-white font-semibold shadow-xs border-l-2 border-indigo-500'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </nav>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-slate-800/80 space-y-2">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-900 transition font-medium border border-slate-800/60"
          >
            <span>Public Estimator</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs rounded-lg text-rose-300 hover:text-rose-200 hover:bg-rose-950/40 border border-rose-900/40 transition font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Modern Top Navbar */}
        <header className="h-16 px-6 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition"
              aria-label="Open mobile menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div>
              <div className="flex items-center gap-2 text-[11px] text-slate-400 font-medium">
                <Link href="/admin/dashboard" className="hover:text-slate-700 transition">SYLEN ENQUIRIES</Link>
                {sectionLabel && (
                  <>
                    <span>/</span>
                    <span className="text-slate-500 font-semibold">{sectionLabel}</span>
                  </>
                )}
                <span>/</span>
                <span className="text-slate-700 font-bold">{title}</span>
                {sectionBadge}
              </div>
              <div className="flex items-center gap-2.5 mt-0.5">
                <h1 className="text-base font-bold text-slate-900 tracking-tight font-sans">{title}</h1>
                {subtitle && (
                  <span className="hidden sm:inline-block text-xs text-slate-500 font-normal border-l border-slate-200 pl-2.5">
                    {subtitle}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <span className="block text-xs font-semibold text-slate-900">{adminProfile.fullName}</span>
              <span className="block text-[11px] text-slate-400 font-normal">{adminProfile.email}</span>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-bold shadow-xs">
              {adminProfile.fullName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 bg-slate-950 text-white flex flex-col z-10 shadow-2xl">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                    S
                  </div>
                  <span className="font-bold text-sm tracking-tight text-white font-sans">SYLEN ENQUIRIES</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex-1 p-3 space-y-3 overflow-y-auto">
                <div>
                  <div className="px-3 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">Core Modules</div>
                  {coreNavItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900"
                    >
                      <item.icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>

                <div>
                  <div className="px-3 pb-1 text-[10px] font-bold tracking-wider uppercase text-amber-300">Interior Management</div>
                  {interiorNavItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900"
                    >
                      <item.icon className="w-4 h-4 text-amber-400" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>

                <div>
                  <div className="px-3 pb-1 text-[10px] font-bold tracking-wider uppercase text-sky-300">Architecture Management</div>
                  {exteriorNavItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900"
                    >
                      <item.icon className="w-4 h-4 text-sky-400" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>

                <div>
                  <div className="px-3 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">System &amp; Security</div>
                  {systemNavItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-900"
                    >
                      <item.icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              </nav>

              <div className="p-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs rounded-lg text-rose-300 bg-rose-950/30 border border-rose-900/40"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content Area */}
        <main className="flex-1 p-5 sm:p-6 lg:p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
