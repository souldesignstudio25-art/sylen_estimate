'use client'

import React, { useEffect, useCallback, useState } from 'react'
import { X, Mail, Copy, Check, ExternalLink, Globe } from 'lucide-react'
import { toast } from '@/lib/notifications/toast'

export interface EmailContactModalProps {
  isOpen: boolean
  onClose: () => void
  recipient: string
  subject: string
  body: string
  mailtoUrl: string
  gmailUrl: string
  onCopyEmail?: () => void
}

export function EmailContactModal({
  isOpen,
  onClose,
  recipient,
  subject,
  body,
  mailtoUrl,
  gmailUrl,
  onCopyEmail,
}: EmailContactModalProps) {
  const [copied, setCopied] = useState(false)

  // Handle ESC key to close modal
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isOpen) return
      if (e.key === 'Escape') onClose()
    },
    [isOpen, onClose]
  )

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      window.addEventListener('keydown', handleKeyDown)
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, handleKeyDown])

  if (!isOpen) return null

  async function handleCopy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(recipient)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = recipient
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        document.execCommand('copy')
        textArea.remove()
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
      if (onCopyEmail) {
        onCopyEmail()
      } else {
        toast.success('Email Address Copied', {
          description: `${recipient} has been copied to your clipboard.`,
        })
      }
    } catch {
      toast.info('Studio Email Address', {
        description: `Please email us at: ${recipient}`,
      })
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-modal-title"
    >
      <div
        className="w-full max-w-md bg-white border border-[#dcd7cb] rounded-2xl shadow-2xl p-6 sm:p-7 relative transition-all animate-in zoom-in-95 duration-200 text-[#1f231d]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-[#736046] hover:text-[#1f231d] hover:bg-[#f7f5f0] rounded-full transition"
          aria-label="Close email options dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-center pb-5 border-b border-[#dedad0]">
          <span className="font-serif text-xl tracking-wider text-[#1f231d] font-bold block">
            SYLEN<span className="text-[10px] tracking-[0.3em] font-sans font-medium text-[#736046] block">DESIGNS</span>
          </span>
          <h2 id="email-modal-title" className="text-base font-bold text-[#1f231d] mt-3">
            Contact Through Email
          </h2>
          <p className="text-xs text-[#5a5e52] mt-1">
            Choose your preferred way to send your estimate enquiry:
          </p>
        </div>

        {/* Studio Recipient Badge with One-Click Copy */}
        <div className="mt-4 p-3 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="w-4 h-4 text-[#736046] shrink-0" />
            <span className="text-xs font-mono font-bold text-[#1f231d] truncate">
              {recipient}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-[#736046] hover:text-[#1f231d] bg-white border border-[#dcd7cb] hover:border-[#1f231d] px-2.5 py-1 rounded transition"
            aria-label="Copy studio email address"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700 font-bold">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        {/* Action Options */}
        <div className="space-y-3 mt-5">
          {/* Option 1: Gmail Compose (Desktop & Web Primary) */}
          <a
            href={gmailUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="w-full flex items-center justify-between p-3.5 rounded-xl border-2 border-[#1f231d] bg-[#1f231d] text-white hover:bg-black transition group shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-[#bfa27a]" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold flex items-center gap-2">
                  <span>Open in Gmail (Web)</span>
                  <span className="text-[10px] font-medium bg-[#bfa27a]/20 text-[#bfa27a] px-1.5 py-0.5 rounded">
                    Recommended
                  </span>
                </div>
                <div className="text-[11px] text-white/70">
                  Opens compose in your browser with details prefilled
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-white/80 shrink-0 ml-2 group-hover:translate-x-0.5 transition" />
          </a>

          {/* Option 2: Default System Email App (mailto) */}
          <a
            href={mailtoUrl}
            onClick={onClose}
            className="w-full flex items-center justify-between p-3.5 rounded-xl border border-[#dcd7cb] hover:border-[#1f231d] hover:bg-[#faf8f5] transition group text-[#1f231d]"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#f7f5f0] flex items-center justify-center shrink-0 border border-[#dcd7cb]">
                <Mail className="w-4 h-4 text-[#736046]" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-[#1f231d]">
                  Open in Default Mail Client
                </div>
                <div className="text-[11px] text-[#5a5e52]">
                  Apple Mail, Outlook, Thunderbird, or system app
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-[#736046] shrink-0 ml-2 group-hover:translate-x-0.5 transition" />
          </a>

          {/* Option 3: Copy Email Address & Message */}
          <button
            type="button"
            onClick={handleCopy}
            className="w-full flex items-center justify-between p-3.5 rounded-xl border border-[#dcd7cb] hover:border-[#1f231d] hover:bg-[#faf8f5] transition group text-[#1f231d]"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#f7f5f0] flex items-center justify-center shrink-0 border border-[#dcd7cb]">
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4 text-[#736046]" />
                )}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-[#1f231d]">
                  {copied ? 'Copied to Clipboard!' : 'Copy Studio Email Address'}
                </div>
                <div className="text-[11px] text-[#5a5e52]">
                  {recipient}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#736046] group-hover:text-[#1f231d] transition">
              {copied ? 'Copied' : 'Copy'}
            </span>
          </button>
        </div>

        {/* Footer Note */}
        <p className="mt-5 text-[11px] text-center text-[#5a5e52]">
          All estimate details are automatically formatted and included in your draft.
        </p>
      </div>
    </div>
  )
}
