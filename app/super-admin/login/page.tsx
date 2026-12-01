'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Crown, Lock, Mail, UserCheck, AlertCircle, LoaderCircle, ShieldCheck, ArrowRight } from 'lucide-react'
import {
  bootstrapFirstSuperAdmin,
  loginSuperAdminWithEmail,
  useSuperAdminAuth,
} from '@/lib/super-admin/auth-client'
import { toast } from '@/lib/notifications/toast'

interface BootstrapStatus {
  eligible: boolean
  secretConfigured: boolean
  firebaseConfigured: boolean
  hasSuperAdmin: boolean
}

export default function SuperAdminLoginPage() {
  const router = useRouter()
  const { profile, loading: authLoading } = useSuperAdminAuth()

  const [mode, setMode] = useState<'login' | 'bootstrap'>('login')
  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [bootstrapSecret, setBootstrapSecret] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!authLoading && profile) {
      router.replace('/super-admin')
    }
  }, [authLoading, profile, router])

  useEffect(() => {
    let active = true
    fetch('/api/super-admin/auth/bootstrap')
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.success) return
        const data = json.data as BootstrapStatus
        setBootstrapStatus(data)
        if (!data.hasSuperAdmin && data.eligible) {
          setMode('bootstrap')
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStatusLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const toastId = toast.loading('Authenticating Super Admin session...')
    try {
      const user = await loginSuperAdminWithEmail(email, password)
      toast.dismiss(toastId)
      toast.success('Welcome back', {
        description: `Signed in as ${user.fullName} (${user.role}).`,
      })
      router.replace('/super-admin')
    } catch (err) {
      toast.dismiss(toastId)
      const message = err instanceof Error ? err.message : 'Authentication failed.'
      setError(message)
      toast.error('Access Denied', { description: message })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleBootstrapSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const toastId = toast.loading('Provisioning initial Owner Super Admin...')
    try {
      const user = await bootstrapFirstSuperAdmin({
        email,
        password,
        fullName,
        bootstrapSecret,
      })
      toast.dismiss(toastId)
      toast.success('Owner Account Created', {
        description: `${user.fullName} is now the active Super Admin.`,
      })
      router.replace('/super-admin')
    } catch (err) {
      toast.dismiss(toastId)
      const message = err instanceof Error ? err.message : 'Bootstrap failed.'
      setError(message)
      toast.error('Bootstrap Failed', { description: message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center mx-auto shadow-xl shadow-amber-500/15">
            <Crown className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            SYLEN Super Admin Platform
          </h1>
          <p className="text-xs text-slate-400">
            Executive CRM, Revenue Pipeline, Automations & Business Intelligence
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 shadow-2xl space-y-5">
          {!statusLoading && bootstrapStatus && !bootstrapStatus.hasSuperAdmin && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                First-Time Owner Setup Required
              </p>
              {bootstrapStatus.secretConfigured ? (
                <p className="text-amber-200/80">
                  No Super Admin exists yet. Enter your owner details and your server bootstrap
                  secret to initialize the platform once.
                </p>
              ) : (
                <p className="text-rose-300">
                  Configure a strong bootstrap secret (12+ chars) in server environment variables
                  and restart the server before bootstrapping.
                </p>
              )}
            </div>
          )}

          {bootstrapStatus && !bootstrapStatus.hasSuperAdmin && bootstrapStatus.eligible && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError('')
                }}
                className={`py-2 rounded-lg font-medium transition cursor-pointer ${
                  mode === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('bootstrap')
                  setError('')
                }}
                className={`py-2 rounded-lg font-medium transition cursor-pointer ${
                  mode === 'bootstrap'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Bootstrap Owner
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Executive Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@sdesign.co.in"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <LoaderCircle className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Super Admin Suite</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleBootstrapSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Owner Full Name
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sylen Founder"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Owner Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@sdesign.co.in"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Password (10+ chars, upper/lower/number)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create strong owner password"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Server Bootstrap Secret
                </label>
                <input
                  type="password"
                  required
                  minLength={12}
                  value={bootstrapSecret}
                  onChange={(e) => setBootstrapSecret(e.target.value)}
                  placeholder="Enter server bootstrap secret"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <LoaderCircle className="w-4 h-4 animate-spin" />
                    <span>Bootstrapping Owner...</span>
                  </>
                ) : (
                  <>
                    <span>Create Owner Super Admin</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <Link href="/" className="hover:text-slate-300 no-underline">
            ← Public Estimator
          </Link>
          <Link href="/admin/login" className="hover:text-slate-300 no-underline">
            Operations Admin Login →
          </Link>
        </div>
      </div>
    </div>
  )
}
