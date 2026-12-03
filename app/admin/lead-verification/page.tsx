'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Search,
  Phone,
  Mail,
  MessageCircle,
  Copy,
  CheckCircle2,
  XCircle,
  Clock,
  Crown,
  ShieldCheck,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RotateCcw,
  FileText,
  Users,
  X,
  AlertTriangle,
  Trash2,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken, useAdminAuth } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { EstimateRecord } from '@/types'
import type { CustomerRecord } from '@/types/super-admin'

interface VerificationSummary {
  totalUniqueLeads: number
  pendingVerification: number
  verifiedLeads: number
  rejectedLeads: number
  approvedForSuperAdmin: number
  totalEnquiries: number
  deletedCount?: number
}

interface PaginationMeta {
  page: number
  limit: number
  totalCount: number
  totalPages: number
}

interface DossierAuditItem {
  id: string
  action: string
  adminEmail: string
  timestamp: string
  updatedData?: Record<string, unknown> | null
}

interface CustomerSyncSummary {
  displayStatus:
    | 'not_approved'
    | 'pending'
    | 'synchronizing'
    | 'synchronized'
    | 'retry_scheduled'
    | 'failed'
  displayLabel: string
  rawStatus: string
  syncEventId: string | null
  attempts: number
  maxAttempts: number
  lastSyncTime: string | null
  synchronizedAt: string | null
  lastAttemptAt: string | null
  nextRetryAt: string | null
  lastErrorSummary: string | null
  externalReference: {
    customerId: string
    superAdminCustomerId: string
    estimateIds: string[]
  }
}

interface SyncHistoryItem {
  syncEventId: string
  eventType: string
  status: string
  attempts: number
  maxAttempts: number
  lastHttpStatus: number | null
  lastError: string | null
  lastAttemptAt: string | null
  synchronizedAt: string | null
  nextRetryAt: string | null
  createdAt: string
}

type CustomerGroupWithSync = CustomerRecord & {
  syncSummary?: CustomerSyncSummary
}

interface LeadDossier {
  customer: CustomerRecord
  enquiries: EstimateRecord[]
  auditHistory: DossierAuditItem[]
  syncSummary?: CustomerSyncSummary
  syncHistory?: SyncHistoryItem[]
}

