'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { ShieldCheck, Plus, Trash2, CheckCircle2, XCircle, AlertCircle, RefreshCw, X, User } from 'lucide-react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { getAdminIdToken, useAdminAuth } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'
import type { AdminRole, AdminUser } from '@/types'

export default function AdminUsersPage() {
  const { adminProfile } = useAdminAuth()
  const [admins, setAdmins] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'Admin' as AdminRole,
  })

  const fetchAdmins = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const token = await getAdminIdToken()
      if (!token) return

      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const payload = await res.json()
      if (payload.success && payload.data) {
        setAdmins(payload.data)
      } else {
        setError(payload.error || 'Failed to load administrators.')
      }
    } catch (err) {
      console.error(err)
      setError('An error occurred while fetching administrators.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAdmins()
  }, [fetchAdmins])

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault()
    const toastId = toast.loading('Creating administrator account...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create administrator.')

      setIsModalOpen(false)
      setFormData({ fullName: '', email: '', password: '', role: 'Admin' })
      toast.dismiss(toastId)
      toast.success('Administrator Created', {
        description: `Account for ${formData.fullName} (${formData.email}) created successfully.`,
      })
      fetchAdmins()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Creation failed.'
      toast.dismiss(toastId)
      toast.error('Creation Failed', { description: msg })
    }
  }

  async function handleToggleStatus(admin: AdminUser) {
    if (admin.uid === adminProfile?.uid) {
      toast.warning('Permission Denied', {
        description: 'You cannot deactivate your own administrative account.',
      })
      return
    }

    const newStatus = !admin.isActive
    const toastId = toast.loading(newStatus ? 'Activating account...' : 'Deactivating account...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/users/${admin.uid}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: newStatus }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed.')
      toast.dismiss(toastId)
      toast.success('Account Status Updated', {
        description: `${admin.fullName} marked as ${newStatus ? 'Active' : 'Deactivated'}.`,
      })
      fetchAdmins()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Update failed.'
      toast.dismiss(toastId)
      toast.error('Update Failed', { description: msg })
    }
  }

  async function handleDelete(admin: AdminUser) {
    if (admin.uid === adminProfile?.uid) {
      toast.warning('Permission Denied', {
        description: 'You cannot delete your own administrative account.',
      })
      return
    }
    if (!confirm(`Permanently remove administrator access for ${admin.fullName} (${admin.email})?`)) return

    const toastId = toast.loading('Removing administrator account...')
    try {
      const token = await getAdminIdToken()
      const res = await fetch(`/api/admin/users/${admin.uid}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed.')
      toast.dismiss(toastId)
      toast.success('Administrator Removed', {
        description: `Access revoked for ${admin.fullName}.`,
      })
      fetchAdmins()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed.'
      toast.dismiss(toastId)
      toast.error('Deletion Failed', { description: msg })
    }
  }

  return (
    <AdminLayout
      title="Admin User Management"
      subtitle="Manage team members, RBAC authorization roles and administrative access"
    >
      <div className="space-y-6">
        {/* Controls */}
        <div className="bg-white border border-[#e5e2da] p-4 rounded-lg shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-[#57594f]">
            <ShieldCheck className="w-4 h-4 text-[#8b7659]" />
            <span>Role-Based Access Control: Super Admin, Admin, Manager</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="btn-admin-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Administrator</span>
            </button>
            <button
              type="button"
              onClick={() => {
                fetchAdmins()
                toast.info('Administrator list refreshed')
              }}
              className="btn-admin-secondary p-2 rounded transition"
              title="Refresh administrator list"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Admins Table */}
        <div className="bg-white border border-[#e5e2da] rounded-lg shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-[#77786e] space-y-3">
              <div className="w-6 h-6 border-2 border-[#343a30] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs uppercase tracking-wider">Loading team accounts...</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-xs text-rose-700 bg-rose-50 flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fbfaf7] text-[#77786e] uppercase tracking-wider border-b border-[#e5e2da]">
                  <tr>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Created Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f7f5f0]">
                  {admins.map((adm) => (
                    <tr key={adm.uid} className="hover:bg-[#fbfaf7] transition">
                      <td className="py-3 px-4 font-medium text-[#242821] flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-[#a49d8e]" />
                        <span>{adm.fullName}</span>
                        {adm.uid === adminProfile?.uid && (
                          <span className="text-[10px] text-[#8b7659] font-normal">(You)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#57594f]">{adm.email}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#f1efe8] text-[#343a30]">
                          {adm.role}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {adm.isActive ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-800 bg-rose-100 px-2 py-0.5 rounded">
                            <XCircle className="w-3 h-3" /> Deactivated
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#88877d]">
                        {new Date(adm.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {adm.uid !== adminProfile?.uid && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(adm)}
                              className="btn-admin-secondary px-2.5 py-1 rounded text-xs font-semibold transition"
                            >
                              {adm.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(adm)}
                              className="btn-admin-danger p-1.5 rounded transition inline-flex items-center justify-center align-middle"
                              title="Delete administrator"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white border border-[#e5e2da] rounded-lg shadow-xl w-full max-w-md p-6 animate-in fade-in-50 zoom-in-95">
              <div className="flex items-center justify-between pb-4 border-b border-[#e5e2da] mb-4">
                <h3 className="font-serif text-base font-normal text-[#242821]">Create Administrator Account</h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 text-[#88877d] hover:text-[#242821]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateAdmin} className="space-y-4 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="Associate Architect"
                    className="w-full h-9 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="teammate@sdesign.co.in"
                    className="w-full h-9 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="At least 6 characters"
                    className="w-full h-9 px-3 bg-[#fbfaf7] border border-[#e5e2da] rounded"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-semibold text-[#77786e] mb-1">Role</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as AdminRole })}
                    className="w-full h-9 px-2 bg-[#fbfaf7] border border-[#e5e2da] rounded"
                  >
                    <option value="Admin">Admin (Enquiries, Pricing, Settings)</option>
                    <option value="Manager">Manager (View &amp; Manage Enquiries)</option>
                    <option value="Super Admin">Super Admin (Full System Access)</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-[#e5e2da]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="btn-admin-secondary px-4 py-2 rounded text-xs font-semibold transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-admin-primary px-4 py-2 rounded text-xs font-semibold transition shadow-sm"
                  >
                    Create Account
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
