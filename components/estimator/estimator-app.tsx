'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Image from 'next/image'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  LoaderCircle,
  MessageSquare,
  Mail,
  Copy,
  Sparkles,
  RefreshCw,
  AlertCircle,
} from 'lucide-react'
import { CountrySelector } from './country-selector'
import { FinishCard } from './finish-card'
import { EmailContactModal } from './email-contact-modal'
import { COUNTRIES, type CountryInfo, validatePhoneNumber } from '@/lib/utils/phone'
import { DEFAULT_FINISH_GALLERIES } from '@/lib/finishes/defaults'
import { toast } from '@/lib/notifications/toast'
import type { AppSettings, FinishLevel, FinishLevelGallery, ProjectType, PropertyType } from '@/types'

interface QuestionnaireAnswers {
  propertyType: PropertyType | ''
  projectType: ProjectType | ''
  finishLevel: FinishLevel | ''
  fullName: string
  country: CountryInfo
  mobileNumber: string
}

interface EstimateResult {
  estimateId: string
  customerName: string
  country: string
  countryCode: string
  mobileNumber: string
  e164PhoneNumber: string
  propertyType: PropertyType
  projectType: ProjectType
  finishLevel: FinishLevel
  minPrice: number
  maxPrice: number
  currency: string
  pricingConfigured: boolean
  message?: string
}

const initialAnswers: QuestionnaireAnswers = {
  propertyType: '',
  projectType: '',
  finishLevel: '',
  fullName: '',
  country: COUNTRIES[0]!, // India (+91)
  mobileNumber: '',
}

const PROPERTY_OPTIONS: { value: PropertyType; title: string; note: string }[] = [
  { value: '1 BHK', title: '1 BHK', note: 'A considered home for one or two' },
  { value: '2 BHK', title: '2 BHK', note: 'Room to settle into your own rhythm' },
  { value: '3 BHK', title: '3 BHK', note: 'Space for the whole household' },
  { value: '4 BHK+', title: '4 BHK+', note: 'A larger home, shaped around you' },
]

const PROJECT_OPTIONS: { value: ProjectType; title: string; note: string }[] = [
  {
    value: 'new-space',
    title: 'Designing a new space',
    note: 'Fresh possession, nothing in it yet, everything to be designed from scratch.',
  },
  {
    value: 'whole-renovation',
    title: 'Renovating the whole space',
    note: 'In use for a while and the whole place is due a rework, room by room.',
  },
  {
    value: 'partial-renovation',
    title: 'Renovating part of it',
    note: 'One or two areas only, not the whole place.',
  },
]

const FINISH_OPTIONS: {
  value: FinishLevel
  eyebrow: string
  title: string
  note: string
  popular?: boolean
}[] = [
  {
    value: 'essential',
    eyebrow: 'Everyday Quality',
    title: 'ESSENTIAL',
    note: 'Functional design on a sensible budget, with solid materials and nothing extra.',
  },
  {
    value: 'premium',
    eyebrow: 'Refined Finishes',
    title: 'PREMIUM',
    note: 'Better materials, refined detailing and a noticeably upgraded everyday space.',
    popular: true,
  },
  {
    value: 'luxury',
    eyebrow: 'Full Customisation',
    title: 'LUXURY',
    note: 'Luxury finishes, full customisation and craftsmanship through every last detail.',
  },
]

const PROJECT_DISPLAY_NAMES: Record<ProjectType, string> = {
  'new-space': 'Designing a new space',
  'whole-renovation': 'Renovating the whole space',
  'partial-renovation': 'Renovating part of it',
}

const FINISH_DISPLAY_NAMES: Record<FinishLevel, string> = {
  essential: 'Essential finish',
  premium: 'Premium finish',
  luxury: 'Luxury finish',
}

