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
        description: 'Welcome to the SYLEN DESIGNS Studio Management Portal.',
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
    <div className="min-h-screen flex items-center justify-center bg-[#f7f5f0] p-4">
      <div className="w-full max-w-md bg-white border border-[#dcd7cb] rounded-xl shadow-md p-8 transition-all">
        {/* Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-block font-serif text-2xl tracking-widest text-[#1f231d] font-bold">
            SYLEN<span className="block text-[10px] tracking-[0.3em] font-sans font-medium text-[#736046]">DESIGNS</span>
          </Link>
          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#1f231d] font-bold">
            <ShieldCheck className="w-4 h-4 text-[#736046]" />
            <span className="uppercase tracking-wider">Studio Management Portal</span>
          </div>
          <p className="mt-2 text-xs text-[#42463b] font-medium">
            Enter your 6-digit studio access PIN to continue.
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-3.5 bg-rose-50 border border-rose-300 rounded-lg flex items-start gap-2.5 text-rose-800 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <div className="flex-1 font-bold leading-relaxed">{error}</div>
          </div>
        )}

        {/* PIN Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-[#1f231d] uppercase tracking-wider flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#736046]" />
                Security PIN Code
              </label>
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="btn-admin-ghost text-xs text-[#1f231d] font-bold flex items-center gap-1 px-2 py-0.5 rounded transition"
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
                  className="w-12 h-14 text-center font-mono text-xl font-bold rounded-lg border-2 border-[#dcd7cb] bg-white text-[#1f231d] focus:border-[#1f231d] focus:ring-2 focus:ring-[#1f231d]/20 outline-none transition disabled:opacity-50"
                  autoComplete="one-time-code"
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || pinDigits.join('').length !== 6}
            className="btn-admin-primary w-full py-3.5 px-4 rounded-lg text-xs uppercase tracking-widest transition flex items-center justify-center gap-2 shadow-sm"
          >
            {loading ? (
              <>
                <LoaderCircle className="w-4 h-4 animate-spin" />
                <span>Verifying Access...</span>
              </>
            ) : (
              <>
                <span>Access Studio Portal</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Back Link */}
        <div className="mt-8 pt-6 border-t border-[#dedad0] text-center">
          <Link
            href="/"
            className="text-xs text-[#42463b] hover:text-[#1f231d] font-bold transition inline-flex items-center gap-1.5"
          >
            <span>&larr;</span> Back to Public Estimator
          </Link>
        </div>
      </div>
    </div>
  )
}
