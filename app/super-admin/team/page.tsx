'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, UserPlus, RefreshCw } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import {
  getRoleBadgeTone,
  hasSuperAdminPermission,
  SUPER_ADMIN_ROLES,
} from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { SuperAdminRole, SuperAdminUser } from '@/types/super-admin'

export default function SuperAdminTeamPage() {
  const { profile } = useSuperAdminAuth()
  const [members, setMembers] = useState<SuperAdminUser[]>([])
  const [loading, setLoading] = useState(true)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<SuperAdminRole>('Sales Executive')
  const [creating, setCreating] = useState(false)

  const loadTeam = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch('/api/super-admin/team')
      const json = await res.json()
      if (res.ok && json.success) {
        setMembers(json.data || [])
      } else {
        toast.error(json.error || 'Failed to load team list.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTeam()
  }, [loadTeam])

  async function handleCreateMember(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await superAdminFetch('/api/super-admin/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password, role }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.error || 'Failed to create team member.')
        return
      }
      toast.success('Team member provisioned')
      setFullName('')
      setEmail('')
      setPassword('')
      loadTeam()
    } finally {
      setCreating(false)
    }
  }

  async function handleUpdateMember(uid: string, patch: Partial<SuperAdminUser>) {
    const res = await superAdminFetch(`/api/super-admin/team/${uid}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const json = await res.json()
    if (!res.ok || !json.success) {
      toast.error(json.error || 'Failed to update member.')
      return
    }
    toast.success('Permissions updated')
    loadTeam()
  }

  const canManage = profile
    ? hasSuperAdminPermission(profile.role, 'team:manage') && profile.role === 'Super Admin'
    : false

  return (
    <SuperAdminLayout
      title="Team & Permissions"
      subtitle="Role-based Super Admin access control isolated from normal Admin accounts"
      requiredPermission="team:read"
      headerActions={
        <button
          type="button"
          onClick={loadTeam}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4">
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Platform Users ({members.length})
              </h2>
            </div>

            {loading ? (
              <div className="p-10 text-center text-xs text-slate-400">Loading team...</div>
            ) : (
              <div className="divide-y divide-slate-800/80 text-xs">
                {members.map((m) => {
                  const isSelf = m.uid === profile?.uid
                  return (
                    <div
                      key={m.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {m.fullName} {isSelf && <span className="text-amber-400">(You)</span>}
                        </p>
                        <p className="text-[11px] text-slate-400">{m.email}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Last login:{' '}
                          {m.lastLoginAt
                            ? new Date(m.lastLoginAt).toLocaleString('en-IN')
                            : 'Never'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canManage && !isSelf ? (
                          <>
                            <select
                              value={m.role}
                              onChange={(e) =>
                                handleUpdateMember(m.uid, {
                                  role: e.target.value as SuperAdminRole,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                            >
                              {SUPER_ADMIN_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateMember(m.uid, { isActive: !m.isActive })
                              }
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                m.isActive
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              }`}
                            >
                              {m.isActive ? 'Active' : 'Disabled'}
                            </button>
                          </>
                        ) : (
                          <span
                            className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${getRoleBadgeTone(
                              m.role
                            )}`}
                          >
                            {m.role} {m.isActive ? '' : '(Disabled)'}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {canManage ? (
            <form
              onSubmit={handleCreateMember}
              className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-400" />
                <span>Add Executive / Sales Member</span>
              </h3>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
              <input
                type="password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Initial Password (10+ chars, upper/lower/num)"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as SuperAdminRole)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white"
              >
                {SUPER_ADMIN_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={creating}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer disabled:opacity-50"
              >
                {creating ? 'Creating Account...' : 'Create Team Account'}
              </button>
            </form>
          ) : (
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 text-xs text-slate-400 space-y-2">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
              <p className="font-semibold text-white">View-Only Team Directory</p>
              <p>Only an owner Super Admin can provision, promote, or disable platform accounts.</p>
            </div>
          )}
        </div>
      </div>
    </SuperAdminLayout>
  )
}
