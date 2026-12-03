'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  Search,
  Filter,
  Download,
  Phone,
  Mail,
  MessageSquare,
  Edit2,
  Trash2,
  RotateCcw,
  Eye,
  Check,
  X,
  AlertCircle,
  Clock,
  RefreshCw,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  UserCheck,
} from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken, useAdminAuth } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { EstimateRecord, FinishLevel, LeadStatus, ProjectType, PropertyType } from '@/types'

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Follow-up Required',
  'Consultation Scheduled',
  'Proposal Sent',
  'Converted',
  'Closed',
  'Not Interested',
]

function formatPriceINR(amount: number): string {
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Cr`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export default function AdminEnquiriesPage() {
  const { adminProfile } = useAdminAuth()
  const [enquiries, setEnquiries] = useState<EstimateRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedEnquiry, setSelectedEnquiry] = useState<EstimateRecord | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editFormData, setEditFormData] = useState<Partial<EstimateRecord>>({})
  const [recalculateOnSave, setRecalculateOnSave] = useState(false)

  // Filters & Pagination
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [propertyFilter, setPropertyFilter] = useState('')
  const [finishFilter, setFinishFilter] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [activeCount, setActiveCount] = useState(0)
  const [trashCount, setTrashCount] = useState(0)
  const [viewMode, setViewMode] = useState<'active' | 'trash'>('active')

  // Multi-page preserved selection keyed by estimateId
  const [selectedItemsMap, setSelectedItemsMap] = useState<
    Record<string, { estimateId: string; fullName: string; phone: string }>
  >({})
  const selectedIds = Object.keys(selectedItemsMap)

  // Bulk Confirmation Dialog State
  const [bulkDialog, setBulkDialog] = useState<
    'soft_delete' | 'soft_delete_filtered' | 'permanent_delete' | null
  >(null)
  const [bulkAckChecked, setBulkAckChecked] = useState(false)
  const [bulkReason, setBulkReason] = useState('')
  const [permanentConfirmText, setPermanentConfirmText] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [lastBulkBanner, setLastBulkBanner] = useState<{
    bulkOperationId: string
    actionType: string
    succeededCount: number
    skippedCount: number
    failedCount: number
    failures: Array<{ estimateId: string; reason: string }>
  } | null>(null)

  // Customer History Modal State
  const [customerHistoryContact, setCustomerHistoryContact] = useState<{ name: string; phone: string; email?: string } | null>(null)
  const [customerHistoryList, setCustomerHistoryList] = useState<EstimateRecord[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Fetch all historical enquiries for a specific customer contact
  async function openCustomerHistory(enquiry: EstimateRecord) {
    const contact = enquiry.e164PhoneNumber || enquiry.mobileNumber || enquiry.email || ''
    if (!contact) return
    setCustomerHistoryContact({
      name: enquiry.fullName,
      phone: enquiry.e164PhoneNumber || enquiry.mobileNumber,
      email: enquiry.email,
    })
    setHistoryLoading(true)
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/enquiries?customerContact=${encodeURIComponent(contact)}&limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data?.enquiries) {
        setCustomerHistoryList(payload.data.enquiries)
      } else {
        setCustomerHistoryList([])
      }
    } catch (err) {
      console.error('Error fetching customer history:', err)
      toast.error('History Error', { description: 'Could not load customer history.' })
    } finally {
      setHistoryLoading(false)
    }
  }

  const fetchEnquiries = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const params = new URLSearchParams({
        page: page.toString(),
        limit: '15',
        search,
        status: statusFilter,
        propertyType: propertyFilter,
        finishLevel: finishFilter,
        sort,
        view: viewMode,
      })

      const res = await fetch(`/api/admin/enquiries?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (data.success && data.data) {
        setEnquiries(data.data.enquiries)
        setTotalPages(Math.max(1, data.data.pagination.totalPages || 1))
        setTotalCount(data.data.pagination.total)
        if (data.data.counts) {
          setActiveCount(data.data.counts.active ?? 0)
          setTrashCount(data.data.counts.trash ?? 0)
        }
      } else {
        const msg = data.error || 'Failed to fetch enquiries.'
        setError(msg)
        toast.error('Enquiries Error', { description: msg })
      }
    } catch (err) {
      console.error(err)
      const msg = 'An unexpected error occurred while loading enquiries.'
      setError(msg)
      toast.error('Connection Error', { description: msg })
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter, propertyFilter, finishFilter, sort, viewMode])

  useEffect(() => {
    fetchEnquiries()
  }, [fetchEnquiries])

  // Open detail modal / drawer
  function openDetail(enquiry: EstimateRecord) {
    setSelectedEnquiry(enquiry)
    setEditFormData({
      fullName: enquiry.fullName,
      mobileNumber: enquiry.mobileNumber,
      e164PhoneNumber: enquiry.e164PhoneNumber,
      propertyType: enquiry.propertyType,
      projectType: enquiry.projectType,
      finishLevel: enquiry.finishLevel,
      leadStatus: enquiry.leadStatus,
      contactStatus: enquiry.contactStatus,
      adminNotes: enquiry.adminNotes || '',
      assignedTo: enquiry.assignedTo || '',
    })
    setIsEditing(false)
  }

  // Save edits
  async function handleSaveEdit() {
    if (!selectedEnquiry) return
    const toastId = toast.loading('Updating customer enquiry...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/enquiries/${selectedEnquiry.estimateId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...editFormData,
          recalculateEstimate: recalculateOnSave,
        }),
      })

      const data = await res.json()
      if (data.success) {
        toast.dismiss(toastId)
        toast.success('Enquiry updated successfully', {
          description: `Changes for ${selectedEnquiry.fullName} saved and audit logged.`,
        })
        setSelectedEnquiry(data.data)
        setIsEditing(false)
        fetchEnquiries()
      } else {
        toast.dismiss(toastId)
        toast.error('Update Failed', { description: data.error || 'Failed to update enquiry.' })
      }
    } catch (err) {
      console.error(err)
      toast.dismiss(toastId)
      toast.error('Update Failed', { description: 'An unexpected error occurred while saving enquiry.' })
    }
  }

  // Soft delete or restore
  async function handleToggleDelete(enquiry: EstimateRecord) {
    const isRestoring = enquiry.isDeleted
    const confirmMsg = isRestoring
      ? `Restore enquiry for ${enquiry.fullName}?`
      : `Are you sure you want to delete the enquiry for ${enquiry.fullName}? (Soft deletion preserves record in audit)`

    if (!confirm(confirmMsg)) return

    const toastId = toast.loading(isRestoring ? 'Restoring enquiry...' : 'Deleting enquiry...')
    try {
      const token = await getAdminIdToken()
      if (isRestoring) {
        // Restore
        const res = await fetch(`/api/admin/enquiries/${enquiry.estimateId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isDeleted: false }),
        })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Restore failed.')
        toast.dismiss(toastId)
        toast.success('Enquiry Restored', {
          description: `Enquiry for ${enquiry.fullName} has been restored to active pipeline.`,
        })
      } else {
        // Soft delete
        const res = await fetch(`/api/admin/enquiries/${enquiry.estimateId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed.')
        toast.dismiss(toastId)
        toast.success('Enquiry Moved to Trash', {
          description: `Enquiry for ${enquiry.fullName} has been deleted (retained in trash).`,
        })
      }

      if (selectedEnquiry?.estimateId === enquiry.estimateId) {
        setSelectedEnquiry(null)
      }
      fetchEnquiries()
    } catch (err) {
      console.error(err)
      toast.dismiss(toastId)
      toast.error(isRestoring ? 'Restore Failed' : 'Deletion Failed', {
        description: err instanceof Error ? err.message : 'Action failed.',
      })
    }
  }

  // Export CSV
  async function handleExportCSV() {
    const toastId = toast.loading('Preparing CSV export file...')
    try {
      const token = await getAdminIdToken()
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        propertyType: propertyFilter,
        finishLevel: finishFilter,
        sort,
        view: viewMode,
        export: 'csv',
      })

      const res = await fetch(`/api/admin/enquiries?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!res.ok) throw new Error('Failed to generate CSV export.')

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `sylen-enquiries-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      toast.dismiss(toastId)
      toast.success('CSV Export Completed', {
        description: 'Enquiries downloaded successfully.',
      })
    } catch (err) {
      console.error('Export error:', err)
      toast.dismiss(toastId)
      toast.error('Export Failed', { description: 'Could not generate CSV file.' })
    }
  }

  const allPageSelected =
    enquiries.length > 0 && enquiries.every((e) => Boolean(selectedItemsMap[e.estimateId]))

  function toggleSelectPage() {
    setSelectedItemsMap((prev) => {
      const next = { ...prev }
      if (allPageSelected) {
        enquiries.forEach((e) => {
          delete next[e.estimateId]
        })
      } else {
        enquiries.forEach((e) => {
          next[e.estimateId] = {
            estimateId: e.estimateId,
            fullName: e.fullName,
            phone: e.e164PhoneNumber || e.mobileNumber || '',
          }
        })
      }
      return next
    })
  }

  function toggleSelectOne(enquiry: EstimateRecord) {
    setSelectedItemsMap((prev) => {
      const next = { ...prev }
      if (next[enquiry.estimateId]) {
        delete next[enquiry.estimateId]
      } else {
        next[enquiry.estimateId] = {
          estimateId: enquiry.estimateId,
          fullName: enquiry.fullName,
          phone: enquiry.e164PhoneNumber || enquiry.mobileNumber || '',
        }
      }
      return next
    })
  }

  function clearSelection() {
    setSelectedItemsMap({})
  }

  function switchViewMode(nextMode: 'active' | 'trash') {
    setViewMode(nextMode)
    setPage(1)
    setSelectedItemsMap({})
    setLastBulkBanner(null)
  }

  async function executeBulkOperation(
    action: 'soft_delete' | 'soft_delete_filtered' | 'restore' | 'permanent_delete'
  ) {
    if (bulkBusy) return
    setBulkBusy(true)
    const toastId = toast.loading(
      action === 'restore'
        ? 'Restoring selected enquiries...'
        : action === 'permanent_delete'
          ? 'Permanently deleting archived enquiries...'
          : 'Moving selected enquiries to Trash...'
    )
    try {
      const token = await getAdminIdToken()
      let payload: Record<string, unknown>
      if (action === 'soft_delete_filtered') {
        payload = {
          action: 'soft_delete_filtered',
          filters: {
            search,
            status: statusFilter,
            propertyType: propertyFilter,
            finishLevel: finishFilter,
            sort,
          },
          expectedCount: totalCount,
          reason: bulkReason.trim() || undefined,
        }
      } else if (action === 'permanent_delete') {
        payload = {
          action: 'permanent_delete',
          estimateIds: selectedIds,
          confirmationText: permanentConfirmText,
          reason: bulkReason.trim() || undefined,
        }
      } else if (action === 'restore') {
        payload = {
          action: 'restore',
          estimateIds: selectedIds,
        }
      } else {
        payload = {
          action: 'soft_delete',
          estimateIds: selectedIds,
          reason: bulkReason.trim() || undefined,
        }
      }

      const res = await fetch('/api/admin/enquiries/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      toast.dismiss(toastId)

      if (!res.ok || !json.success) {
        toast.error('Bulk Action Failed', {
          description: json.error || 'Could not process bulk operation.',
        })
        return
      }

      const result = json.data
      setLastBulkBanner({
        bulkOperationId: result.bulkOperationId,
        actionType: result.actionType,
        succeededCount: result.succeededCount,
        skippedCount: result.skippedCount,
        failedCount: result.failedCount,
        failures: result.failures || [],
      })

      if (result.failedCount > 0) {
        toast.warning('Completed with partial failures', {
          description: `${result.succeededCount} succeeded, ${result.failedCount} failed (ID: ${result.bulkOperationId}).`,
        })
      } else {
        toast.success(
          action === 'restore'
            ? `Restored ${result.succeededCount} enquiry(ies)`
            : action === 'permanent_delete'
              ? `Permanently deleted ${result.succeededCount} enquiry(ies)`
              : `Moved ${result.succeededCount} enquiry(ies) to Trash`,
          { description: `Operation ID: ${result.bulkOperationId}` }
        )
      }

      setBulkDialog(null)
      setBulkAckChecked(false)
      setBulkReason('')
      setPermanentConfirmText('')
      setSelectedItemsMap({})
      setSelectedEnquiry(null)
      await fetchEnquiries()
    } catch (err) {
      console.error('Bulk operation error:', err)
      toast.dismiss(toastId)
      toast.error('Network Error', { description: 'Failed to execute bulk enquiry action.' })
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <AdminLayout
      title="Customer Enquiries"
      subtitle="Complete database of estimator submissions, lead tracking and client communication"
    >
      <div className="space-y-6">
        {/* Controls Bar */}
        <div className="bg-white border border-slate-200/80 p-4 rounded-xl shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search by customer name, phone, email or country..."
                className="w-full h-10 pl-10 pr-4 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 transition"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition shadow-xs"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fetchEnquiries()
                  toast.info('Enquiries refreshed')
                }}
                className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition shadow-xs"
                title="Refresh table"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Row */}
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold uppercase tracking-wider text-[10px]">Filter:</span>
            </div>

            {/* Lead Status */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-8 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:border-indigo-600"
            >
              <option value="">All Statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {/* Property Type */}
            <select
              value={propertyFilter}
              onChange={(e) => {
                setPropertyFilter(e.target.value)
                setPage(1)
              }}
              className="h-8 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:border-indigo-600"
            >
              <option value="">All Spaces / Types</option>
              <option value="1 BHK">1 BHK</option>
              <option value="2 BHK">2 BHK</option>
              <option value="3 BHK">3 BHK</option>
              <option value="4 BHK+">4 BHK+</option>
            </select>

            {/* Finish Level */}
            <select
              value={finishFilter}
              onChange={(e) => {
                setFinishFilter(e.target.value)
                setPage(1)
              }}
              className="h-8 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:border-indigo-600"
            >
              <option value="">All Finishes</option>
              <option value="essential">Essential</option>
              <option value="premium">Premium</option>
              <option value="luxury">Luxury</option>
            </select>

            {/* Sort */}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-8 px-2.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:border-indigo-600 sm:ml-auto"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="budget_high">Budget: High to Low</option>
              <option value="budget_low">Budget: Low to High</option>
            </select>

            {/* Active vs Trash View Tabs */}
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200 sm:ml-auto">
              <button
                type="button"
                onClick={() => switchViewMode('active')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'active'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active Enquiries ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => switchViewMode('trash')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  viewMode === 'trash'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-rose-700'
                }`}
              >
                <Trash2 className="w-3 h-3" />
                <span>Trash / Deleted ({trashCount})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bulk Actions Toolbar */}
        {(selectedIds.length > 0 || (viewMode === 'active' && (search || statusFilter || propertyFilter || finishFilter) && totalCount > 0)) && (
          <div className="bg-indigo-950 text-white px-4 py-3 rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-indigo-800/80 font-bold text-indigo-100">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={toggleSelectPage}
                className="text-indigo-200 hover:text-white underline cursor-pointer font-medium"
              >
                {allPageSelected ? 'Deselect Current Page' : `Select All on Page (${enquiries.length})`}
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-slate-300 hover:text-white underline cursor-pointer"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewMode === 'active' ? (
                <>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => {
                        setBulkAckChecked(false)
                        setBulkReason('')
                        setBulkDialog('soft_delete')
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedIds.length})</span>
                    </button>
                  )}
                  {(search || statusFilter || propertyFilter || finishFilter) && totalCount > 0 && (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => {
                        setBulkAckChecked(false)
                        setBulkReason('')
                        setBulkDialog('soft_delete_filtered')
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-900/70 hover:bg-rose-800 border border-rose-500/40 text-rose-100 font-medium cursor-pointer disabled:opacity-50"
                    >
                      <span>Delete All Filtered ({totalCount})</span>
                    </button>
                  )}
                </>
              ) : (
                selectedIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => executeBulkOperation('restore')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore Selected ({selectedIds.length})</span>
                    </button>
                    {adminProfile?.role === 'Super Admin' && (
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => {
                          setBulkAckChecked(false)
                          setPermanentConfirmText('')
                          setBulkReason('')
                          setBulkDialog('permanent_delete')
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Permanently Delete ({selectedIds.length})</span>
                      </button>
                    )}
                  </>
                )
              )}
            </div>
          </div>
        )}

        {/* Partial Success / Audit Feedback Banner */}
        {lastBulkBanner && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              lastBulkBanner.failedCount > 0
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div>
              <strong>Bulk Operation Complete:</strong> {lastBulkBanner.succeededCount} succeeded
              {lastBulkBanner.skippedCount > 0 ? `, ${lastBulkBanner.skippedCount} skipped` : ''}
              {lastBulkBanner.failedCount > 0 ? `, ${lastBulkBanner.failedCount} failed` : ''} ·{' '}
              <span className="font-mono text-[11px]">{lastBulkBanner.bulkOperationId}</span>
            </div>
            <button
              type="button"
              onClick={() => setLastBulkBanner(null)}
              className="text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Data Table */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center text-slate-400 space-y-3">
              <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">Fetching enquiries...</span>
            </div>
          ) : error ? (
            <div className="p-8 text-center text-xs text-rose-700 bg-rose-50 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : enquiries.length === 0 ? (
            <div className="py-20 text-center text-xs text-slate-500 space-y-2">
              <p>No customer enquiries match your current search and filters.</p>
              {(search || statusFilter || propertyFilter || finishFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setStatusFilter('')
                    setPropertyFilter('')
                    setFinishFilter('')
                    setPage(1)
                  }}
                  className="text-indigo-600 hover:underline font-semibold"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200 text-[11px] font-semibold">
                    <tr>
                      <th className="py-3 px-4 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all enquiries on current page"
                          checked={allPageSelected}
                          onChange={toggleSelectPage}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                      </th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Contact Phone</th>
                      <th className="py-3 px-4">Category / Space</th>
                      <th className="py-3 px-4">Scope</th>
                      <th className="py-3 px-4">Finish</th>
                      <th className="py-3 px-4">Ballpark Range</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {enquiries.map((enquiry) => (
                      <tr
                        key={enquiry.estimateId}
                        className={`hover:bg-slate-50/70 transition ${
                          enquiry.isDeleted ? 'bg-rose-50/30 opacity-75' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            aria-label={`Select enquiry ${enquiry.estimateId}`}
                            checked={Boolean(selectedItemsMap[enquiry.estimateId])}
                            onChange={() => toggleSelectOne(enquiry)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetail(enquiry)}
                              className="font-semibold text-slate-900 hover:text-indigo-600 hover:underline text-left"
                            >
                              {enquiry.fullName}
                            </button>
                            {enquiry.customerEnquiryCount && enquiry.customerEnquiryCount > 1 ? (
                              <button
                                type="button"
                                onClick={() => openCustomerHistory(enquiry)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
                                title="Click to view all submissions from this customer"
                              >
                                <span>{enquiry.customerEnquiryCount} Enquiries</span>
                              </button>
                            ) : null}
                            {enquiry.isDeleted && (
                              <span className="px-1.5 py-0.5 bg-rose-100 text-rose-700 text-[9px] rounded uppercase font-semibold">
                                Archived
                              </span>
                            )}
                          </div>
                          {enquiry.email ? (
                            <span className="block text-[11px] text-slate-400 mt-0.5">{enquiry.email}</span>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-400">{enquiry.country}</span>
                            <span className="font-mono text-[11px] text-slate-900 font-medium">
                              {enquiry.e164PhoneNumber || enquiry.mobileNumber}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {enquiry.projectCategory === 'exterior'
                            ? enquiry.exteriorService === 'customization-rooms'
                              ? 'Architecture (Rooms & Area)'
                              : enquiry.exteriorService === 'construction-cost'
                              ? 'Architecture (Construction)'
                              : enquiry.exteriorService === 'design-cost'
                              ? 'Architecture (Design Only)'
                              : `Architecture (${enquiry.exteriorType || 'Villa'})`
                            : enquiry.spaceSelectionMode === 'custom' && enquiry.selectedSpaces
                            ? `Custom (${enquiry.selectedSpaces.length})`
                            : enquiry.propertyType || 'Standard'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium truncate max-w-[140px]">
                          {enquiry.projectCategory === 'exterior'
                            ? enquiry.exteriorPackageTier
                              ? `${enquiry.exteriorPackageTier.toUpperCase()} Package`
                              : enquiry.exteriorScope || enquiry.exteriorType || 'Architecture'
                            : enquiry.projectType === 'new-space'
                            ? 'New Space'
                            : enquiry.projectType === 'whole-renovation'
                            ? 'Whole Renovation'
                            : enquiry.projectType === 'partial-renovation'
                            ? 'Partial Renovation'
                            : 'Standard'}
                        </td>
                        <td className="py-3 px-4 capitalize text-slate-600 font-medium">
                          {enquiry.exteriorPackageTier || enquiry.finishLevel || 'Standard'}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          {enquiry.pricingConfigured ? (
                            `₹${formatPriceINR(enquiry.estimatedMinPrice)} - ${formatPriceINR(enquiry.estimatedMaxPrice)}`
                          ) : (
                            <span className="text-amber-700 italic">Pending Curation</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                              enquiry.leadStatus === 'New'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : enquiry.leadStatus === 'Converted'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : enquiry.leadStatus === 'Closed' || enquiry.leadStatus === 'Not Interested'
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            {enquiry.leadStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-400 whitespace-nowrap text-[11px]">
                          {new Date(enquiry.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {enquiry.customerEnquiryCount && enquiry.customerEnquiryCount > 1 ? (
                            <button
                              type="button"
                              onClick={() => openCustomerHistory(enquiry)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-indigo-600 transition"
                              title="Customer History"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openDetail(enquiry)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition"
                            title="View details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {enquiry.isDeleted ? (
                            <button
                              type="button"
                              onClick={() => handleToggleDelete(enquiry)}
                              className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
                              title="Restore archived enquiry"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleDelete(enquiry)}
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition"
                              title="Archive enquiry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="p-4 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-700 font-medium">
                <span>
                  Showing {enquiries.length} of {totalCount} enquiries
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-semibold px-1 text-slate-900">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Detail & Edit Modal / Drawer */}
        {selectedEnquiry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95 font-sans">
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/70">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                      ID: {selectedEnquiry.estimateId}
                    </span>
                    {selectedEnquiry.customerEnquiryCount && selectedEnquiry.customerEnquiryCount > 1 ? (
                      <button
                        type="button"
                        onClick={() => openCustomerHistory(selectedEnquiry)}
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
                      >
                        {selectedEnquiry.customerEnquiryCount} Submissions
                      </button>
                    ) : null}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-1 font-sans">
                    {selectedEnquiry.fullName}
                  </h3>
                  {selectedEnquiry.email ? (
                    <p className="text-xs text-slate-500">{selectedEnquiry.email}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition shadow-xs"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{isEditing ? 'Cancel Edit' : 'Edit Enquiry'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEnquiry(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Direct Quick Action Contact CTAs */}
              <div className="p-4 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center gap-3">
                {/* WhatsApp */}
                <a
                  href={`https://wa.me/${(selectedEnquiry.e164PhoneNumber || selectedEnquiry.mobileNumber).replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#25D366] text-[#073516] rounded-lg text-xs font-bold hover:bg-[#20ba5a] transition shadow-xs"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#073516]" />
                  <span>WhatsApp Client</span>
                </a>

                {/* Call */}
                <a
                  href={`tel:${selectedEnquiry.e164PhoneNumber || selectedEnquiry.mobileNumber}`}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition shadow-xs"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call {selectedEnquiry.mobileNumber}</span>
                </a>

                {/* PDF Generation */}
                <a
                  href={`/api/estimates/${selectedEnquiry.estimateId}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-400 text-stone-950 rounded-lg text-xs font-bold hover:bg-amber-300 transition shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>View / Download PDF</span>
                </a>

                {selectedEnquiry.customerEnquiryCount && selectedEnquiry.customerEnquiryCount > 1 ? (
                  <button
                    type="button"
                    onClick={() => openCustomerHistory(selectedEnquiry)}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold hover:bg-indigo-100 transition"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>View Customer History</span>
                  </button>
                ) : null}
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
                {isEditing ? (
                  /* EDIT MODE */
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Customer Full Name
                        </label>
                        <input
                          type="text"
                          value={editFormData.fullName || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                          className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Mobile Number
                        </label>
                        <input
                          type="text"
                          value={editFormData.mobileNumber || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, mobileNumber: e.target.value })}
                          className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Property Type
                        </label>
                        <select
                          value={editFormData.propertyType || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, propertyType: e.target.value as PropertyType })}
                          className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        >
                          <option value="1 BHK">1 BHK</option>
                          <option value="2 BHK">2 BHK</option>
                          <option value="3 BHK">3 BHK</option>
                          <option value="4 BHK+">4 BHK+</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Project Scope
                        </label>
                        <select
                          value={editFormData.projectType || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, projectType: e.target.value as ProjectType })}
                          className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        >
                          <option value="new-space">Designing a new space</option>
                          <option value="whole-renovation">Renovating the whole space</option>
                          <option value="partial-renovation">Renovating part of it</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Finish Level
                        </label>
                        <select
                          value={editFormData.finishLevel || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, finishLevel: e.target.value as FinishLevel })}
                          className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        >
                          <option value="essential">Essential</option>
                          <option value="premium">Premium</option>
                          <option value="luxury">Luxury</option>
                        </select>
                      </div>
                    </div>

                    {/* Recalculate option */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-900">Recalculate Ballpark Estimate</span>
                        <p className="text-[11px] text-slate-500">
                          Update ballpark pricing automatically using current active Firestore pricing configurations
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={recalculateOnSave}
                        onChange={(e) => setRecalculateOnSave(e.target.checked)}
                        className="w-4 h-4 rounded text-indigo-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Lead Status
                        </label>
                        <select
                          value={editFormData.leadStatus || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, leadStatus: e.target.value as LeadStatus })}
                          className="w-full h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        >
                          {LEAD_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Assign To Team Member
                        </label>
                        <input
                          type="text"
                          value={editFormData.assignedTo || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, assignedTo: e.target.value })}
                          placeholder="e.g. Senior Architect"
                          className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Internal Admin Notes
                      </label>
                      <textarea
                        rows={3}
                        value={editFormData.adminNotes || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, adminNotes: e.target.value })}
                        placeholder="Add notes about client conversation, site location, timeline..."
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:border-indigo-600 outline-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition shadow-xs"
                      >
                        Save Changes &amp; Log Audit
                      </button>
                    </div>
                  </div>
                ) : (
                  /* VIEW MODE */
                  <div className="space-y-6">
                    {/* Current Specifications & Pricing */}
                    <div>
                      <h4 className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-2">
                        Project &amp; Estimate Summary
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Category &amp; Service</span>
                          <span className="font-semibold text-slate-900 text-xs">
                            {selectedEnquiry.projectCategory === 'exterior'
                              ? selectedEnquiry.exteriorService === 'customization-rooms'
                                ? 'Architecture: Custom Rooms'
                                : selectedEnquiry.exteriorService === 'construction-cost'
                                ? 'Architecture: Construction'
                                : selectedEnquiry.exteriorService === 'design-cost'
                                ? 'Architecture: Design Only'
                                : `Architecture (${selectedEnquiry.exteriorType || 'Villa'})`
                              : selectedEnquiry.spaceSelectionMode === 'custom' && selectedEnquiry.selectedSpaces
                              ? `Custom (${selectedEnquiry.selectedSpaces.length} Rooms)`
                              : selectedEnquiry.propertyType || 'Standard'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Scope / Package</span>
                          <span className="font-semibold text-slate-900 text-xs capitalize">
                            {selectedEnquiry.projectCategory === 'exterior'
                              ? selectedEnquiry.exteriorPackageTier
                                ? `${selectedEnquiry.exteriorPackageTier} Package`
                                : (selectedEnquiry.exteriorScope || 'Architecture Scope').replace('-', ' ')
                              : (selectedEnquiry.projectType || 'Standard').replace('-', ' ')}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Details / Tier</span>
                          <span className="font-semibold text-slate-900 text-xs capitalize">
                            {selectedEnquiry.exteriorPackageTier || selectedEnquiry.finishLevel || 'Standard'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Ballpark Budget</span>
                          <span className="font-semibold text-xs text-slate-900 font-mono">
                            ₹{formatPriceINR(selectedEnquiry.estimatedMinPrice)} - {formatPriceINR(selectedEnquiry.estimatedMaxPrice)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Historical Preservation: Original Customer-Submitted Answers */}
                    {selectedEnquiry.originalSubmission && (
                      <div className="p-4 bg-slate-50/60 border border-slate-200 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block mb-1">
                          Original Submitted Questionnaire Data (Preserved Snapshot)
                        </span>
                        <p className="text-[11px] text-slate-400 mb-2">
                          Submitted on {new Date(selectedEnquiry.createdAt).toLocaleString()}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-400">Original Space:</span>{' '}
                            <strong className="text-slate-800">{selectedEnquiry.originalSubmission.propertyType || 'Standard'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400">Original Scope:</span>{' '}
                            <strong className="text-slate-800">{selectedEnquiry.originalSubmission.projectType || 'Scope'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400">Original Finish:</span>{' '}
                            <strong className="text-slate-800 capitalize">{selectedEnquiry.originalSubmission.finishLevel}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400">Original Min/Max:</span>{' '}
                            <strong className="text-slate-800 font-mono">
                              ₹{formatPriceINR(selectedEnquiry.originalSubmission.estimatedMinPrice)} -{' '}
                              {formatPriceINR(selectedEnquiry.originalSubmission.estimatedMaxPrice)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Internal Notes & Assignment */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block mb-2">
                          Lead Tracking &amp; Assignment
                        </span>
                        <div className="space-y-1.5">
                          <div>
                            <span className="text-slate-400">Lead Status:</span>{' '}
                            <span className="font-semibold text-slate-900">{selectedEnquiry.leadStatus}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Assigned To:</span>{' '}
                            <span className="font-medium text-slate-900">
                              {selectedEnquiry.assignedTo || 'Unassigned'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">Source:</span>{' '}
                            <span className="text-slate-600">{selectedEnquiry.source}</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block mb-2">
                          Internal Studio Notes
                        </span>
                        <p className="text-xs text-slate-600 leading-relaxed italic">
                          {selectedEnquiry.adminNotes || 'No notes added yet. Click "Edit Enquiry" to record notes.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Customer History Modal (Multi-Enquiry Relationship) */}
        {customerHistoryContact && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans">
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Repeat Customer History
                    </span>
                    <span className="text-xs text-slate-400">
                      {customerHistoryList.length} total submission{customerHistoryList.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    {customerHistoryContact.name} ({customerHistoryContact.phone})
                  </h3>
                  {customerHistoryContact.email ? (
                    <p className="text-xs text-slate-500">{customerHistoryContact.email}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setCustomerHistoryContact(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 text-xs flex-1">
                {historyLoading ? (
                  <div className="py-16 flex flex-col items-center justify-center text-slate-400 space-y-2">
                    <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                    <span>Loading customer submissions...</span>
                  </div>
                ) : customerHistoryList.length === 0 ? (
                  <p className="text-slate-500 text-center py-8">No other enquiries found for this contact.</p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-[11px] text-slate-500">
                      All independent enquiries submitted by this client. Each enquiry retains its own status, pricing snapshot, and notes.
                    </p>
                    {customerHistoryList.map((item, idx) => (
                      <div
                        key={item.estimateId}
                        className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-xl hover:border-slate-300 transition space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 font-mono">#{idx + 1}</span>
                            <span className="text-slate-500 text-[11px] font-mono">{item.estimateId}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                item.leadStatus === 'New'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : item.leadStatus === 'Converted'
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                              }`}
                            >
                              {item.leadStatus}
                            </span>
                          </div>
                          <span className="text-slate-400 text-[11px]">
                            {new Date(item.createdAt).toLocaleString()}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                          <div>
                            <span className="text-slate-400 block">Category:</span>
                            <span className="font-semibold text-slate-800 capitalize">
                              {item.projectCategory === 'exterior' ? 'Architecture' : item.projectCategory}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Scope / Space:</span>
                            <span className="font-semibold text-slate-800">
                              {item.projectCategory === 'exterior'
                                ? item.exteriorScope || item.exteriorType
                                : item.spaceSelectionMode === 'custom'
                                ? `Custom (${item.selectedSpaces?.length || 0} Rooms)`
                                : item.propertyType || item.projectType}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Finish:</span>
                            <span className="font-semibold text-slate-800 capitalize">{item.finishLevel}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Ballpark Range:</span>
                            <span className="font-semibold text-slate-900 font-mono">
                              ₹{formatPriceINR(item.estimatedMinPrice)} - {formatPriceINR(item.estimatedMaxPrice)}
                            </span>
                          </div>
                        </div>

                        {item.adminNotes ? (
                          <div className="pt-1.5 border-t border-slate-200/60 text-[11px] text-slate-600 italic">
                            Notes: {item.adminNotes}
                          </div>
                        ) : null}

                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEnquiry(item)
                              setCustomerHistoryContact(null)
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-500" />
                            <span>Inspect This Enquiry</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Bulk Delete Selected Confirmation Modal */}
        {bulkDialog === 'soft_delete' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-rose-700 flex items-center gap-2">
                  <Trash2 className="w-4 h-4" />
                  <span>Confirm Bulk Delete ({selectedIds.length} enquiries)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setBulkDialog(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-amber-900 space-y-1">
                <p className="font-semibold">Customer & Super Admin CRM Protection Notice:</p>
                <p>
                  Selected enquiries will be moved to Trash (soft-deleted) and excluded from active lists and active Super Admin CRM opportunities. Customer profiles, sibling enquiries under the same mobile number, CRM history, and audit logs remain preserved.
                </p>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                {selectedIds.map((id) => {
                  const info = selectedItemsMap[id]
                  return (
                    <div key={id} className="flex items-center justify-between text-[11px] text-slate-700">
                      <span className="font-medium truncate">{info?.fullName || 'Enquiry'}</span>
                      <span className="font-mono text-slate-500">{id}</span>
                    </div>
                  )
                })}
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Deletion Reason (optional)
                </label>
                <input
                  type="text"
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  placeholder="Duplicate submissions, test records, spam..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <label className="flex items-start gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkAckChecked}
                  onChange={(e) => setBulkAckChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I acknowledge deleting these <strong>{selectedIds.length}</strong> selected enquiry(ies) to Trash.
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setBulkDialog(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkBusy || !bulkAckChecked}
                  onClick={() => executeBulkOperation('soft_delete')}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {bulkBusy ? 'Moving to Trash...' : `Delete ${selectedIds.length} Selected`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bulk Delete All Filtered Confirmation Modal */}
        {bulkDialog === 'soft_delete_filtered' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white border border-rose-200 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl text-xs">
              <h3 className="text-base font-bold text-rose-700">
                Confirm Delete All Filtered ({totalCount} matching enquiries)
              </h3>
              <p className="text-slate-600">
                This action applies across <strong>all pages</strong> matching your active search/filter criteria ({totalCount} total enquiries), not only the current page.
              </p>
              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Deletion Reason (optional)
                </label>
                <input
                  type="text"
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  placeholder="Reason for clearing filtered enquiries..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <label className="flex items-start gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkAckChecked}
                  onChange={(e) => setBulkAckChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I confirm moving all <strong>{totalCount}</strong> matching active enquiries to Trash.
                </span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkDialog(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkBusy || !bulkAckChecked}
                  onClick={() => executeBulkOperation('soft_delete_filtered')}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {bulkBusy ? 'Processing...' : `Delete All ${totalCount} Matching`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Permanent Delete Confirmation Modal (Trash Only / Super Admin Only) */}
        {bulkDialog === 'permanent_delete' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white border border-rose-300 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl text-xs">
              <h3 className="text-base font-bold text-rose-800">
                Permanently Delete {selectedIds.length} Archived Enquiry(ies)
              </h3>
              <p className="text-rose-700">
                Permanent deletion removes the estimate document from Firestore permanently and cannot be undone. Customer records, audit history, and other sibling enquiries remain preserved.
              </p>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Type <code className="px-1.5 py-0.5 rounded bg-slate-100">DELETE PERMANENTLY</code> to confirm
                </label>
                <input
                  type="text"
                  value={permanentConfirmText}
                  onChange={(e) => setPermanentConfirmText(e.target.value)}
                  placeholder="DELETE PERMANENTLY"
                  className="w-full px-3 py-2 rounded-lg border border-rose-300 font-mono"
                />
              </div>
              <label className="flex items-start gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkAckChecked}
                  onChange={(e) => setBulkAckChecked(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I understand permanent deletion cannot be reversed.
                </span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkDialog(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    bulkBusy ||
                    !bulkAckChecked ||
                    permanentConfirmText !== 'DELETE PERMANENTLY'
                  }
                  onClick={() => executeBulkOperation('permanent_delete')}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {bulkBusy ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
