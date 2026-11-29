'use client'

import { useEffect } from 'react'
import { getFontByName } from '@/lib/typography/fonts'

interface TypographyInjectorProps {
  initialFontFamily?: string
}

export function TypographyInjector({ initialFontFamily = 'Arial' }: TypographyInjectorProps) {
  useEffect(() => {
    async function applyFont() {
      let fontName = initialFontFamily
      try {
        const res = await fetch('/api/settings', { cache: 'no-store' })
        const json = await res.json()
        if (json.success && json.data?.fontFamily) {
          fontName = json.data.fontFamily
        }
      } catch {
        // Fallback to initial
      }

      const fontDef = getFontByName(fontName)
      document.documentElement.style.setProperty('--app-font-family', fontDef.fontFamilyCSS)

      if (fontDef.googleFontUrl) {
        const existingLink = document.querySelector(`link[data-font-id="${fontDef.id}"]`)
        if (!existingLink) {
          const link = document.createElement('link')
          link.rel = 'stylesheet'
          link.href = fontDef.googleFontUrl
          link.setAttribute('data-font-id', fontDef.id)
          document.head.appendChild(link)
        }
      }
    }

    applyFont()

    // Listen for custom event when admin changes font in real-time
    const handleFontChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>
      if (customEvent.detail) {
        const fontDef = getFontByName(customEvent.detail)
        document.documentElement.style.setProperty('--app-font-family', fontDef.fontFamilyCSS)
        if (fontDef.googleFontUrl) {
          const existing = document.querySelector(`link[data-font-id="${fontDef.id}"]`)
          if (!existing) {
            const link = document.createElement('link')
            link.rel = 'stylesheet'
            link.href = fontDef.googleFontUrl
            link.setAttribute('data-font-id', fontDef.id)
            document.head.appendChild(link)
          }
        }
      }
    }

    window.addEventListener('sylen-font-change', handleFontChange)
    return () => window.removeEventListener('sylen-font-change', handleFontChange)
  }, [initialFontFamily])

  return null
}
