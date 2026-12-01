'use client'

import { useEffect } from 'react'
import { DEFAULT_FONT_NAME, getFontByName } from '@/lib/typography/fonts'
import { applyGlobalFontVariable, loadFontStylesheet } from '@/lib/typography/client'

interface TypographyInjectorProps {
  initialFontFamily?: string
}

export function TypographyInjector({ initialFontFamily = DEFAULT_FONT_NAME }: TypographyInjectorProps) {
  useEffect(() => {
    let active = true

    async function applyAndSyncFont(fetchLatest: boolean) {
      let fontName = initialFontFamily

      if (fetchLatest) {
        try {
          const res = await fetch('/api/settings', { cache: 'no-store' })
          const json = await res.json()
          if (json.success && json.data?.fontFamily) {
            fontName = json.data.fontFamily
          }
        } catch {
          // Keep SSR initialFontFamily if network call fails
        }
      }

      if (!active) return
      const fontDef = getFontByName(fontName)
      applyGlobalFontVariable(fontDef)
      const loadRes = await loadFontStylesheet(fontDef)
      if (!loadRes.ok && fontDef.googleFontUrl) {
        console.warn(loadRes.error)
      }
    }

    // Apply SSR font immediately, then sync latest persisted font from /api/settings
    void applyAndSyncFont(false)
    void applyAndSyncFont(true)

    const handleFontSaved = (e: Event) => {
      const customEvent = e as CustomEvent<string>
      if (customEvent.detail) {
        const fontDef = getFontByName(customEvent.detail)
        applyGlobalFontVariable(fontDef)
        void loadFontStylesheet(fontDef)
      }
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void applyAndSyncFont(true)
      }
    }

    window.addEventListener('sylen-font-saved', handleFontSaved)
    window.addEventListener('focus', handleVisibilityOrFocus)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)

    return () => {
      active = false
      window.removeEventListener('sylen-font-saved', handleFontSaved)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
    }
  }, [initialFontFamily])

  return null
}
