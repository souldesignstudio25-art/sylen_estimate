'use client'

import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ShieldCheck, AlertCircle, ArrowRight, LoaderCircle, Eye, EyeOff, KeyRound } from 'lucide-react'
import { loginWithPin } from '@/lib/auth/client'
import { toast } from '@/lib/notifications/toast'

export default function AdminLoginPage() {
  const router = useRouter()
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [showPin, setShowPin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  // Auto focus the first input on page load
  useEffect(() => {
    inputRefs.current[0]?.focus()
  }, [])

  function handleChange(index: number, value: string) {
    // Only accept numeric characters
    const cleanValue = value.replace(/\D/g, '')

    // Handle paste of full or partial code
    if (cleanValue.length > 1) {
      const pasted = cleanValue.slice(0, 6).split('')
      const nextDigits = [...pinDigits]
      pasted.forEach((char, i) => {
        if (i < 6) nextDigits[i] = char
      })
      setPinDigits(nextDigits)
      setError('')

      const nextFocus = Math.min(pasted.length, 5)
      inputRefs.current[nextFocus]?.focus()

      if (pasted.length === 6) {
        submitPin(pasted.join(''))
      }
      return
    }

    const nextDigits = [...pinDigits]
    nextDigits[index] = cleanValue
    setPinDigits(nextDigits)
    setError('')

    // Move to next input if single digit typed
    if (cleanValue && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }

    // Auto submit if all 6 digits entered
    if (cleanValue && index === 5) {
      const fullCode = nextDigits.join('')
      if (fullCode.length === 6) {
        submitPin(fullCode)
      }
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  async function submitPin(codeToSubmit?: string) {
    const fullPin = codeToSubmit || pinDigits.join('')
    if (fullPin.length !== 6) {
      const msg = 'Please enter all 6 digits of the studio PIN.'
      setError(msg)
      toast.warning(msg)
      return
    }

    const toastId = toast.loading('Verifying studio security PIN...')
    setLoading(true)
    setError('')

    try {
      await loginWithPin(fullPin)
      toast.dismiss(toastId)
      toast.success('Access Granted', {
        description: 'Welcome to the SYLEN ENQUIRIES Operations Suite.',
      })
      router.push('/admin/dashboard')
    } catch (err: unknown) {
      console.error('Login error:', err)
      const msg = err instanceof Error ? err.message : 'Invalid 6-digit PIN code. Access denied.'
      toast.dismiss(toastId)
      toast.error('Authentication Failed', { description: msg })
      setError(msg)
      setPinDigits(['', '', '', '', '', ''])
      inputRefs.current[0]?.focus()
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    submitPin()
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 font-sans antialiased text-slate-900">
      <div className="w-full max-w-md bg-white border border-slate-200/80 rounded-2xl shadow-xl shadow-slate-900/5 p-8 sm:p-9 transition-all">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-indigo-600 text-white font-bold text-xl shadow-sm mb-4">
            S
          </div>
          <div className="flex items-center justify-center gap-2">
            <span className="text-xl font-bold tracking-tight text-slate-900 font-sans">SYLEN</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
              ENQUIRIES
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-center gap-1.5 text-xs text-slate-500 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Operations &amp; Security Portal</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Enter your 6-digit administrator PIN to access the suite.
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <div className="flex-1 font-semibold leading-relaxed">{error}</div>
          </div>
        )}

        {/* PIN Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-slate-500" />
                Security PIN Code
              </label>
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="text-xs text-slate-500 hover:text-slate-800 font-medium flex items-center gap-1 px-2 py-0.5 rounded transition"
                tabIndex={-1}
              >
                {showPin ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" /> Show
                  </>
                )}
              </button>
            </div>

            {/* 6 Digit Input Boxes */}
            <div className="flex items-center justify-between gap-2">
              {pinDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el
                  }}
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  disabled={loading}
                  className="w-12 h-14 text-center font-mono text-xl font-bold rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 focus:bg-white focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none transition disabled:opacity-50"
                  autoComplete="one-time-code"
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || pinDigits.join('').length !== 6}
            className="w-full py-3 px-4 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <LoaderCircle className="w-4 h-4 animate-spin" />
                <span>Verifying Access...</span>
              </>
            ) : (
              <>
                <span>Access Management Suite</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Back Link */}
        <div className="mt-8 pt-6 border-t border-slate-100 text-center">
          <Link
            href="/"
            className="text-xs text-slate-500 hover:text-slate-900 font-medium transition inline-flex items-center gap-1.5"
          >
            <span>&larr;</span> Back to Public Estimator
          </Link>
        </div>
      </div>
    </div>
  )
}
