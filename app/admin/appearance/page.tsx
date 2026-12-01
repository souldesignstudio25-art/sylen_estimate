'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { AdminLayout } from '@/components/admin/admin-layout'
import { SUPPORTED_FONTS, getFontByName, DEFAULT_FONT_NAME, type FontOption } from '@/lib/typography/fonts'
import { applyGlobalFontVariable, loadFontStylesheet } from '@/lib/typography/client'
import { toast } from '@/lib/notifications/toast'
import { Check, Type, RefreshCw, Save, Eye, AlertCircle, RotateCcw } from 'lucide-react'
import { getAdminIdToken } from '@/lib/auth/client'

export default function TypographyAppearancePage() {
  const router = useRouter()
  const [selectedFont, setSelectedFont] = useState<string>(DEFAULT_FONT_NAME)
  const [activeSavedFont, setActiveSavedFont] = useState<string>(DEFAULT_FONT_NAME)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [fontErrors, setFontErrors] = useState<Record<string, string>>({})
  const [loadedFontIds, setLoadedFontIds] = useState<Record<string, boolean>>({})
  const [localMissingFontIds, setLocalMissingFontIds] = useState<Record<string, boolean>>({})
  const [sampleCustomText, setSampleCustomText] = useState('SYLEN DESIGNS — Architecture & Interiors')

  useEffect(() => {
    function checkLocalFontInstalled(fontName: string): boolean {
      if (typeof document === 'undefined') return true
      if (fontName.toLowerCase() === 'arial') return true
      try {
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        if (!ctx) return true
        const sample = 'mmmmmmmmmmlliWWWW12345'
        const baselines = ['monospace', 'sans-serif', 'serif']
        return baselines.some((base) => {
          ctx.font = `72px ${base}`
          const baseWidth = ctx.measureText(sample).width
          ctx.font = `72px "${fontName}", ${base}`
          return ctx.measureText(sample).width !== baseWidth
        })
      } catch {
        return true
      }
    }

    // Load all curated Google Fonts upfront so every specimen card & preview renders in its authentic typeface
    SUPPORTED_FONTS.forEach((font) => {
      if (font.googleFontUrl) {
        void loadFontStylesheet(font).then((res) => {
          if (res.ok) {
            setLoadedFontIds((prev) => ({ ...prev, [font.id]: true }))
          } else if (res.error) {
            setFontErrors((prev) => ({ ...prev, [font.id]: res.error! }))
          }
        })
      } else {
        const available = checkLocalFontInstalled(font.name)
        setLoadedFontIds((prev) => ({ ...prev, [font.id]: available }))
        if (!available) {
          setLocalMissingFontIds((prev) => ({ ...prev, [font.id]: true }))
        }
      }
    })

    async function loadCurrentSettings() {
      try {
        const token = await getAdminIdToken()
        if (!token) return
        const res = await fetch('/api/admin/settings', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
        const data = await res.json()
        if (data.success && data.data) {
          const font = getFontByName(data.data.fontFamily || DEFAULT_FONT_NAME).name
          setSelectedFont(font)
          setActiveSavedFont(font)
        }
      } catch (err) {
        console.error('Failed to load settings:', err)
      } finally {
        setLoading(false)
      }
    }

    void loadCurrentSettings()
  }, [])

  function handleFontSelect(fontName: string) {
    setSaveError('')
    const fontDef = getFontByName(fontName)
    setSelectedFont(fontDef.name)
    // Load stylesheet into head if needed so live specimen preview renders accurately without mutating saved global font
    if (fontDef.googleFontUrl) {
      void loadFontStylesheet(fontDef).then((res) => {
        if (res.ok) {
          setLoadedFontIds((prev) => ({ ...prev, [fontDef.id]: true }))
          setFontErrors((prev) => {
            const copy = { ...prev }
            delete copy[fontDef.id]
            return copy
          })
        } else if (res.error) {
          setFontErrors((prev) => ({ ...prev, [fontDef.id]: res.error! }))
        }
      })
    }
  }

  function handleDiscardPreview() {
    setSelectedFont(activeSavedFont)
    setSaveError('')
  }

  async function handleSaveTypography() {
    setSaveError('')
    const fontDef = getFontByName(selectedFont)

    if (fontDef.googleFontUrl) {
      const loadRes = await loadFontStylesheet(fontDef)
      if (!loadRes.ok) {
        const msg = loadRes.error || `Unable to load ${fontDef.name} font stylesheet.`
        setFontErrors((prev) => ({ ...prev, [fontDef.id]: msg }))
        setSaveError(msg)
        toast.error('Font Unavailable', { description: msg })
        return
      }
    }

    setSaving(true)
    const toastId = toast.loading('Applying studio typography globally...')

    try {
      const token = await getAdminIdToken()
      if (!token) {
        throw new Error('Authentication required. Please log in again.')
      }
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fontFamily: fontDef.name }),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        const persistedFont = getFontByName(data.data?.fontFamily || fontDef.name)
        setActiveSavedFont(persistedFont.name)
        setSelectedFont(persistedFont.name)
        applyGlobalFontVariable(persistedFont)

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sylen-font-saved', { detail: persistedFont.name }))
        }

        router.refresh()
        toast.success('Typography Updated', {
          id: toastId,
          description: `Global font saved as ${persistedFont.name}. Both Admin and public estimator now display this typeface.`,
        })
      } else {
        throw new Error(data.error || 'Failed to update typography.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update typography.'
      setSaveError(msg)
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setSaving(false)
    }
  }

  const currentFontDef = getFontByName(selectedFont)
  const hasUnsavedChanges = selectedFont !== activeSavedFont
  const selectedFontError = fontErrors[currentFontDef.id]

  return (
    <AdminLayout
      title="Appearance & Typography"
      subtitle="Curate the architectural typeface applied globally across the customer estimator and management systems."
    >
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Active Font Summary Banner */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Type className="w-3.5 h-3.5 text-slate-400" />
                <span>Global Typographic Hierarchy</span>
                {hasUnsavedChanges ? (
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    Unsaved Preview: {selectedFont}
                  </span>
                ) : (
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                    Synced Live
                  </span>
                )}
              </div>
              <h2 className="text-xl font-semibold text-slate-900 mt-1">
                Active Saved Typeface: <span className="text-slate-900">{activeSavedFont}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Choose from the 10 curated architectural typefaces. Selecting a card previews it below; clicking Save applies it globally to the public website and Admin Panel.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={handleDiscardPreview}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Discard Preview</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveTypography}
                disabled={saving || loading || !hasUnsavedChanges || Boolean(selectedFontError)}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  hasUnsavedChanges && !selectedFontError
                    ? 'bg-slate-900 text-white hover:bg-slate-800 shadow-xs'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                }`}
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>{hasUnsavedChanges ? 'Apply & Save Font' : 'Active Font Saved'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {(saveError || selectedFontError) && (
            <div className="mt-4 flex items-center gap-2 p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{saveError || selectedFontError}</span>
            </div>
          )}

          {!selectedFontError && localMissingFontIds[currentFontDef.id] && (
            <div className="mt-4 flex items-center gap-2 p-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                <strong>{currentFontDef.name}</strong> is a local system typeface and is not installed on this device, so browsers fall back to Arial/Helvetica Neue. For consistent visual typography across all visitor devices, select one of the Web Fonts (Open Sans, Montserrat, Poppins, Lato, Barlow, or Be Vietnam).
              </span>
            </div>
          )}

          {/* Live Interactive Specimen Preview */}
          <div className="pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 mb-3">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {hasUnsavedChanges ? 'Unsaved Preview Specimen' : 'Saved Active Specimen'} — {currentFontDef.name}
                </span>
              </span>
              <span className="text-xs text-slate-400 font-mono">CSS: {currentFontDef.fontFamilyCSS}</span>
            </div>

            <div
              className="p-6 bg-slate-50 border border-slate-200 rounded-xl transition-all"
              style={{ fontFamily: currentFontDef.fontFamilyCSS }}
            >
              <div className="text-[11px] font-medium tracking-wider uppercase text-slate-500 mb-2">
                ESTIMATOR SAMPLE DISPLAY
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight mb-3">
                {sampleCustomText}
              </div>
              <p className="text-sm text-slate-600 max-w-2xl leading-relaxed mb-5">
                Discover an indicative architectural investment shaped around the way you live. Tailored ballpark estimates and curated finish levels designed for high-calibre residences.
              </p>

              {/* Sample Action Buttons in the preview font */}
              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-200">
                <div className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium shadow-xs">
                  Continue to Space Type
                </div>
                <div className="px-4 py-2 bg-white text-slate-900 border border-slate-200 rounded-lg text-xs font-medium shadow-xs">
                  Explore Finish Galleries
                </div>
                <div className="text-xs text-slate-500 pl-2 font-medium">
                  Numbers: 1 BHK · 2 BHK · 3 BHK · 4 BHK+ · ₹ 1,40,00,000
                </div>
              </div>
            </div>

            {/* Custom Preview Text Input */}
            <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <label htmlFor="custom-preview-text" className="text-xs font-medium text-slate-600 shrink-0">
                Test Text:
              </label>
              <input
                id="custom-preview-text"
                type="text"
                value={sampleCustomText}
                onChange={(e) => setSampleCustomText(e.target.value)}
                placeholder="Enter sample phrase to preview..."
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-950"
              />
            </div>
          </div>
        </div>

        {/* The 10 Font Cards in Required Order */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Curated Architectural Typefaces (10 Available)
            </h3>
            <span className="text-xs font-medium text-slate-500">
              Order Preserved
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SUPPORTED_FONTS.map((font: FontOption) => {
              const isSelected = selectedFont === font.name
              const isSaved = activeSavedFont === font.name
              const hasError = Boolean(fontErrors[font.id])
              const isLoaded = Boolean(loadedFontIds[font.id])

              return (
                <div
                  key={font.id}
                  data-font-option={font.id}
                  onClick={() => handleFontSelect(font.name)}
                  className={`relative p-5 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'border-slate-950 bg-white shadow-xs ring-1 ring-slate-950'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center">
                        {font.order}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">{font.name}</span>
                      {font.isDefault && (
                        <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-slate-100 text-slate-600">
                          Default
                        </span>
                      )}
                      {isSaved && (
                        <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active Saved
                        </span>
                      )}
                      {isSelected && !isSaved && (
                        <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                          Previewing
                        </span>
                      )}
                      {hasError && (
                        <span className="px-2 py-0.5 text-[10px] font-medium rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                          Load Error
                        </span>
                      )}
                    </div>

                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                        isSelected
                          ? 'border-slate-950 bg-slate-950 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>

                  {/* Specimen sample inside the card */}
                  <div
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg mt-2"
                    style={{ fontFamily: font.fontFamilyCSS }}
                  >
                    <div className="text-base font-semibold text-slate-900 tracking-tight">
                      {font.name} — Architecture & Interiors
                    </div>
                    <div className="text-xs text-slate-500 mt-1 line-clamp-1">
                      ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono truncate max-w-[240px]">
                      {font.fontFamilyCSS.split(',')[0]}
                    </span>
                    <span className="font-medium uppercase tracking-wider text-[10px]">
                      {font.googleFontUrl
                        ? hasError
                          ? 'Font Load Failed'
                          : isLoaded
                          ? 'Web Font Ready'
                          : 'Loading Web Font...'
                        : localMissingFontIds[font.id]
                        ? 'Fallback Stack (Not Local)'
                        : 'System Stack Ready'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}