function formatINR(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`
}

function getVerificationBadge(status?: string) {
  switch (status) {
    case 'verified':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Verified
        </span>
      )
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3 h-3" /> Rejected
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          <Clock className="w-3 h-3" /> Pending Verification
        </span>
      )
  }
}

function getApprovalBadge(
  status?: string,
  syncSummary?: CustomerSyncSummary,
  isSynchronizing = false
) {
  if (isSynchronizing || syncSummary?.displayStatus === 'synchronizing') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
        <RefreshCw className="w-3 h-3 animate-spin" /> Synchronizing
      </span>
    )
  }
  if (status !== 'approved') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
        Not Approved
      </span>
    )
  }
  switch (syncSummary?.displayStatus) {
    case 'synchronized':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Successfully Added to Super Admin
        </span>
      )
    case 'retry_scheduled':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3 h-3" /> Retry Scheduled
        </span>
      )
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <AlertTriangle className="w-3 h-3" /> Synchronization Failed
        </span>
      )
    case 'pending':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
          <Clock className="w-3 h-3" /> Approved — Synchronization Pending
        </span>
      )
  }
}

export default function AdminLeadVerificationPage() {
  const { adminProfile } = useAdminAuth()
  const [summary, setSummary] = useState<VerificationSummary | null>(null)
  const [groups, setGroups] = useState<CustomerGroupWithSync[]>([])
  const [syncConfigStatus, setSyncConfigStatus] = useState<{
    configured: boolean
    targetHostMasked: string | null
    reason: string | null
  } | null>(null)
  const [synchronizingCustomerId, setSynchronizingCustomerId] = useState<string | null>(null)
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    totalCount: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)

  // View & Filters
  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active')
  const [counts, setCounts] = useState<{ activeCount: number; deletedCount: number }>({
    activeCount: 0,
    deletedCount: 0,
  })
  const [search, setSearch] = useState('')
  const [verificationFilter, setVerificationFilter] = useState('')
  const [approvalFilter, setApprovalFilter] = useState('')
  const [sort, setSort] = useState('latest')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  // Selected Dossier
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null)
  const [dossier, setDossier] = useState<LeadDossier | null>(null)
  const [dossierLoading, setDossierLoading] = useState(false)
  const [expandedEnquiryId, setExpandedEnquiryId] = useState<string | null>(null)

  // Contact & Action State
  const [notesInput, setNotesInput] = useState('')
  const [contactChannel, setContactChannel] = useState<'Phone' | 'WhatsApp' | 'Email'>('Phone')
  const [contactNote, setContactNote] = useState('')
  const [busyAction, setBusyAction] = useState(false)

  // Modals
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false)
  const [verifyNotesInput, setVerifyNotesInput] = useState('')
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [rejectReasonInput, setRejectReasonInput] = useState('')
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [deleteDialogState, setDeleteDialogState] = useState<
    | { mode: 'single'; group: CustomerRecord }
    | { mode: 'bulk_selected'; targets: CustomerRecord[] }
    | { mode: 'bulk_filtered'; expectedCount: number }
    | null
  >(null)
  const [deleteReasonInput, setDeleteReasonInput] = useState('')
  const [deleteConfirmedCheck, setDeleteConfirmedCheck] = useState(false)
  const [deleteFilteredText, setDeleteFilteredText] = useState('')

  const loadGroups = useCallback(async () => {
    setLoading(true)
    try {
      const token = await getAdminIdToken()
      const qs = new URLSearchParams({
        view: viewMode,
        page: String(page),
        limit: '15',
        sort,
      })
      if (search.trim()) qs.set('search', search.trim())
      if (verificationFilter) qs.set('verificationStatus', verificationFilter)
      if (approvalFilter) qs.set('approvalStatus', approvalFilter)

      const res = await fetch(`/api/admin/lead-verification?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setSummary(json.data.summary)
        setGroups(json.data.groups || [])
        if (json.data.syncConfig) {
          setSyncConfigStatus(json.data.syncConfig)
        }
        if (json.data.counts) {
          setCounts(json.data.counts)
        }
        setPagination(json.data.pagination)
        setSelectedIds([])
      } else {
        toast.error('Load Failed', { description: json.error || 'Could not load lead groups.' })
      }
    } catch {
      toast.error('Network Error', { description: 'Unable to fetch Lead Verification records.' })
    } finally {
      setLoading(false)
    }
  }, [viewMode, page, sort, search, verificationFilter, approvalFilter])

  useEffect(() => {
    loadGroups()
  }, [loadGroups])

  const openDossier = useCallback(async (customerId: string) => {
    setActiveCustomerId(customerId)
    setDossierLoading(true)
    setExpandedEnquiryId(null)
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/lead-verification/${customerId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setDossier(json.data)
        setNotesInput(json.data.customer.verificationNotes || '')
        if (json.data.enquiries?.[0]) {
          setExpandedEnquiryId(json.data.enquiries[0].estimateId)
        }
      } else {
        toast.error('Dossier Error', { description: json.error || 'Failed to open lead details.' })
      }
    } finally {
      setDossierLoading(false)
    }
  }, [])

  async function runVerificationAction(payload: Record<string, unknown>, successMsg: string) {
    if (!activeCustomerId) return
    setBusyAction(true)
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/lead-verification/${activeCustomerId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error('Action Failed', { description: json.error || 'Could not update lead.' })
        return false
      }
      toast.success(successMsg)
      await Promise.all([loadGroups(), openDossier(activeCustomerId)])
      return true
    } finally {
      setBusyAction(false)
    }
  }

  async function handleConfirmApproval() {
    if (!activeCustomerId) return
    setBusyAction(true)
    setSynchronizingCustomerId(activeCustomerId)
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/lead-verification/${activeCustomerId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error('Approval Failed', {
          description: json.error || 'Unable to approve customer group.',
        })
        return
      }
      setApproveDialogOpen(false)
      const syncSummary: CustomerSyncSummary | undefined = json.syncSummary
      if (json.syncedToSuperAdmin || syncSummary?.displayStatus === 'synchronized') {
        toast.success('Successfully Added to Super Admin', {
          description: `${json.linkedEstimatesCount || 0} enquiry(ies) synchronized to Super Admin CRM.`,
        })
      } else if (syncSummary?.displayStatus === 'retry_scheduled') {
        toast.warning('Approved Locally — Retry Scheduled', {
          description:
            syncSummary.lastErrorSummary ||
            'Super Admin backend was temporarily unreachable. Retry has been scheduled.',
        })
      } else if (syncSummary?.displayStatus === 'failed') {
        toast.error('Approved Locally — Synchronization Failed', {
          description:
            syncSummary.lastErrorSummary ||
            'Could not synchronize with Super Admin backend. Use Retry Sync once resolved.',
        })
      } else {
        toast.info('Approved — Synchronization Pending', {
          description: 'Approval saved locally; synchronization to Super Admin is pending.',
        })
      }
      await Promise.all([loadGroups(), openDossier(activeCustomerId)])
    } finally {
      setSynchronizingCustomerId(null)
      setBusyAction(false)
    }
  }

  async function handleRetryCustomerSync(customerId: string) {
    setBusyAction(true)
    setSynchronizingCustomerId(customerId)
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/super-admin-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ customerId }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error('Retry Failed', {
          description: json.error || 'Could not dispatch Super Admin synchronization.',
        })
        return
      }
      const syncSummary: CustomerSyncSummary | undefined = json.data?.syncSummary
      if (json.syncedToSuperAdmin || syncSummary?.displayStatus === 'synchronized') {
        toast.success('Successfully Added to Super Admin', {
          description: 'Customer and all linked enquiries are now synchronized.',
        })
      } else if (syncSummary?.displayStatus === 'retry_scheduled') {
        toast.warning('Retry Scheduled', {
          description: syncSummary.lastErrorSummary || 'Remote sync failed; retry scheduled.',
        })
      } else {
        toast.error('Synchronization Failed', {
          description: syncSummary?.lastErrorSummary || 'Synchronization did not complete.',
        })
      }
      await Promise.all([loadGroups(), openDossier(customerId)])
    } finally {
      setSynchronizingCustomerId(null)
      setBusyAction(false)
    }
  }

  async function handleBackfillSync() {
    setBusyAction(true)
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/lead-verification', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (res.ok && json.success) {
        toast.success('Historical Sync Complete', {
          description: `Processed ${json.data.processedEstimates} unlinked estimate(s), created ${json.data.createdGroups} pending group(s).`,
        })
        loadGroups()
      } else {
        toast.error(json.error || 'Sync failed.')
      }
    } finally {
      setBusyAction(false)
    }
  }

  async function handleRetrySuperAdminSync() {
    setBusyAction(true)
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/super-admin-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ retryAllPending: true }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        const retriedCount = json.data?.retriedCount || 0
        const synchronizedCount = json.data?.synchronizedCount || 0
        const failedCount = json.data?.failedCount || 0
        if (retriedCount === 0) {
          toast.info('Super Admin Outbox', {
            description: 'No pending or failed synchronization events to retry.',
          })
        } else if (failedCount === 0) {
          toast.success('Successfully Added to Super Admin', {
            description: `Synchronized ${synchronizedCount} queued event(s).`,
          })
        } else {
          toast.warning('Super Admin Sync Completed With Errors', {
            description: `${synchronizedCount} succeeded, ${failedCount} failed or retry scheduled.`,
          })
        }
        await loadGroups()
        if (activeCustomerId) {
          await openDossier(activeCustomerId)
        }
      } else {
        toast.error(json.error || 'Sync retry failed.')
      }
    } finally {
      setBusyAction(false)
    }
  }

  function copyValue(label: string, val?: string) {
    if (!val) return
    navigator.clipboard?.writeText(val)
    toast.success(`${label} copied`)
  }

  const isSeniorAdmin =
    adminProfile?.role === 'Super Admin' || adminProfile?.role === 'Admin'

  const allOnPageSelected =
    groups.length > 0 && groups.every((g) => selectedIds.includes(g.customerId))

  const selectedGroups = useMemo(
    () => groups.filter((g) => selectedIds.includes(g.customerId)),
    [groups, selectedIds]
  )

  const selectedEnquiryTotal = useMemo(
    () => selectedGroups.reduce((sum, g) => sum + (g.totalEnquiries || 0), 0),
    [selectedGroups]
  )

  const hasActiveFilter = Boolean(search.trim() || verificationFilter || approvalFilter)

  function openDeleteConfirm(
    state:
      | { mode: 'single'; group: CustomerRecord }
      | { mode: 'bulk_selected'; targets: CustomerRecord[] }
      | { mode: 'bulk_filtered'; expectedCount: number }
  ) {
    setDeleteReasonInput('')
    setDeleteConfirmedCheck(false)
    setDeleteFilteredText('')
    setDeleteDialogState(state)
  }

  async function handleConfirmDelete() {
    if (!deleteDialogState || busyAction) return
    setBusyAction(true)
    try {
      const token = await getAdminIdToken()
      let res: Response
      if (deleteDialogState.mode === 'single') {
        res = await fetch(`/api/admin/lead-verification/${deleteDialogState.group.customerId}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'soft_delete',
            reason: deleteReasonInput.trim() || undefined,
          }),
        })
      } else if (deleteDialogState.mode === 'bulk_selected') {
        res = await fetch('/api/admin/lead-verification/bulk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'soft_delete',
            mode: 'selected',
            customerIds: deleteDialogState.targets.map((g) => g.customerId),
            reason: deleteReasonInput.trim() || undefined,
          }),
        })
      } else {
        res = await fetch('/api/admin/lead-verification/bulk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'soft_delete_filtered',
            search: search.trim() || undefined,
            verificationStatus: verificationFilter || undefined,
            approvalStatus: approvalFilter || undefined,
            expectedCount: deleteDialogState.expectedCount,
            reason: deleteReasonInput.trim() || undefined,
          }),
        })
      }

      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error('Delete Failed', { description: json.error || 'Could not delete group(s).' })
        return
      }

      const countDeleted =
        deleteDialogState.mode === 'single' ? 1 : json.data?.succeededCount ?? 0
      toast.success('Verification Group(s) Deleted', {
        description: `${countDeleted} group(s) moved to Recently Deleted. Original estimates & Super Admin history remain preserved.`,
      })

      if (
        activeCustomerId &&
        (deleteDialogState.mode === 'single'
          ? deleteDialogState.group.customerId === activeCustomerId
          : deleteDialogState.mode === 'bulk_selected'
            ? deleteDialogState.targets.some((t) => t.customerId === activeCustomerId)
            : true)
      ) {
        setActiveCustomerId(null)
        setDossier(null)
      }

      setDeleteDialogState(null)
      setSelectedIds([])
      await loadGroups()
    } finally {
      setBusyAction(false)
    }
  }

  async function handleRestoreGroups(customerIds: string[]) {
    if (customerIds.length === 0 || busyAction) return
    setBusyAction(true)
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/lead-verification/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'restore', customerIds }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error('Restore Failed', { description: json.error || 'Unable to restore group(s).' })
        return
      }
      toast.success('Verification Group(s) Restored', {
        description: `${json.data?.succeededCount || 0} group(s) restored to active Lead Verification.`,
      })
      if (activeCustomerId && customerIds.includes(activeCustomerId)) {
        await openDossier(activeCustomerId)
      }
      setSelectedIds([])
      await loadGroups()
    } finally {
      setBusyAction(false)
    }
  }

  return (
    <AdminLayout
      title="Lead Verification"
      subtitle="Verify enquiries by normalized mobile number before approving customer groups into Super Admin CRM"
    >
      <div className="space-y-6">
        {/* Top Action Strip & Summary Cards */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Core Gateway Rule: One normalized mobile number equals one customer verification group.
          </div>
          <div className="flex items-center gap-2">
            {isSeniorAdmin && (
              <>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleBackfillSync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  <Users className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Sync Historical Enquiries</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleRetrySuperAdminSync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-600" />
                  <span>Dispatch CRM Sync</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={loadGroups}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Super Admin Integration Configuration Alert (when misconfigured/unconfigured) */}
        {isSeniorAdmin && syncConfigStatus && !syncConfigStatus.configured && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Super Admin Backend Synchronization Is Not Active
                </p>
                <p className="text-amber-800 mt-0.5">
                  {syncConfigStatus.reason ||
                    'Configure SUPER_ADMIN_API_BASE_URL (HTTPS in production) and SUPER_ADMIN_SYNC_SECRET.'}{' '}
                  Local verification and approval continue working safely; approved leads remain queued in the outbox until resolved.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 6 Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-[11px] font-medium text-slate-500">Total Unique Leads</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {summary?.totalUniqueLeads ?? '—'}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-amber-200 p-4">
            <p className="text-[11px] font-medium text-amber-700">Pending Verification</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {summary?.pendingVerification ?? '—'}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-emerald-200 p-4">
            <p className="text-[11px] font-medium text-emerald-700">Verified Leads</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {summary?.verifiedLeads ?? '—'}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-rose-200 p-4">
            <p className="text-[11px] font-medium text-rose-700">Rejected Leads</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">
              {summary?.rejectedLeads ?? '—'}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-indigo-200 p-4">
            <p className="text-[11px] font-medium text-indigo-700">Approved for Super Admin</p>
            <p className="text-2xl font-bold text-indigo-600 mt-1">
              {summary?.approvedForSuperAdmin ?? '—'}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-[11px] font-medium text-slate-500">Total Enquiries</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {summary?.totalEnquiries ?? '—'}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search customer name or mobile number..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>

          <select
            value={verificationFilter}
            onChange={(e) => {
              setVerificationFilter(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="">All Verification Statuses</option>
            <option value="pending">Pending Verification</option>
            <option value="verified">Verified Only</option>
            <option value="rejected">Rejected Only</option>
          </select>

          <select
            value={approvalFilter}
            onChange={(e) => {
              setApprovalFilter(e.target.value)
              setPage(1)
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="">All Approval Statuses</option>
            <option value="not_approved">Not Approved Yet</option>
            <option value="approved">Approved for Super Admin</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="latest">Sort: Latest Enquiry</option>
            <option value="oldest">Sort: Oldest Enquiry</option>
            <option value="enquiries">Sort: Most Enquiries</option>
          </select>
        </div>

        {/* Active vs Recently Deleted View Tabs + Bulk Safeguard Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setViewMode('active')
                setPage(1)
                setSelectedIds([])
              }}
              className={`px-3.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                viewMode === 'active'
                  ? 'bg-indigo-600 text-white font-semibold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Active Lead Groups ({counts.activeCount || summary?.totalUniqueLeads || 0})
            </button>
            {isSeniorAdmin && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('deleted')
                  setPage(1)
                  setSelectedIds([])
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  viewMode === 'deleted'
                    ? 'bg-rose-600 text-white font-semibold'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Recently Deleted ({counts.deletedCount ?? summary?.deletedCount ?? 0})</span>
              </button>
            )}
          </div>

          {isSeniorAdmin &&
            viewMode === 'active' &&
            hasActiveFilter &&
            pagination.totalCount > 0 && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  openDeleteConfirm({
                    mode: 'bulk_filtered',
                    expectedCount: pagination.totalCount,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All Filtered ({pagination.totalCount})</span>
              </button>
            )}
        </div>

        {/* Bulk Actions Toolbar */}
        {isSeniorAdmin && selectedIds.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-amber-900">
              <span className="font-bold">{selectedIds.length} group(s) selected</span>
              <span className="text-amber-700">
                ({selectedEnquiryTotal} associated enquiry/enquiries on this page)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {viewMode === 'active' ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    openDeleteConfirm({
                      mode: 'bulk_selected',
                      targets: selectedGroups,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedIds.length})</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleRestoreGroups(selectedIds)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Selected ({selectedIds.length})</span>
                </button>
              )}
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setSelectedIds([])}
                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* Unique Mobile Number Groups Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">
              Loading customer verification groups...
            </div>
          ) : groups.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">No lead groups found</p>
              <p className="text-xs text-slate-500">
                Public estimator enquiries automatically appear here grouped by normalized mobile number.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    {isSeniorAdmin && (
                      <th className="py-3 px-4 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all groups on current page"
                          checked={allOnPageSelected}
                          onChange={(e) =>
                            setSelectedIds(
                              e.target.checked ? groups.map((g) => g.customerId) : []
                            )
                          }
                          className="rounded border-slate-300 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-3 px-4 font-semibold">Customer & Mobile</th>
                    <th className="py-3 px-4 font-semibold">Enquiries & Categories</th>
                    <th className="py-3 px-4 font-semibold">
                      {viewMode === 'deleted' ? 'Deleted Info' : 'Timeline'}
                    </th>
                    <th className="py-3 px-4 font-semibold">Verification</th>
                    <th className="py-3 px-4 font-semibold">Super Admin Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {groups.map((g) => (
                    <tr
                      key={g.customerId}
                      onClick={() => openDossier(g.customerId)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      {isSeniorAdmin && (
                        <td
                          className="py-3.5 px-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${g.fullName}`}
                            checked={selectedIds.includes(g.customerId)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, g.customerId]
                                  : prev.filter((id) => id !== g.customerId)
                              )
                            }
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">{g.fullName}</p>
                          {g.isDeleted && g.needsDeletionReview && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              New enquiry received while deleted
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                          <span className="font-mono text-slate-700">{g.primaryPhone}</span>
                          {g.primaryEmail && <span>· {g.primaryEmail}</span>}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                          {g.totalEnquiries} enquiry(ies)
                        </span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {(g.enquiryCategories || []).slice(0, 3).map((cat) => (
                            <span
                              key={cat}
                              className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-[11px] text-slate-600">
                        {viewMode === 'deleted' ? (
                          <>
                            <p className="font-medium text-rose-700">
                              By {g.deletedBy || g.deletedByEmail || 'Admin'}
                            </p>
                            <p className="text-slate-500">
                              {g.deletedAt
                                ? new Date(g.deletedAt).toLocaleString('en-IN')
                                : '—'}
                            </p>
                            {g.deletionReason && (
                              <p className="text-[10px] text-slate-400 truncate max-w-[180px]">
                                {g.deletionReason}
                              </p>
                            )}
                          </>
                        ) : (
                          <>
                            <p>
                              Latest: {new Date(g.lastEnquiryAt).toLocaleDateString('en-IN')}
                            </p>
                            <p className="text-slate-400">
                              First: {new Date(g.firstEnquiryAt).toLocaleDateString('en-IN')}
                            </p>
                          </>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {getVerificationBadge(g.verificationStatus)}
                      </td>

                      <td className="py-3.5 px-4">
                        {getApprovalBadge(
                          g.superAdminApprovalStatus,
                          g.syncSummary,
                          synchronizingCustomerId === g.customerId
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openDossier(g.customerId)
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] cursor-pointer"
                          >
                            Open Dossier
                          </button>
                          {isSeniorAdmin && viewMode === 'active' && (
                            <button
                              type="button"
                              disabled={busyAction}
                              title="Delete Verification Group"
                              aria-label={`Delete ${g.fullName}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                openDeleteConfirm({ mode: 'single', group: g })
                              }}
                              className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isSeniorAdmin && viewMode === 'deleted' && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRestoreGroups([g.customerId])
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer disabled:opacity-40"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} unique leads)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="p-1.5 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Customer Lead Group Verification Dossier Slide-over */}
      {activeCustomerId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setActiveCustomerId(null)}
          />
          <div className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {dossier ? dossier.customer.fullName : 'Loading Lead Dossier...'}
                </h2>
                {dossier && (
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    {getVerificationBadge(dossier.customer.verificationStatus)}
                    {getApprovalBadge(
                      dossier.customer.superAdminApprovalStatus,
                      dossier.syncSummary,
                      synchronizingCustomerId === dossier.customer.customerId
                    )}
                    <span className="text-[11px] text-slate-500">
                      {dossier.enquiries.length} enquiry(ies) grouped by mobile
                    </span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveCustomerId(null)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
              {dossierLoading || !dossier ? (
                <div className="py-16 text-center text-slate-400">
                  Loading customer enquiries and verification history...
                </div>
              ) : (
                <>
                  {/* Quick Contact Bar */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <p className="text-[11px] text-slate-500">Primary Mobile</p>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {dossier.customer.primaryPhone}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyValue('Mobile number', dossier.customer.primaryPhone)}
                            className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                            title="Copy mobile number"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[11px] text-slate-500">Email Address</p>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-800 truncate">
                            {dossier.customer.primaryEmail || 'Not provided'}
                          </span>
                          {dossier.customer.primaryEmail && (
                            <button
                              type="button"
                              onClick={() => copyValue('Email', dossier.customer.primaryEmail)}
                              className="p-1 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                              title="Copy email"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                      <a
                        href={`tel:${dossier.customer.primaryPhone}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-medium no-underline"
                      >
                        <Phone className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Call Customer</span>
                      </a>

                      {(dossier.customer.whatsappNumber || dossier.customer.normalizedPhone) && (
                        <a
                          href={`https://wa.me/${dossier.customer.whatsappNumber || dossier.customer.normalizedPhone}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium no-underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp Chat</span>
                        </a>
                      )}

                      {dossier.customer.primaryEmail && (
                        <a
                          href={`mailto:${dossier.customer.primaryEmail}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-medium no-underline"
                        >
                          <Mail className="w-3.5 h-3.5 text-slate-600" />
                          <span>Send Email</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Primary Verification & Approval Gateway Controls */}
                  {isSeniorAdmin && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                          Verification & Super Admin Gateway
                        </h3>
                        {dossier.customer.approvedAt && (
                          <span className="text-[11px] text-indigo-700">
                            Approved {new Date(dossier.customer.approvedAt).toLocaleString('en-IN')} by{' '}
                            {dossier.customer.approvedByAdminEmail}
                          </span>
                        )}
                      </div>

                      {dossier.customer.rejectionReason && (
                        <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800">
                          <strong>Rejection Reason:</strong> {dossier.customer.rejectionReason}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {dossier.customer.verificationStatus !== 'verified' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => {
                              setVerifyNotesInput(notesInput)
                              setVerifyDialogOpen(true)
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Confirm Genuine Lead</span>
                          </button>
                        )}

                        {dossier.customer.verificationStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => {
                              setRejectReasonInput('')
                              setRejectDialogOpen(true)
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Reject Lead</span>
                          </button>
                        )}

                        {dossier.customer.verificationStatus === 'rejected' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              runVerificationAction(
                                { action: 'reopen', notes: 'Reopened after follow-up confirmation.' },
                                'Rejected group reopened to Pending Verification'
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span>Reopen Lead Group</span>
                          </button>
                        )}

                        {/* Prominent ADD TO SUPER ADMIN Action (strictly visible only for verified groups) */}
                        {dossier.customer.verificationStatus === 'verified' &&
                          dossier.customer.superAdminApprovalStatus !== 'approved' && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => setApproveDialogOpen(true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-50"
                            >
                              <Crown className="w-4 h-4 text-amber-300" />
                              <span>Add to Super Admin</span>
                            </button>
                          )}

                        {dossier.customer.superAdminApprovalStatus === 'approved' && (
                          <>
                            {getApprovalBadge(
                              dossier.customer.superAdminApprovalStatus,
                              dossier.syncSummary,
                              synchronizingCustomerId === dossier.customer.customerId
                            )}
                            {dossier.syncSummary?.displayStatus !== 'synchronized' && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() =>
                                  handleRetryCustomerSync(dossier.customer.customerId)
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${
                                    synchronizingCustomerId === dossier.customer.customerId
                                      ? 'animate-spin'
                                      : ''
                                  }`}
                                />
                                <span>Retry Sync to Super Admin</span>
                              </button>
                            )}
                          </>
                        )}

                        {!dossier.customer.isDeleted ? (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              openDeleteConfirm({ mode: 'single', group: dossier.customer })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Delete Group</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleRestoreGroups([dossier.customer.customerId])}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span>Restore Verification Group</span>
                          </button>
                        )}
                      </div>

                      {dossier.customer.superAdminApprovalStatus === 'approved' && dossier.syncSummary && (
                        <div className="rounded-lg bg-white border border-indigo-200/80 p-3 space-y-2 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800">
                              Super Admin Sync Status:{' '}
                              <span className="text-indigo-700">
                                {synchronizingCustomerId === dossier.customer.customerId
                                  ? 'Synchronizing'
                                  : dossier.syncSummary.displayLabel}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleRetryCustomerSync(dossier.customer.customerId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${
                                  synchronizingCustomerId === dossier.customer.customerId
                                    ? 'animate-spin'
                                    : ''
                                }`}
                              />
                              <span>
                                {dossier.syncSummary.displayStatus === 'synchronized'
                                  ? 'Re-sync'
                                  : 'Retry Sync'}
                              </span>
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-600">
                            <p>
                              <span className="text-slate-400">Last Sync Time:</span>{' '}
                              <strong className="text-slate-800">
                                {dossier.syncSummary.lastSyncTime
                                  ? new Date(dossier.syncSummary.lastSyncTime).toLocaleString('en-IN')
                                  : 'Not attempted yet'}
                              </strong>
                            </p>
                            <p>
                              <span className="text-slate-400">Attempt Count:</span>{' '}
                              <strong className="text-slate-800">
                                {dossier.syncSummary.attempts} / {dossier.syncSummary.maxAttempts}
                              </strong>
                            </p>
                            <p className="sm:col-span-2">
                              <span className="text-slate-400">External Reference:</span>{' '}
                              <code className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
                                {dossier.syncSummary.externalReference.superAdminCustomerId}
                              </code>{' '}
                              <span className="text-slate-500">
                                ({dossier.syncSummary.externalReference.estimateIds.length} estimate ref
                                {dossier.syncSummary.externalReference.estimateIds.length === 1 ? '' : 's'}
                                {dossier.syncSummary.externalReference.estimateIds.length > 0
                                  ? `: ${dossier.syncSummary.externalReference.estimateIds.slice(0, 3).join(', ')}${
                                      dossier.syncSummary.externalReference.estimateIds.length > 3 ? '…' : ''
                                    }`
                                  : ''}
                                )
                              </span>
                            </p>
                          </div>
                          {dossier.syncSummary.nextRetryAt &&
                            dossier.syncSummary.displayStatus === 'retry_scheduled' && (
                              <p className="text-amber-700">
                                Next scheduled retry:{' '}
                                {new Date(dossier.syncSummary.nextRetryAt).toLocaleString('en-IN')}
                              </p>
                            )}
                          {dossier.syncSummary.lastErrorSummary && (
                            <div className="rounded bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-rose-800">
                              <strong>Last Error Summary:</strong>{' '}
                              {dossier.syncSummary.lastErrorSummary}
                            </div>
                          )}
                        </div>
                      )}

                      {dossier.customer.isDeleted && (
                        <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-rose-900 space-y-1">
                          <p className="font-semibold">
                            Deleted on{' '}
                            {dossier.customer.deletedAt
                              ? new Date(dossier.customer.deletedAt).toLocaleString('en-IN')
                              : '—'}{' '}
                            by {dossier.customer.deletedBy || dossier.customer.deletedByEmail || 'Admin'}
                          </p>
                          {dossier.customer.deletionReason && (
                            <p>Reason: {dossier.customer.deletionReason}</p>
                          )}
                          {dossier.customer.needsDeletionReview && (
                            <p className="text-amber-800 font-semibold">
                              Alert: A customer enquiry was submitted under this mobile number while deleted.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Log Contact Attempt & Notes */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-slate-900">
                        Contact Attempts ({dossier.customer.contactAttemptsCount || 0})
                      </h3>
                      {dossier.customer.lastContactAttemptAt && (
                        <span className="text-[11px] text-slate-500">
                          Last attempt: {new Date(dossier.customer.lastContactAttemptAt).toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={contactChannel}
                        onChange={(e) =>
                          setContactChannel(e.target.value as 'Phone' | 'WhatsApp' | 'Email')
                        }
                        className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="Phone">Phone Call</option>
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Email">Email</option>
                      </select>
                      <input
                        type="text"
                        value={contactNote}
                        onChange={(e) => setContactNote(e.target.value)}
                        placeholder="Outcome (e.g. Confirmed villa project requirement)"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-200"
                      />
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          const ok = await runVerificationAction(
                            { action: 'log_contact', channel: contactChannel, notes: contactNote },
                            'Contact attempt logged'
                          )
                          if (ok) setContactNote('')
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium cursor-pointer"
                      >
                        Log Contact
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <label className="block font-medium text-slate-700">Verification Notes</label>
                      <textarea
                        rows={2}
                        value={notesInput}
                        onChange={(e) => setNotesInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                        placeholder="Internal verification remarks..."
                      />
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          runVerificationAction(
                            { action: 'update_notes', notes: notesInput },
                            'Verification notes saved'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-medium cursor-pointer"
                      >
                        Save Notes
                      </button>
                    </div>
                  </div>

                  {/* All Grouped Enquiries (Immutable Original Estimates) */}
                  <div className="space-y-3">
                    <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                      Associated Enquiries ({dossier.enquiries.length})
                    </h3>
                    {dossier.enquiries.map((est) => {
                      const isExpanded = expandedEnquiryId === est.estimateId
                      return (
                        <div
                          key={est.estimateId}
                          className="rounded-xl border border-slate-200 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedEnquiryId(isExpanded ? null : est.estimateId)
                            }
                            className="w-full p-3.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left cursor-pointer"
                          >
                            <div>
                              <p className="font-semibold text-slate-900 capitalize">
                                {est.projectCategory === 'exterior' ? 'Architecture' : est.projectCategory}
                                {est.exteriorService ? ` · ${est.exteriorService}` : ''}
                                {est.exteriorPackageTier ? ` (${est.exteriorPackageTier})` : ''}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {est.estimateId} · {new Date(est.createdAt).toLocaleString('en-IN')}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-semibold text-slate-800">
                                {formatINR(est.estimatedMinPrice)} – {formatINR(est.estimatedMaxPrice)}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="p-4 bg-white border-t border-slate-200 space-y-2.5 text-slate-700">
                              <div className="grid grid-cols-2 gap-2 text-[11px]">
                                <div>
                                  <span className="text-slate-400">Customer Name:</span>{' '}
                                  <strong>{est.fullName}</strong>
                                </div>
                                <div>
                                  <span className="text-slate-400">Original Status:</span>{' '}
                                  <strong>{est.leadStatus}</strong>
                                </div>
                                <div>
                                  <span className="text-slate-400">Area:</span>{' '}
                                  <strong>
                                    {est.exteriorTotalArea || est.interiorTotalArea || 'N/A'} sq.ft
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-slate-400">Finish / Tier:</span>{' '}
                                  <strong className="capitalize">
                                    {est.exteriorPackageTier || est.finishLevel || 'N/A'}
                                  </strong>
                                </div>
                              </div>
                              {est.calculationBreakdown?.formulaDescription && (
                                <p className="p-2.5 rounded bg-slate-50 border border-slate-200 text-[11px]">
                                  {est.calculationBreakdown.formulaDescription}
                                </p>
                              )}
                              <div className="pt-1 flex justify-end">
                                <a
                                  href={`/api/estimates/${est.estimateId}/pdf`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-[11px] no-underline"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>View / Download Original Estimate PDF</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Audit Trail */}
                  <div className="space-y-2">
                    <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                      Verification Audit Trail
                    </h3>
                    {dossier.auditHistory.length === 0 ? (
                      <p className="text-slate-400">No verification audit entries yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {dossier.auditHistory.map((item) => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] flex justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono font-semibold text-indigo-700">
                                {item.action}
                              </span>{' '}
                              <span className="text-slate-600">by {item.adminEmail}</span>
                            </div>
                            <span className="text-slate-400 shrink-0">
                              {new Date(item.timestamp).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Genuine Lead Modal */}
      {verifyDialogOpen && dossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <h3 className="text-base font-bold text-slate-900">Confirm Genuine Lead</h3>
            <p className="text-slate-600">
              Mark <strong>{dossier.customer.fullName}</strong> ({dossier.customer.primaryPhone})
              and all <strong>{dossier.enquiries.length}</strong> associated enquiry(ies) as verified?
            </p>
            <textarea
              rows={3}
              value={verifyNotesInput}
              onChange={(e) => setVerifyNotesInput(e.target.value)}
              placeholder="Optional verification notes..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyDialogOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  const ok = await runVerificationAction(
                    { action: 'verify', notes: verifyNotesInput },
                    'Customer group verified'
                  )
                  if (ok) setVerifyDialogOpen(false)
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                Confirm Genuine Lead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Lead Modal */}
      {rejectDialogOpen && dossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <h3 className="text-base font-bold text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              <span>Reject Customer Lead Group</span>
            </h3>
            <p className="text-slate-600">
              Rejected groups remain preserved in Normal Admin history and cannot appear in Super Admin CRM.
            </p>
            <textarea
              rows={3}
              required
              value={rejectReasonInput}
              onChange={(e) => setRejectReasonInput(e.target.value)}
              placeholder="Enter reason (e.g. Invalid contact, spam submission, duplicate test)..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectDialogOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction || rejectReasonInput.trim().length < 2}
                onClick={async () => {
                  const ok = await runVerificationAction(
                    { action: 'reject', reason: rejectReasonInput.trim() },
                    'Customer group rejected'
                  )
                  if (ok) setRejectDialogOpen(false)
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Reject Group
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add to Super Admin Confirmation Dialog */}
      {approveDialogOpen && dossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-indigo-200 text-xs">
            <div className="flex items-center gap-2.5 text-indigo-700">
              <Crown className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-bold text-slate-900">
                Add to Super Admin CRM?
              </h3>
            </div>
            <p className="text-slate-600 font-medium">
              Add this verified customer and all associated enquiries to the Super Admin CRM?
            </p>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-slate-700">
              <p>
                <span className="text-slate-400">Customer Name:</span>{' '}
                <strong>{dossier.customer.fullName}</strong>
              </p>
              <p>
                <span className="text-slate-400">Mobile Number:</span>{' '}
                <strong className="font-mono">{dossier.customer.primaryPhone}</strong>
              </p>
              <p>
                <span className="text-slate-400">Total Enquiries:</span>{' '}
                <strong>{dossier.enquiries.length}</strong>
              </p>
              <p>
                <span className="text-slate-400">Enquiry Categories:</span>{' '}
                <strong>
                  {(dossier.customer.enquiryCategories || []).join(', ') || 'General'}
                </strong>
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveDialogOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmApproval}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'Synchronizing...' : 'Confirm & Add to Super Admin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete / Bulk Delete Confirmation Dialog */}
      {deleteDialogState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-rose-200 text-xs">
            <div className="flex items-center gap-2 text-rose-700">
              <Trash2 className="w-5 h-5" />
              <h3 className="text-base font-bold text-slate-900">
                {deleteDialogState.mode === 'single'
                  ? 'Delete Lead Verification Group?'
                  : deleteDialogState.mode === 'bulk_selected'
                    ? `Delete ${deleteDialogState.targets.length} Selected Lead Group(s)?`
                    : `Delete All ${deleteDialogState.expectedCount} Filtered Lead Group(s)?`}
              </h3>
            </div>

            {deleteDialogState.mode === 'single' && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-slate-700">
                <p>
                  <span className="text-slate-400">Customer Name:</span>{' '}
                  <strong>{deleteDialogState.group.fullName}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Mobile Number:</span>{' '}
                  <strong className="font-mono">{deleteDialogState.group.primaryPhone}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Associated Enquiries:</span>{' '}
                  <strong>{deleteDialogState.group.totalEnquiries || 0}</strong>
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-slate-400">Verification Status:</span>{' '}
                  {getVerificationBadge(deleteDialogState.group.verificationStatus)}
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-slate-400">Super Admin Approval:</span>{' '}
                  {getApprovalBadge(deleteDialogState.group.superAdminApprovalStatus)}
                </p>
              </div>
            )}

            {deleteDialogState.mode === 'bulk_selected' && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-slate-700">
                <p>
                  <strong>{deleteDialogState.targets.length}</strong> unique mobile-number group(s) selected,
                  covering{' '}
                  <strong>
                    {deleteDialogState.targets.reduce((s, g) => s + (g.totalEnquiries || 0), 0)}
                  </strong>{' '}
                  associated enquiry record(s).
                </p>
              </div>
            )}

            {deleteDialogState.mode === 'bulk_filtered' && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-2 text-rose-900">
                <p className="font-semibold">
                  Exact server-matched groups under current filters: {deleteDialogState.expectedCount}
                </p>
                <p>Type DELETE below to confirm deleting every matching verification group across pages:</p>
                <input
                  type="text"
                  value={deleteFilteredText}
                  onChange={(e) => setDeleteFilteredText(e.target.value)}
                  placeholder="Type DELETE"
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-300 bg-white font-mono text-slate-900"
                />
              </div>
            )}

            {(deleteDialogState.mode === 'bulk_filtered' ||
              (deleteDialogState.mode === 'single' &&
                deleteDialogState.group.superAdminApprovalStatus === 'approved') ||
              (deleteDialogState.mode === 'bulk_selected' &&
                deleteDialogState.targets.some(
                  (g) => g.superAdminApprovalStatus === 'approved'
                ))) && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Super Admin Relationship Protection
                </p>
                <p>
                  One or more selected groups are already approved in Super Admin CRM. Soft-deleting removes
                  them from active verification and pauses active CRM leads, while preserving all original
                  estimates, CRM history, activities, follow-ups, and verification/approval states.
                </p>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Deletion Reason (optional)
              </label>
              <textarea
                rows={2}
                value={deleteReasonInput}
                onChange={(e) => setDeleteReasonInput(e.target.value)}
                placeholder="e.g., Duplicate group cleanup, stale test lead..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>

            <label className="flex items-start gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteConfirmedCheck}
                onChange={(e) => setDeleteConfirmedCheck(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I confirm soft-deleting these verification group(s) while preserving original Firestore
                estimates and Super Admin CRM history.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setDeleteDialogState(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busyAction ||
                  !deleteConfirmedCheck ||
                  (deleteDialogState.mode === 'bulk_filtered' &&
                    deleteFilteredText.trim() !== 'DELETE')
                }
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-40"
              >
                {busyAction ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}