const STEP_TITLES = ['Space Type', 'Project Scope', 'Finish Level', 'Your Name', 'Your Phone']

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Crore`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export function EstimatorApp() {
  const [step, setStep] = useState(1)
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(initialAnswers)
  const [estimate, setEstimate] = useState<EstimateResult | null>(null)
  const [error, setError] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(false)
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null)
  const [finishGalleries, setFinishGalleries] = useState<Record<FinishLevel, FinishLevelGallery>>(DEFAULT_FINISH_GALLERIES)
  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [isMobileDevice, setIsMobileDevice] = useState(false)

  // Detect mobile device for appropriate email action (mailto vs options modal)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isTouch = window.matchMedia('(pointer: coarse)').matches
      const isMobileUA = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
      setIsMobileDevice(isTouch || isMobileUA)
    }
  }, [])

  // Fetch live studio settings & finish galleries
  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch('/api/settings')
        const data = await res.json()
        if (data.success && data.data) {
          setAppSettings(data.data)
        }
      } catch (err) {
        console.error('Failed to load application settings:', err)
      }
    }

    async function loadGalleries() {
      try {
        const res = await fetch(`/api/finishes?t=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
        })
        const data = await res.json()
        if (data.success && data.data) {
          setFinishGalleries(data.data)
        }
      } catch (err) {
        console.warn('Could not load dynamic finish galleries, using defaults:', err)
      }
    }

    loadSettings()
    loadGalleries()
  }, [])

  const progress = useMemo(() => (step / 5) * 100, [step])

  function updateAnswer<K extends keyof QuestionnaireAnswers>(key: K, value: QuestionnaireAnswers[K]) {
    setAnswers((prev) => ({ ...prev, [key]: value }))
    setError('')
  }

  function handleBack() {
    setError('')
    if (estimate) {
      toast.info('Adjusting specifications', {
        description: 'You can update your answers and generate a recalculated ballpark.',
      })
      setEstimate(null)
      setStep(5)
      return
    }
    setStep((prev) => Math.max(1, prev - 1))
  }

  function handleContinue() {
    setError('')
    if (step === 1 && !answers.propertyType) {
      const msg = 'Please select a property type to continue.'
      setError(msg)
      toast.warning(msg)
      return
    }
    if (step === 2 && !answers.projectType) {
      const msg = 'Please select your project scope to continue.'
      setError(msg)
      toast.warning(msg)
      return
    }
    if (step === 3 && !answers.finishLevel) {
      const msg = 'Please select your preferred finish level.'
      setError(msg)
      toast.warning(msg)
      return
    }
    if (step === 4) {
      const trimmed = answers.fullName.trim()
      if (trimmed.length < 2) {
        const msg = 'Please enter your full name (at least 2 characters).'
        setError(msg)
        toast.warning(msg)
        return
      }
    }
    setStep((prev) => Math.min(5, prev + 1))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const phoneValidation = validatePhoneNumber(answers.mobileNumber, answers.country.code)
    if (!phoneValidation.isValid) {
      const msg = phoneValidation.error || 'Please enter a valid mobile number for your country.'
      setError(msg)
      toast.error('Invalid Phone Number', { description: msg })
      return
    }

    const toastId = toast.loading('Calculating your architectural ballpark estimate...')
    setLoading(true)
    try {
      const response = await fetch('/api/estimates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: answers.fullName.trim(),
          country: answers.country.name,
          countryCode: answers.country.code,
          mobileNumber: answers.mobileNumber.trim(),
          propertyType: answers.propertyType,
          projectType: answers.projectType,
          finishLevel: answers.finishLevel,
        }),
      })

      const result = await response.json()
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to generate your estimate. Please try again.')
      }

      toast.dismiss(toastId)
      if (result.data.pricingConfigured) {
        toast.success('Estimate generated successfully', {
          description: `Ballpark computed for ${result.data.propertyType} (${result.data.finishLevel} finish).`,
        })
      } else {
        toast.info('Bespoke Curation in Progress', {
          description: 'Our senior architects will curate tailored pricing for this combination.',
        })
      }

      setEstimate(result.data)
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'An unexpected error occurred. Please try again.'
      toast.dismiss(toastId)
      toast.error('Estimate Generation Failed', { description: errMsg })
      setError(errMsg)
    } finally {
      setLoading(false)
    }
  }

  // Pre-filled WhatsApp Link Generator
  function getWhatsAppUrl(): string {
    const studioPhone = (appSettings?.whatsappNumber || '919876543210').replace(/\D/g, '')
    if (!estimate) return `https://wa.me/${studioPhone}`

    const budgetText = estimate.pricingConfigured
      ? `₹${formatPriceINR(estimate.minPrice)} to ${formatPriceINR(estimate.maxPrice)}`
      : 'Estimate pending studio consultation'

    const message = [
      'Hello SYLEN DESIGNS,',
      '',
      'I have completed your interior design cost estimator.',
      '',
      'My details:',
      `Name: ${estimate.customerName}`,
      `Mobile: ${estimate.country} (${estimate.countryCode}) ${estimate.mobileNumber}`,
      `Property: ${estimate.propertyType}`,
      `Project: ${PROJECT_DISPLAY_NAMES[estimate.projectType]}`,
      `Finish: ${FINISH_OPTIONS.find((f) => f.value === estimate.finishLevel)?.title || estimate.finishLevel}`,
      '',
      `Estimated Budget: ${budgetText}`,
      '',
      'I would like to discuss my project further.',
      '',
      'Thank you.',
    ].join('\n')

    return `https://wa.me/${studioPhone}?text=${encodeURIComponent(message)}`
  }

  // Pre-filled Email Details & Generator
  function getEmailDetails() {
    const recipient = appSettings?.officialEmail || 'sylen@sdesign.co.in'
    const subject = 'Interior Design Estimate Enquiry — SYLEN DESIGNS'

    if (!estimate) {
      return {
        recipient,
        subject,
        body: '',
        mailtoUrl: `mailto:${recipient}?subject=${encodeURIComponent(subject)}`,
        gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}`,
      }
    }

    const phoneText = estimate.countryCode && estimate.mobileNumber
      ? `${estimate.countryCode} ${estimate.mobileNumber}`
      : estimate.mobileNumber || ''

    const projectScope = PROJECT_DISPLAY_NAMES[estimate.projectType] || estimate.projectType || ''
    const finishTitle = FINISH_OPTIONS.find((f) => f.value === estimate.finishLevel)?.title || estimate.finishLevel || ''
    const budgetRange = estimate.pricingConfigured && estimate.minPrice && estimate.maxPrice
      ? `₹${formatPriceINR(estimate.minPrice)} to ₹${formatPriceINR(estimate.maxPrice)}`
      : estimate.pricingConfigured === false
      ? 'Pricing curation in progress (Consultation pending)'
      : ''

    const lines: string[] = [
      'Hello SYLEN DESIGNS,',
      '',
      'I have completed the interior design cost estimator on your website.',
      '',
      'Estimate Details:',
    ]

    if (estimate.customerName) {
      lines.push(`- Customer Name: ${estimate.customerName}`)
    }
    if (phoneText) {
      lines.push(`- Phone Number: ${phoneText}`)
    }
    if (estimate.propertyType) {
      lines.push(`- Property Type: ${estimate.propertyType}`)
    }
    if (projectScope) {
      lines.push(`- Project Scope: ${projectScope}`)
    }
    if (finishTitle) {
      lines.push(`- Finish Level: ${finishTitle}`)
    }
    if (budgetRange) {
      lines.push(`- Estimated Budget Range: ${budgetRange}`)
    }

    lines.push(
      '',
      'I would like to discuss my interior design requirements with your team.',
      '',
      'Thank you.'
    )

    const body = lines.join('\n')

    const mailtoUrl = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

    return {
      recipient,
      subject,
      body,
      mailtoUrl,
      gmailUrl,
    }
  }

  async function copyStudioEmail(emailToCopy = 'sylen@sdesign.co.in') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(emailToCopy)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = emailToCopy
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        document.execCommand('copy')
        textArea.remove()
      }
      toast.success('Email Address Copied', {
        description: `${emailToCopy} copied to clipboard.`,
      })
    } catch {
      toast.info('Studio Email Address', {
        description: `Please email us at: ${emailToCopy}`,
      })
    }
  }

  const stepHeadings = [
    'What kind of space is it?',
    'What are you planning?',
    'What level of finish?',
    'Who should we address it to?',
    'And your number?',
  ]

  const stepSubtitles = [
    'Select your property configuration.',
    'This defines the architectural scope and structural focus of your home.',
    'Material craftsmanship and detailing dictate the character of the space.',
    'Please enter the name we should use for your personal proposal.',
    'We will share your ballpark estimate immediately.',
  ]

  const emailDetails = getEmailDetails()

  function handleEmailClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (isMobileDevice) {
      // On mobile devices (Android / iOS):
      // The anchor will natively trigger the mailto: protocol handler to open the default email client.
      // Display a supportive toast notification with a direct copy action in case the user has no configured mail client.
      toast.info('Opening mail application...', {
        description: 'If your mail app did not open, you can copy our studio email.',
        duration: 5000,
        action: {
          label: 'Copy Email',
          onClick: () => copyStudioEmail(emailDetails.recipient),
        },
      })
      return
    }

    // On desktop devices:
    // Prevent default mailto: click which is frequently swallowed silently when no OS client is installed.
    // Instead, open the accessible Email Contact Modal with Gmail Web, Default Client, and Copy Address.
    e.preventDefault()
    setEmailModalOpen(true)
  }

  const isStep3 = step === 3 && !estimate

  return (
    <main className={`estimator-shell ${isStep3 ? 'step-3-fullwidth' : ''}`}>
      {/* Visual Side Panel (Hidden only on Step 3 Finish Level to enable full width) */}
      {!isStep3 && (
        <aside className="visual-panel" aria-label="SYLEN DESIGNS Studio">
          <div className="visual-image-frame">
            <Image
              src="/images/sylen-editorial-room.png"
              alt="Warm architectural light falling across an understated contemporary interior"
              fill
              priority
              sizes="(max-width: 800px) 100vw, 48vw"
              className="visual-image"
            />
          </div>
          <div className="visual-wash" />
          <header className="brand-lockup">
            <a href="https://sylendesign.com" target="_blank" rel="noreferrer" className="brand-name">
              SYLEN<span>DESIGNS</span>
            </a>
            <span className="brand-location">
              Architecture &amp; Spatial Practice
              <br />
              Kerala · India
            </span>
          </header>

          <div className="visual-copy">
            <span className="eyebrow light-eyebrow">A Considered Beginning</span>
            <h1>
              Spaces with
              <br />
              <em>quiet presence.</em>
            </h1>
            <p>
              Every home begins with an intention. Explore an indicative architectural investment shaped around the way you live.
            </p>
          </div>

          <div className="visual-footer">
            <span>Thoughtful by Design</span>
            <span>SYLEN STUDIO ESTIMATOR</span>
          </div>
        </aside>
      )}

      {/* Main Questionnaire / Result Panel */}
      <section className="form-panel" aria-label="Interior Design Cost Estimator Form">
        <div className="panel-topline">
          <span>SYLEN DESIGNS — COST ESTIMATOR</span>
          <a href="https://sylendesign.com" target="_blank" rel="noreferrer">
            VISIT STUDIO <ArrowRight className="w-3 h-3" />
          </a>
        </div>

        {!estimate && (
          <div className="progress-wrap" aria-label={`Question ${step} of 5`}>
            <div className="progress-caption">
              <span>{STEP_TITLES[step - 1]?.toUpperCase()}</span>
              <span>
                {String(step).padStart(2, '0')} <i>/</i> 05
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="step-labels">
              {STEP_TITLES.map((t, idx) => (
                <span key={t} className={`step-label ${idx + 1 <= step ? 'active' : ''}`}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className={`question-content ${isStep3 ? 'question-content-fullwidth' : ''}`} key={estimate ? 'result' : step}>
          {estimate ? (
            /* FINAL ESTIMATE RESULT SCREEN */
            <div className="space-y-6 animate-in fade-in-50">
              <div className="question-heading result-heading">
                <span className="eyebrow">
                  <Sparkles className="w-3.5 h-3.5" /> YOUR ESTIMATE, {estimate.customerName.toUpperCase()}
                </span>
                <h2>A considered beginning for your home.</h2>
                <p>Here is your personalized interior design ballpark calculation.</p>
              </div>

              <div className="result-card">
                <span className="eyebrow text-[#6e5c43]">YOUR BALLPARK ESTIMATE</span>

                {estimate.pricingConfigured ? (
                  <div className="my-3">
                    <p className="price-range">
                      ₹{formatPriceINR(estimate.minPrice)} <span>to</span> {formatPriceINR(estimate.maxPrice)}
                    </p>
                  </div>
                ) : (
                  <div className="my-4 p-5 bg-[#faf9f6] border border-[#dcd7cb] rounded-lg text-xs text-[#2e312a] space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Pricing Curation in Progress</span>
                    </div>
                    <p className="leading-relaxed text-[#42463b]">
                      Our senior architects calibrate bespoke specifications for this specific combination.
                      Connect with our studio directly via WhatsApp or Email below for an immediate appraisal.
                    </p>
                  </div>
                )}

                <div className="result-rule my-4" />

                <div className="flex flex-wrap gap-2 text-xs text-[#1f231d] mb-4">
                  <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-bold">
                    {estimate.propertyType}
                  </span>
                  <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                    {PROJECT_DISPLAY_NAMES[estimate.projectType]}
                  </span>
                  <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                    {FINISH_DISPLAY_NAMES[estimate.finishLevel]}
                  </span>
                </div>

                <p className="result-disclaimer italic border-l-2 border-[#736046] pl-3.5">
                  &ldquo;This is an indicative architectural ballpark. We will refine an accurate quote as soon as you connect with our studio.&rdquo;
                </p>
              </div>

              {/* DUAL CONTACT OPTIONS (WCAG AA Compliant 8.3:1 Contrast) */}
              <div className="space-y-3 pt-2">
                <p className="text-xs uppercase tracking-wider text-[#42463b] font-bold">
                  Connect with the studio
                </p>

                {/* Option A: Accessible WhatsApp Button */}
                <a
                  href={getWhatsAppUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-whatsapp-accessible w-full flex items-center justify-between px-5 py-3.5 rounded-md text-sm transition shadow-sm"
                  aria-label="Contact SYLEN DESIGNS studio through WhatsApp"
                >
                  <div className="flex items-center gap-3">
                    <MessageSquare className="w-4 h-4" />
                    <span>Contact Through WhatsApp</span>
                  </div>
                  <ArrowRight className="w-4 h-4" />
                </a>

                {/* Option B: Accessible Email Button with Desktop/Mobile Fallback */}
                <div className="space-y-1.5">
                  <a
                    href={emailDetails.mailtoUrl}
                    onClick={handleEmailClick}
                    className="w-full flex items-center justify-between px-5 py-3.5 bg-[#1f231d] text-white rounded-md text-sm font-semibold hover:bg-black transition shadow-sm cursor-pointer"
                    aria-label="Contact SYLEN DESIGNS studio through Email"
                  >
                    <div className="flex items-center gap-3">
                      <Mail className="w-4 h-4 text-white" />
                      <span>Contact Through Email</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white" />
                  </a>

                  {/* Accessible Studio Email & Fallback Copy Action */}
                  <div className="flex items-center justify-between px-1 text-[11px] text-[#736046]">
                    <span>
                      Official email:{' '}
                      <strong className="text-[#1f231d] font-semibold">{emailDetails.recipient}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEmailModalOpen(true)}
                        className="underline hover:text-[#1f231d] font-semibold transition"
                      >
                        Email options
                      </button>
                      <span aria-hidden="true">•</span>
                      <button
                        type="button"
                        onClick={() => copyStudioEmail(emailDetails.recipient)}
                        className="underline hover:text-[#1f231d] font-semibold flex items-center gap-1 transition"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#42463b] hover:text-[#1f231d] transition underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Change my answers &amp; recalculate</span>
                </button>
              </div>
            </div>
          ) : (
            /* QUESTIONNAIRE STEPS 1-5 */
            <>
              <div className={`question-heading ${isStep3 ? 'text-center max-w-2xl mx-auto' : ''}`}>
                <span className="eyebrow">{STEP_TITLES[step - 1]?.toUpperCase()}</span>
                <h2>{stepHeadings[step - 1]}</h2>
                <p>{stepSubtitles[step - 1]}</p>
              </div>

              {/* STEP 1: PROPERTY TYPE */}
              {step === 1 && (
                <div className="option-grid property-grid" role="group" aria-label="Select property type">
                  {PROPERTY_OPTIONS.map((opt, idx) => {
                    const isSelected = answers.propertyType === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateAnswer('propertyType', opt.value)}
                        className={`option-card property-card ${isSelected ? 'selected' : ''}`}
                      >
                        <span className="option-index">0{idx + 1}</span>
                        <span className="property-title">{opt.title}</span>
                        <span className="property-note">{opt.note}</span>
                        <span className="select-mark" aria-hidden="true">
                          {isSelected ? <Check /> : <ChevronRight />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* STEP 2: PROJECT REQUIREMENTS */}
              {step === 2 && (
                <div className="option-stack" role="group" aria-label="Select project requirements">
                  {PROJECT_OPTIONS.map((opt, idx) => {
                    const isSelected = answers.projectType === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateAnswer('projectType', opt.value)}
                        className={`option-card project-card ${isSelected ? 'selected' : ''}`}
                      >
                        <span className="option-index">0{idx + 1}</span>
                        <span className="project-copy">
                          <strong>{opt.title}</strong>
                          <span>{opt.note}</span>
                        </span>
                        <span className="select-mark" aria-hidden="true">
                          {isSelected ? <Check /> : <ChevronRight />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* STEP 3: FINISH LEVEL WITH MULTI-IMAGE ARCHITECTURAL GALLERIES */}
              {step === 3 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-7 pt-2" role="group" aria-label="Select finish level">
                  {(['essential', 'premium', 'luxury'] as FinishLevel[]).map((level) => {
                    const gallery = finishGalleries[level] || DEFAULT_FINISH_GALLERIES[level]
                    const isSelected = answers.finishLevel === level
                    return (
                      <FinishCard
                        key={level}
                        gallery={gallery}
                        isSelected={isSelected}
                        onSelect={() => updateAnswer('finishLevel', level)}
                      />
                    )
                  })}
                </div>
              )}

              {/* STEP 4: CUSTOMER NAME */}
              {step === 4 && (
                <form
                  className="details-form space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleContinue()
                  }}
                  noValidate
                >
                  <div>
                    <label htmlFor="customer-full-name">
                      Full Name
                    </label>
                    <input
                      id="customer-full-name"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Maya Menon"
                      value={answers.fullName}
                      onChange={(e) => updateAnswer('fullName', e.target.value)}
                      autoFocus
                      suppressHydrationWarning
                    />
                  </div>
                  <p className="field-note">
                    Your name will be used to personalize your estimate proposal.
                  </p>
                </form>
              )}

              {/* STEP 5: PHONE NUMBER WITH COUNTRY SELECTOR */}
              {step === 5 && (
                <form className="details-form space-y-4" onSubmit={handleSubmit} noValidate>
                  <div>
                    <label htmlFor="customer-phone-number">
                      Mobile Number
                    </label>
                    <div className="flex gap-2">
                      <CountrySelector
                        selectedCountry={answers.country}
                        onSelect={(c) => updateAnswer('country', c)}
                        disabled={loading}
                      />
                      <div className="relative flex-1">
                        <input
                          id="customer-phone-number"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          placeholder={answers.country.code === 'IN' ? '98765 43210' : 'Phone number'}
                          value={answers.mobileNumber}
                          onChange={(e) => updateAnswer('mobileNumber', e.target.value)}
                          disabled={loading}
                          autoFocus
                          suppressHydrationWarning
                        />
                      </div>
                    </div>
                  </div>
                  <p className="field-note">
                    Country code can be selected independently. Standard international validation is applied.
                  </p>

                  <button
                    type="submit"
                    disabled={loading}
                    className="primary-button submit-button w-full"
                  >
                    {loading ? (
                      <>
                        <LoaderCircle className="w-4 h-4 animate-spin" />
                        <span>Calculating your estimate...</span>
                      </>
                    ) : (
                      <>
                        <span>Show my estimate</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Error Display */}
              {error && (
                <div className="flex items-center gap-2 p-3 mt-4 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-300 rounded-md" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Sticky Mobile / Natural Desktop Navigation Actions for Steps 1-4 */}
              {step < 5 && (
                <div className="mobile-sticky-nav">
                  <div className={`navigation-row ${isStep3 ? 'max-w-[1380px] mx-auto w-full pt-4' : ''}`}>
                    {step > 1 ? (
                      <button
                        type="button"
                        onClick={handleBack}
                        className="text-button min-h-[48px] px-3 flex items-center gap-1.5"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back
                      </button>
                    ) : (
                      <div />
                    )}

                    <button
                      type="button"
                      onClick={handleContinue}
                      disabled={
                        (step === 1 && !answers.propertyType) ||
                        (step === 2 && !answers.projectType) ||
                        (step === 3 && !answers.finishLevel)
                      }
                      className="primary-button next-button min-h-[48px] flex-1 sm:flex-initial"
                    >
                      <span>{step === 4 ? 'Proceed to Phone Number' : 'Continue'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Back button under form on step 5 */}
              {step === 5 && (
                <div className="pt-2 text-center sm:text-left">
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={loading}
                    className="text-button min-h-[44px] px-3 inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to name
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="panel-footer">
          <span>DESIGNED AROUND THE WAY YOU LIVE</span>
          <span>© SYLEN DESIGNS</span>
        </footer>
      </section>

      {/* Email Contact Options Dialog (Desktop Gmail Web / Default App / Copy) */}
      <EmailContactModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        recipient={emailDetails.recipient}
        subject={emailDetails.subject}
        body={emailDetails.body}
        mailtoUrl={emailDetails.mailtoUrl}
        gmailUrl={emailDetails.gmailUrl}
        onCopyEmail={() => copyStudioEmail(emailDetails.recipient)}
      />
    </main>
  )
}
