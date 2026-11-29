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
import { getAdminIdToken } from '@/lib/auth/client'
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
  const [showDeleted, setShowDeleted] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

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
        includeDeleted: showDeleted.toString(),
      })

      const res = await fetch(`/api/admin/enquiries?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (data.success && data.data) {
        setEnquiries(data.data.enquiries)
        setTotalPages(data.data.pagination.totalPages)
        setTotalCount(data.data.pagination.total)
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
  }, [page, search, statusFilter, propertyFilter, finishFilter, sort, showDeleted])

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
        includeDeleted: showDeleted.toString(),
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

  function toggleSelectAll() {
    if (selectedIds.length === enquiries.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(enquiries.map((e) => e.estimateId))
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  return (
    <AdminLayout
      title="Customer Enquiries"
      subtitle="Complete database of estimator submissions, lead tracking and client communication"
    >
      <div className="space-y-6">
        {/* Controls Bar */}
        <div className="bg-white border border-[#e5e2da] p-4 rounded-lg shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#a49d8e] absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search by customer name, phone or country..."
                className="w-full h-10 pl-10 pr-4 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs text-[#242821] focus:outline-none focus:ring-1 focus:ring-[#9b805e]"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                className="btn-admin-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded text-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export to CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fetchEnquiries()
                  toast.info('Enquiries list refreshed')
                }}
                className="btn-admin-secondary p-2 rounded transition"
                title="Refresh table"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Row */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#e5e2da] text-xs">
            <div className="flex items-center gap-1.5 text-[#77786e]">
              <Filter className="w-3.5 h-3.5 text-[#8b7659]" />
              <span className="font-semibold uppercase tracking-wider text-[10px]">Filter by:</span>
            </div>

            {/* Lead Status */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="h-8 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs text-[#242821] focus:outline-none"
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
              className="h-8 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs text-[#242821] focus:outline-none"
            >
              <option value="">All Spaces</option>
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
              className="h-8 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs text-[#242821] focus:outline-none"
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
              className="h-8 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs text-[#242821] focus:outline-none ml-auto"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="budget_high">Budget: High to Low</option>
              <option value="budget_low">Budget: Low to High</option>
            </select>

            {/* Include Soft-Deleted */}
            <label className="flex items-center gap-1.5 text-[#57594f] cursor-pointer">
              <input
                type="checkbox"
                checked={showDeleted}
                onChange={(e) => setShowDeleted(e.target.checked)}
                className="rounded border-[#e5e2da] text-[#343a30]"
              />
              <span>Show Archived</span>
            </label>
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-white border border-[#e5e2da] rounded-lg shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-[#77786e] space-y-3">
              <div className="w-6 h-6 border-2 border-[#343a30] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs uppercase tracking-wider">Fetching enquiries...</span>
            </div>
          ) : error ? (
            <div className="p-8 text-center text-xs text-rose-700 bg-rose-50 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : enquiries.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#88877d] space-y-2">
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
                  className="text-[#8b7659] underline font-medium"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fbfaf7] text-[#77786e] uppercase tracking-wider border-b border-[#e5e2da]">
                    <tr>
                      <th className="py-3 px-4 w-10">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === enquiries.length && enquiries.length > 0}
                          onChange={toggleSelectAll}
                        />
                      </th>
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Contact Phone</th>
                      <th className="py-3 px-4">Space</th>
                      <th className="py-3 px-4">Scope</th>
                      <th className="py-3 px-4">Finish</th>
                      <th className="py-3 px-4">Ballpark Range</th>
                      <th className="py-3 px-4">Lead Status</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f7f5f0]">
                    {enquiries.map((enquiry) => (
                      <tr
                        key={enquiry.estimateId}
                        className={`hover:bg-[#fbfaf7] transition ${
                          enquiry.isDeleted ? 'bg-rose-50/40 opacity-75' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(enquiry.estimateId)}
                            onChange={() => toggleSelectOne(enquiry.estimateId)}
                          />
                        </td>
                        <td className="py-3 px-4 font-medium text-[#242821]">
                          <button
                            type="button"
                            onClick={() => openDetail(enquiry)}
                            className="hover:text-[#8b7659] hover:underline text-left"
                          >
                            {enquiry.fullName}
                          </button>
                          {enquiry.isDeleted && (
                            <span className="ml-2 px-1.5 py-0.5 bg-rose-100 text-rose-800 text-[9px] rounded uppercase font-semibold">
                              Archived
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#57594f]">
                          <div className="flex items-center gap-1.5">
                            <span>{enquiry.country}</span>
                            <span className="font-mono text-[11px] text-[#242821]">
                              {enquiry.e164PhoneNumber || enquiry.mobileNumber}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#57594f]">
                          {enquiry.projectCategory === 'exterior'
                            ? 'Exterior'
                            : enquiry.spaceSelectionMode === 'custom' && enquiry.selectedSpaces
                            ? `Custom (${enquiry.selectedSpaces.length})`
                            : enquiry.propertyType || 'Standard'}
                        </td>
                        <td className="py-3 px-4 text-[#57594f] truncate max-w-[120px]">
                          {enquiry.projectCategory === 'exterior'
                            ? enquiry.exteriorScope || enquiry.exteriorType || 'Exterior'
                            : enquiry.projectType === 'new-space'
                            ? 'New Space'
                            : enquiry.projectType === 'whole-renovation'
                            ? 'Whole Renovation'
                            : enquiry.projectType === 'partial-renovation'
                            ? 'Partial Renovation'
                            : 'Standard'}
                        </td>
                        <td className="py-3 px-4 capitalize text-[#57594f]">{enquiry.finishLevel}</td>
                        <td className="py-3 px-4 font-medium text-[#242821]">
                          {enquiry.pricingConfigured ? (
                            `₹${formatPriceINR(enquiry.estimatedMinPrice)} - ${formatPriceINR(enquiry.estimatedMaxPrice)}`
                          ) : (
                            <span className="text-[#a49d8e] italic">Pending Curation</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                              enquiry.leadStatus === 'New'
                                ? 'bg-emerald-100 text-emerald-800'
                                : enquiry.leadStatus === 'Converted'
                                ? 'bg-blue-100 text-blue-800'
                                : enquiry.leadStatus === 'Closed' || enquiry.leadStatus === 'Not Interested'
                                ? 'bg-gray-100 text-gray-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {enquiry.leadStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#88877d] whitespace-nowrap">
                          {new Date(enquiry.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetail(enquiry)}
                            className="btn-admin-secondary p-1.5 rounded transition"
                            title="View details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {enquiry.isDeleted ? (
                            <button
                              type="button"
                              onClick={() => handleToggleDelete(enquiry)}
                              className="btn-admin-success p-1.5 rounded transition"
                              title="Restore archived enquiry"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleDelete(enquiry)}
                              className="btn-admin-danger p-1.5 rounded transition"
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
              <div className="p-4 border-t border-[#dcd7cb] flex items-center justify-between text-xs text-[#1f231d] font-bold">
                <span>
                  Showing {enquiries.length} of {totalCount} enquiries
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-admin-secondary p-1.5 rounded disabled:opacity-40 transition"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-bold px-1">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="btn-admin-secondary p-1.5 rounded disabled:opacity-40 transition"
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white border border-[#e5e2da] rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95">
              {/* Modal Header */}
              <div className="p-5 border-b border-[#e5e2da] flex items-center justify-between bg-[#fbfaf7]">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#8b7659] font-semibold">
                    Enquiry ID: {selectedEnquiry.estimateId}
                  </span>
                  <h3 className="text-base font-serif font-normal text-[#242821] mt-0.5">
                    {selectedEnquiry.fullName}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing((prev) => !prev)}
                    className="btn-admin-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{isEditing ? 'Cancel Edit' : 'Edit Enquiry'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEnquiry(null)}
                    className="p-1.5 text-[#88877d] hover:text-[#242821]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Direct Quick Action Contact CTAs */}
              <div className="p-4 bg-[#f7f5f0] border-b border-[#e5e2da] flex flex-wrap items-center gap-3">
                {/* WhatsApp (Accessible WCAG AA 8.3:1) */}
                <a
                  href={`https://wa.me/${(selectedEnquiry.e164PhoneNumber || selectedEnquiry.mobileNumber).replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-whatsapp-accessible inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#25D366] text-[#073516] rounded text-xs font-bold hover:bg-[#20ba5a] hover:text-[#03210d] transition shadow-sm"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#073516]" />
                  <span>WhatsApp Client</span>
                </a>

                {/* Call */}
                <a
                  href={`tel:${selectedEnquiry.e164PhoneNumber || selectedEnquiry.mobileNumber}`}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#343a30] text-white rounded text-xs font-medium hover:bg-[#242821] transition shadow-sm"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call {selectedEnquiry.mobileNumber}</span>
                </a>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
                {isEditing ? (
                  /* EDIT MODE */
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Customer Full Name
                        </label>
                        <input
                          type="text"
                          value={editFormData.fullName || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                          className="w-full h-9 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Mobile Number
                        </label>
                        <input
                          type="text"
                          value={editFormData.mobileNumber || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, mobileNumber: e.target.value })}
                          className="w-full h-9 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Property Type
                        </label>
                        <select
                          value={editFormData.propertyType || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, propertyType: e.target.value as PropertyType })}
                          className="w-full h-9 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        >
                          <option value="1 BHK">1 BHK</option>
                          <option value="2 BHK">2 BHK</option>
                          <option value="3 BHK">3 BHK</option>
                          <option value="4 BHK+">4 BHK+</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Project Scope
                        </label>
                        <select
                          value={editFormData.projectType || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, projectType: e.target.value as ProjectType })}
                          className="w-full h-9 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        >
                          <option value="new-space">Designing a new space</option>
                          <option value="whole-renovation">Renovating the whole space</option>
                          <option value="partial-renovation">Renovating part of it</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Finish Level
                        </label>
                        <select
                          value={editFormData.finishLevel || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, finishLevel: e.target.value as FinishLevel })}
                          className="w-full h-9 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        >
                          <option value="essential">Essential</option>
                          <option value="premium">Premium</option>
                          <option value="luxury">Luxury</option>
                        </select>
                      </div>
                    </div>

                    {/* Recalculate option */}
                    <div className="p-3 bg-[#f7f5f0] border border-[#e5e2da] rounded flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-[#242821]">Recalculate Ballpark Estimate</span>
                        <p className="text-[11px] text-[#77786e]">
                          Update ballpark pricing automatically using current active Firestore pricing configurations
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={recalculateOnSave}
                        onChange={(e) => setRecalculateOnSave(e.target.checked)}
                        className="w-4 h-4 text-[#343a30]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Lead Status
                        </label>
                        <select
                          value={editFormData.leadStatus || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, leadStatus: e.target.value as LeadStatus })}
                          className="w-full h-9 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        >
                          {LEAD_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                          Assign To Team Member
                        </label>
                        <input
                          type="text"
                          value={editFormData.assignedTo || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, assignedTo: e.target.value })}
                          placeholder="e.g. Senior Architect"
                          className="w-full h-9 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">
                        Internal Admin Notes
                      </label>
                      <textarea
                        rows={3}
                        value={editFormData.adminNotes || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, adminNotes: e.target.value })}
                        placeholder="Add notes about client conversation, site location, timeline..."
                        className="w-full p-3 bg-[#fbfaf7] border border-[#e5e2da] rounded text-xs"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="btn-admin-secondary px-4 py-2 rounded text-xs font-semibold transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        className="btn-admin-primary px-4 py-2 rounded text-xs font-semibold transition"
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
                      <h4 className="text-[10px] uppercase tracking-wider font-semibold text-[#88877d] mb-3">
                        Project &amp; Estimate Summary
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-[#fbfaf7] border border-[#e5e2da] rounded-lg">
                        <div>
                          <span className="text-[#88877d] block text-[10px]">Category & Space</span>
                          <span className="font-semibold text-[#242821] text-sm">
                            {selectedEnquiry.projectCategory === 'exterior'
                              ? `Exterior (${selectedEnquiry.exteriorType || 'Villa'})`
                              : selectedEnquiry.spaceSelectionMode === 'custom' && selectedEnquiry.selectedSpaces
                              ? `Custom (${selectedEnquiry.selectedSpaces.length} Rooms)`
                              : selectedEnquiry.propertyType || 'Standard'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#88877d] block text-[10px]">Project Scope</span>
                          <span className="font-semibold text-[#242821] text-sm capitalize">
                            {selectedEnquiry.projectCategory === 'exterior'
                              ? (selectedEnquiry.exteriorScope || 'Exterior Scope').replace('-', ' ')
                              : (selectedEnquiry.projectType || 'Standard').replace('-', ' ')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#88877d] block text-[10px]">Finish Level</span>
                          <span className="font-semibold text-[#242821] text-sm capitalize">
                            {selectedEnquiry.finishLevel}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#88877d] block text-[10px]">Ballpark Budget</span>
                          <span className="font-serif font-normal text-sm text-[#242821]">
                            ₹{formatPriceINR(selectedEnquiry.estimatedMinPrice)} - {formatPriceINR(selectedEnquiry.estimatedMaxPrice)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Historical Preservation: Original Customer-Submitted Answers */}
                    {selectedEnquiry.originalSubmission && (
                      <div className="p-4 bg-[#f7f5f0] border border-[#e5e2da] rounded-lg">
                        <span className="text-[10px] uppercase tracking-widest text-[#8b7659] font-semibold block mb-1">
                          Original Submitted Questionnaire Data (Preserved)
                        </span>
                        <p className="text-[11px] text-[#77786e] mb-2">
                          Client submitted on {new Date(selectedEnquiry.createdAt).toLocaleString()}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <span className="text-[#88877d]">Original Space:</span>{' '}
                            <strong>{selectedEnquiry.originalSubmission.propertyType}</strong>
                          </div>
                          <div>
                            <span className="text-[#88877d]">Original Scope:</span>{' '}
                            <strong>{selectedEnquiry.originalSubmission.projectType}</strong>
                          </div>
                          <div>
                            <span className="text-[#88877d]">Original Finish:</span>{' '}
                            <strong>{selectedEnquiry.originalSubmission.finishLevel}</strong>
                          </div>
                          <div>
                            <span className="text-[#88877d]">Original Min/Max:</span>{' '}
                            <strong>
                              ₹{formatPriceINR(selectedEnquiry.originalSubmission.estimatedMinPrice)} -{' '}
                              {formatPriceINR(selectedEnquiry.originalSubmission.estimatedMaxPrice)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Internal Notes & Assignment */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 bg-[#fbfaf7] border border-[#e5e2da] rounded-lg">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#88877d] block mb-2">
                          Lead Tracking &amp; Assignment
                        </span>
                        <div className="space-y-1.5">
                          <div>
                            <span className="text-[#88877d]">Lead Status:</span>{' '}
                            <span className="font-semibold text-[#242821]">{selectedEnquiry.leadStatus}</span>
                          </div>
                          <div>
                            <span className="text-[#88877d]">Assigned To:</span>{' '}
                            <span className="font-medium text-[#242821]">
                              {selectedEnquiry.assignedTo || 'Unassigned'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#88877d]">Source:</span>{' '}
                            <span className="text-[#57594f]">{selectedEnquiry.source}</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 bg-[#fbfaf7] border border-[#e5e2da] rounded-lg">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[#88877d] block mb-2">
                          Internal Studio Notes
                        </span>
                        <p className="text-xs text-[#57594f] leading-relaxed italic">
                          {selectedEnquiry.adminNotes || 'No notes added yet. Click "Edit Enquiry" to add notes.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
