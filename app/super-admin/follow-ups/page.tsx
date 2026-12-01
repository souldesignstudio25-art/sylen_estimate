'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarClock, CheckCircle2, Clock, RefreshCw } from 'lucide-react'
import { SuperAdminLayout } from '@/components/super-admin/super-admin-layout'
import { superAdminFetch, useSuperAdminAuth } from '@/lib/super-admin/auth-client'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { toast } from '@/lib/notifications/toast'
import type { FollowUpTaskRecord } from '@/types/super-admin'

const SCOPES = [
  { id: 'all', label: 'All Tasks' },
  { id: 'today', label: 'Due Today' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'mine', label: 'Assigned to Me' },
  { id: 'completed', label: 'Completed' },
] as const

export default function SuperAdminFollowUpsPage() {
  const { profile } = useSuperAdminAuth()
  const [scope, setScope] = useState<string>('all')
  const [tasks, setTasks] = useState<FollowUpTaskRecord[]>([])
  const [loading, setLoading] = useState(true)

  const loadTasks = useCallback(async () => {
    setLoading(true)
    try {
      const res = await superAdminFetch(`/api/super-admin/follow-ups?scope=${scope}`)
      const json = await res.json()
      if (res.ok && json.success) {
        setTasks(json.data || [])
      } else {
        toast.error(json.error || 'Failed to load follow-up tasks.')
      }
    } finally {
      setLoading(false)
    }
  }, [scope])

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  async function markComplete(taskId: string) {
    const res = await superAdminFetch(`/api/super-admin/follow-ups/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Completed' }),
    })
    const json = await res.json()
    if (res.ok && json.success) {
      toast.success('Follow-up marked complete')
      loadTasks()
    } else {
      toast.error(json.error || 'Unable to complete task.')
    }
  }

  const canWrite = profile ? hasSuperAdminPermission(profile.role, 'followups:write') : false

  return (
    <SuperAdminLayout
      title="Follow-ups & Tasks"
      subtitle="Actionable customer reminders, SLA tracking, and completion logs"
      requiredPermission="followups:read"
      headerActions={
        <button
          type="button"
          onClick={loadTasks}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SCOPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setScope(s.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                scope === s.id
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading tasks...</div>
          ) : tasks.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <CalendarClock className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">No tasks in this view</p>
              <p className="text-xs text-slate-500">
                Schedule follow-up reminders directly inside any lead dossier under Lead CRM.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {tasks.map((task) => {
                const overdue =
                  task.status === 'Pending' && new Date(task.dueAt).getTime() < Date.now()
                return (
                  <div
                    key={task.taskId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-800/20"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-semibold ${
                            task.status === 'Completed'
                              ? 'line-through text-slate-500'
                              : 'text-white'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                          {task.channel}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            task.priority === 'High'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {task.priority}
                        </span>
                        {overdue && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600/20 text-rose-300 text-[10px] font-semibold">
                            <Clock className="w-3 h-3" /> Overdue
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-400">
                        Lead:{' '}
                        <Link
                          href={`/super-admin/leads/${task.estimateId}`}
                          className="text-amber-300 hover:underline no-underline"
                        >
                          {task.customerName}
                        </Link>{' '}
                        • Assigned to {task.assignedToName} • Due{' '}
                        {new Date(task.dueAt).toLocaleString('en-IN')}
                      </p>
                    </div>

                    {task.status === 'Pending' && canWrite && (
                      <button
                        type="button"
                        onClick={() => markComplete(task.taskId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 font-medium cursor-pointer shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Complete</span>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </SuperAdminLayout>
  )
}
