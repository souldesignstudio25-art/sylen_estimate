'use client'

import React, { useState, useEffect } from 'react'
import { AdminLayout } from '@/components/admin/admin-layout'
import { SUPPORTED_FONTS, getFontByName, DEFAULT_FONT_NAME, type FontOption } from '@/lib/typography/fonts'
import { toast } from '@/lib/notifications/toast'
import { Check, Type, Sparkles, RefreshCw, Save, Eye } from 'lucide-react'
import { getAdminIdToken } from '@/lib/auth/client'

export default function TypographyAppearancePage() {
  const [selectedFont, setSelectedFont] = useState<string>(DEFAULT_FONT_NAME)
  const [activeSavedFont, setActiveSavedFont] = useState<string>(DEFAULT_FONT_NAME)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sampleCustomText, setSampleCustomText] = useState('SYLEN DESIGNS — Architecture & Interiors')

  useEffect(() => {
    async function loadCurrentSettings() {
      try {
        const token = await getAdminIdToken()
        if (!token) return
        const res = await fetch('/api/admin/settings', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (data.success && data.data) {
          const font = data.data.fontFamily || DEFAULT_FONT_NAME
          setSelectedFont(font)
          setActiveSavedFont(font)
        }
      } catch (err) {
        console.error('Failed to load settings:', err)
      } finally {
        setLoading(false)
      }
    }

    loadCurrentSettings()
  }, [])

  function handleFontSelect(fontName: string) {
    setSelectedFont(fontName)
    // Dispatch real-time live preview event
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sylen-font-change', { detail: fontName }))
    }
  }

  async function handleSaveTypography() {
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
        body: JSON.stringify({ fontFamily: selectedFont }),
      })

      const data = await res.json()
      if (data.success) {
        setActiveSavedFont(selectedFont)
        toast.success('Typography Updated', {
          id: toastId,
          description: `Global font successfully set to ${selectedFont}. All visitor and admin interfaces are updated.`,
        })
      } else {
        throw new Error(data.error || 'Failed to update typography.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update typography.'
      toast.error('Save Failed', { id: toastId, description: msg })
    } finally {
      setSaving(false)
    }
  }

  const currentFontDef = getFontByName(selectedFont)

  return (
    <AdminLayout
      title="Appearance & Typography"
      subtitle="Curate the architectural typeface applied globally across the customer estimator and management systems."
    >
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Active Font Summary Banner */}
        <div className="bg-[#ffffff] border border-[#dcd7cb] rounded-xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-[#ebe8df]">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#736046]">
                <Type className="w-4 h-4 text-[#736046]" />
                <span>Global Typographic Hierarchy</span>
              </div>
              <h2 className="text-2xl font-serif font-bold text-[#1f231d] mt-1">
                Active Typeface: <span className="text-[#736046]">{activeSavedFont}</span>
              </h2>
              <p className="text-sm text-[#42463b] mt-1">
                Choose from the 10 curated architectural typefaces. Changes apply instantly across customer estimates, headers, and buttons.
              </p>
            </div>

            <button
              onClick={handleSaveTypography}
              disabled={saving || loading || selectedFont === activeSavedFont}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-bold tracking-wider uppercase transition-all ${
                selectedFont !== activeSavedFont
                  ? 'btn-admin-primary'
                  : 'bg-[#ebe8df] text-[#42463b] cursor-not-allowed border border-[#dcd7cb]'
              }`}
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{selectedFont !== activeSavedFont ? 'Apply & Save Font' : 'Active Font Saved'}</span>
                </>
              )}
            </button>
          </div>

          {/* Live Interactive Specimen Preview */}
          <div className="pt-6">
            <div className="flex items-center justify-between text-xs font-bold tracking-wider uppercase text-[#42463b] mb-3">
              <span className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#736046]" />
                Live Specimen Preview — {currentFontDef.name}
              </span>
              <span className="text-xs text-[#736046] lowercase italic">CSS: {currentFontDef.fontFamilyCSS}</span>
            </div>

            <div
              className="p-6 sm:p-8 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg transition-all"
              style={{ fontFamily: currentFontDef.fontFamilyCSS }}
            >
              <div className="text-xs font-semibold tracking-[0.25em] uppercase text-[#736046] mb-2">
                ESTIMATOR SAMPLE DISPLAY
              </div>
              <div className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#1f231d] leading-tight mb-4">
                {sampleCustomText}
              </div>
              <p className="text-base sm:text-lg text-[#42463b] max-w-2xl leading-relaxed mb-6">
                Discover an indicative architectural investment shaped around the way you live. Tailored ballpark estimates and curated finish levels designed for high-calibre residences.
              </p>

              {/* Sample Action Buttons in the active font */}
              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#dcd7cb]/80">
                <div className="px-5 py-2.5 bg-[#1f231d] text-white rounded text-xs font-bold tracking-wider uppercase shadow-sm">
                  Continue to Space Type
                </div>
                <div className="px-5 py-2.5 bg-[#ffffff] text-[#1f231d] border border-[#dcd7cb] rounded text-xs font-bold tracking-wider uppercase">
                  Explore Finish Galleries
                </div>
                <div className="text-xs text-[#42463b] pl-2 font-medium">
                  Numbers: 1 BHK · 2 BHK · 3 BHK · 4 BHK+ · ₹ 1,40,00,000
                </div>
              </div>
            </div>

            {/* Custom Preview Text Input */}
            <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <label htmlFor="custom-preview-text" className="text-xs font-bold uppercase tracking-wider text-[#42463b] shrink-0">
                Test Text:
              </label>
              <input
                id="custom-preview-text"
                type="text"
                value={sampleCustomText}
                onChange={(e) => setSampleCustomText(e.target.value)}
                placeholder="Enter sample phrase to preview..."
                className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#dcd7cb] rounded-md focus:border-[#736046] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* The 10 Font Cards in Required Order */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-serif font-bold text-[#1f231d]">
              Curated Architectural Typefaces (10 Available)
            </h3>
            <span className="text-xs font-bold tracking-wider uppercase text-[#736046]">
              Order Preserved
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SUPPORTED_FONTS.map((font: FontOption) => {
              const isSelected = selectedFont === font.name
              const isSaved = activeSavedFont === font.name

              return (
                <div
                  key={font.id}
                  onClick={() => handleFontSelect(font.name)}
                  className={`relative p-5 rounded-xl border-2 cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[#1f231d] bg-white shadow-md'
                      : 'border-[#dcd7cb] bg-[#ffffff] hover:border-[#736046] hover:bg-[#faf9f5]'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#ebe8df] text-[#1f231d] text-xs font-bold flex items-center justify-center">
                        {font.order}
                      </span>
                      <span className="text-base font-bold text-[#1f231d]">{font.name}</span>
                      {font.isDefault && (
                        <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded bg-[#ebe8df] text-[#42463b]">
                          Default
                        </span>
                      )}
                      {isSaved && (
                        <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                          Active Saved
                        </span>
                      )}
                    </div>

                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'border-[#1f231d] bg-[#1f231d] text-white'
                          : 'border-[#dcd7cb] bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                  </div>

                  {/* Specimen sample inside the card */}
                  <div
                    className="p-3 bg-[#f7f5f0] border border-[#ebe8df] rounded-lg mt-2"
                    style={{ fontFamily: font.fontFamilyCSS }}
                  >
                    <div className="text-lg font-bold text-[#1f231d] tracking-tight">
                      {font.name} — Architecture & Interiors
                    </div>
                    <div className="text-xs text-[#42463b] mt-1 line-clamp-1">
                      ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-[#736046]">
                    <span className="font-mono truncate max-w-[240px]">
                      {font.fontFamilyCSS.split(',')[0]}
                    </span>
                    <span className="font-semibold uppercase tracking-wider text-[10px]">
                      {font.googleFontUrl ? 'Web Font' : 'System Safe'}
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
