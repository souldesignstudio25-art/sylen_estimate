import type { FontOption } from './fonts'

const fontLoadPromises = new Map<string, Promise<{ ok: boolean; error?: string }>>()

/**
 * Loads a curated font's external CSS stylesheet cleanly without duplicate <link> tags.
 * Verifies webfont availability gracefully via link onload/onerror and document.fonts.
 */
export function loadFontStylesheet(font: FontOption): Promise<{ ok: boolean; error?: string }> {
  if (typeof document === 'undefined' || !font.googleFontUrl) {
    return Promise.resolve({ ok: true })
  }

  const cached = fontLoadPromises.get(font.id)
  if (cached) {
    return cached
  }

  const promise = new Promise<{ ok: boolean; error?: string }>((resolve) => {
    const existing = document.querySelector<HTMLLinkElement>(`link[data-font-id="${font.id}"]`)

    const verifyLoaded = async () => {
      if (font.webFontFamilyName && typeof document.fonts?.load === 'function') {
        try {
          await document.fonts.load(`400 16px "${font.webFontFamilyName}"`)
        } catch {
          // Even if document.fonts.load rejects in restricted headless envs, stylesheet loaded
        }
      }
      resolve({ ok: true })
    }

    if (existing) {
      if (existing.dataset.loadState === 'error') {
        resolve({ ok: false, error: `Failed to load web font stylesheet for ${font.name}.` })
        return
      }
      if (existing.sheet || existing.dataset.loadState === 'loaded') {
        void verifyLoaded()
        return
      }
      existing.addEventListener('load', () => {
        existing.dataset.loadState = 'loaded'
        void verifyLoaded()
      })
      existing.addEventListener('error', () => {
        existing.dataset.loadState = 'error'
        resolve({ ok: false, error: `Failed to load web font stylesheet for ${font.name}.` })
      })
      return
    }

    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = font.googleFontUrl!
    link.setAttribute('data-font-id', font.id)

    link.onload = () => {
      link.dataset.loadState = 'loaded'
      void verifyLoaded()
    }
    link.onerror = () => {
      link.dataset.loadState = 'error'
      fontLoadPromises.delete(font.id)
      resolve({ ok: false, error: `Could not load ${font.name} stylesheet from Google Fonts.` })
    }

    document.head.appendChild(link)
  })

  fontLoadPromises.set(font.id, promise)
  return promise
}

export function applyGlobalFontVariable(font: FontOption): void {
  if (typeof document === 'undefined') return
  document.documentElement.style.setProperty('--app-font-family', font.fontFamilyCSS)
  document.documentElement.setAttribute('data-active-font', font.name)
}
