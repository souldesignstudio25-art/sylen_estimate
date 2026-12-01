'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Users,
  Contact,
  KanbanSquare,
  CalendarClock,
  BarChart3,
  Workflow,
  ShieldCheck,
  History,
  Plug,
  Activity,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Crown,
} from 'lucide-react'
import { logoutSuperAdmin, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { getRoleBadgeTone, hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { SuperAdminPermission } from '@/types/super-admin'

interface SuperAdminLayoutProps {
  children: React.ReactNode
  title: string
  subtitle?: string
  requiredPermission?: SuperAdminPermission
  headerActions?: React.ReactNode
}

interface NavItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  permission: SuperAdminPermission
  group: 'crm' | 'intelligence' | 'governance'
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/super-admin', icon: LayoutDashboard, permission: 'overview:read', group: 'crm' },
  { label: 'Lead CRM', href: '/super-admin/leads', icon: Users, permission: 'leads:read_assigned', group: 'crm' },
  { label: 'Customers', href: '/super-admin/customers', icon: Contact, permission: 'customers:read', group: 'crm' },
  { label: 'Sales Pipeline', href: '/super-admin/pipeline', icon: KanbanSquare, permission: 'pipeline:read', group: 'crm' },
  { label: 'Follow-ups & Tasks', href: '/super-admin/follow-ups', icon: CalendarClock, permission: 'followups:read', group: 'crm' },
  { label: 'Business Analytics', href: '/super-admin/analytics', icon: BarChart3, permission: 'analytics:read', group: 'intelligence' },
  { label: 'Automations (n8n)', href: '/super-admin/automations', icon: Workflow, permission: 'automations:read', group: 'intelligence' },
  { label: 'Team & Permissions', href: '/super-admin/team', icon: ShieldCheck, permission: 'team:read', group: 'governance' },
  { label: 'Audit Logs', href: '/super-admin/audit-logs', icon: History, permission: 'audit_logs:read', group: 'governance' },
  { label: 'Integrations', href: '/super-admin/integrations', icon: Plug, permission: 'integrations:read', group: 'governance' },
  { label: 'System Health', href: '/super-admin/system-health', icon: Activity, permission: 'system_health:read', group: 'governance' },
  { label: 'Settings', href: '/super-admin/settings', icon: Settings, permission: 'settings:read', group: 'governance' },
]

export function SuperAdminLayout({
  children,
  title,
  subtitle,
  requiredPermission = 'overview:read',
  headerActions,
}: SuperAdminLayoutProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { profile, loading } = useSuperAdminAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!loading && !profile) {
      router.replace('/super-admin/login')
    }
  }, [loading, profile, router])

  async function handleLogout() {
    await logoutSuperAdmin()
    toast.info('Signed Out', {
      description: 'Super Admin Business Platform session closed.',
    })
    router.replace('/super-admin/login')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100">
        <div className="flex flex-col items-center gap-3 p-8 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Verifying Super Admin Credentials...
          </span>
        </div>
      </div>
    )
  }

  if (!profile) {
    return null
  }

  const permittedNav = NAV_ITEMS.filter((item) =>
    hasSuperAdminPermission(profile.role, item.permission)
  )

  const hasPageAccess = hasSuperAdminPermission(profile.role, requiredPermission)

  const crmNav = permittedNav.filter((n) => n.group === 'crm')
  const intelNav = permittedNav.filter((n) => n.group === 'intelligence')
  const govNav = permittedNav.filter((n) => n.group === 'governance')

  const renderNavList = (items: NavItem[]) =>
    items.map((item) => {
      const Icon = item.icon
      const isActive =
        item.href === '/super-admin'
          ? pathname === '/super-admin'
          : pathname.startsWith(item.href)
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setMobileOpen(false)}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors no-underline ${
            isActive
              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              : 'text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent'
          }`}
        >
          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
          <span className="truncate">{item.label}</span>
        </Link>
      )
    })

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-800/80">
        <Link href="/super-admin" className="flex items-center gap-3 no-underline group">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 flex items-center justify-center font-bold shadow-md">
            <Crown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wider uppercase text-white truncate">
              SYLEN OWNER SUITE
            </p>
            <p className="text-[11px] text-amber-400/90 font-medium truncate">
              Super Admin Platform
            </p>
          </div>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {crmNav.length > 0 && (
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Revenue & CRM
            </p>
            {renderNavList(crmNav)}
          </div>
        )}

        {intelNav.length > 0 && (
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Intelligence & Flows
            </p>
            {renderNavList(intelNav)}
          </div>
        )}

        {govNav.length > 0 && (
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Governance & Health
            </p>
            {renderNavList(govNav)}
          </div>
        )}
      </nav>

      <div className="p-3 border-t border-slate-800/80 space-y-2">
        <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800">
          <p className="text-xs font-semibold text-white truncate">{profile.fullName}</p>
          <p className="text-[11px] text-slate-400 truncate mb-1.5">{profile.email}</p>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${getRoleBadgeTone(
              profile.role
            )}`}
          >
            {profile.role}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Link
            href="/admin/dashboard"
            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 no-underline"
          >
            <span>Operations</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-900/50 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-100 antialiased">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-950 border-r border-slate-800/80 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-slate-950 border-r border-slate-800 h-full">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-white bg-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col bg-slate-900/40">
        <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur border-b border-slate-800/80 px-4 sm:px-6 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-white truncate">{title}</h1>
                {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
              </div>
            </div>
            {headerActions && <div className="flex items-center gap-2 shrink-0">{headerActions}</div>}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {hasPageAccess ? (
            children
          ) : (
            <div className="rounded-2xl border border-rose-800/60 bg-rose-950/30 p-8 text-center max-w-lg mx-auto mt-12">
              <ShieldCheck className="w-10 h-10 text-rose-400 mx-auto mb-3" />
              <h2 className="text-base font-bold text-white mb-1">Access Restricted</h2>
              <p className="text-xs text-slate-300">
                Your current role ({profile.role}) does not have permission to view this section.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
