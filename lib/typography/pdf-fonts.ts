import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { PDFDocument, PDFFont } from 'pdf-lib'
import { StandardFonts } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { DEFAULT_FONT_NAME, getFontByName, type FontOption } from './fonts'

export type PdfFontWeight = 400 | 500 | 600 | 700

export interface ResolvedPdfFontSet {
  regular: PDFFont
  medium: PDFFont
  semibold: PDFFont
  bold: PDFFont
  symbolRegular: PDFFont
  symbolBold: PDFFont
  requestedFont: string
  appliedFont: string
  usedFallback: boolean
  fallbackReason?: string
  loadedWeights: PdfFontWeight[]
}

interface FontWeightBuffers {
  400: Uint8Array
  500?: Uint8Array
  600?: Uint8Array
  700: Uint8Array
  versionTag: string
}

declare global {
  // eslint-disable-next-line no-var
  var __pdfFontBuffersCache: Map<string, FontWeightBuffers> | undefined
  // eslint-disable-next-line no-var
  var __pdfFontInflightCache: Map<string, Promise<FontWeightBuffers | null>> | undefined
}

const FONT_DISK_CACHE_DIR = path.join(os.tmpdir(), 'sylen-pdf-fonts-v1')

function getMemoryCache(): Map<string, FontWeightBuffers> {
  if (!globalThis.__pdfFontBuffersCache) {
    globalThis.__pdfFontBuffersCache = new Map()
  }
  return globalThis.__pdfFontBuffersCache
}

function getInflightCache(): Map<string, Promise<FontWeightBuffers | null>> {
  if (!globalThis.__pdfFontInflightCache) {
    globalThis.__pdfFontInflightCache = new Map()
  }
  return globalThis.__pdfFontInflightCache
}

function getVersionKey(font: FontOption): string {
  return crypto
    .createHash('sha1')
    .update(`${font.id}|${font.googleFontUrl || ''}|${(font.pdfWeights || []).join(',')}`)
    .digest('hex')
    .slice(0, 12)
}

function readLocalFontBytes(fileName: string): Uint8Array | null {
  const p = path.join(process.cwd(), 'public/fonts', fileName)
  if (!fs.existsSync(p)) return null
  return new Uint8Array(fs.readFileSync(p))
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Parses @font-face blocks from Google Fonts CSS2 response (with curl UA returning .ttf URLs)
 * and extracts weight -> .ttf URL mappings.
 */
function parseGoogleFontTtfUrls(css: string): Map<number, string> {
  const map = new Map<number, string>()
  const blocks = css.matchAll(/@font-face\s*\{([^}]+)\}/g)
  for (const match of blocks) {
    const body = match[1] || ''
    const styleMatch = body.match(/font-style:\s*([^;\s]+)/i)
    if (styleMatch && styleMatch[1]?.toLowerCase() !== 'normal') continue

    const weightMatch = body.match(/font-weight:\s*(\d+)/i)
    const urlMatch = body.match(/url\((https:\/\/[^)]+\.ttf)\)/i)
    if (weightMatch && urlMatch && urlMatch[1]) {
      const weight = Number(weightMatch[1])
      if (!map.has(weight)) {
        map.set(weight, urlMatch[1])
      }
    }
  }
  return map
}

function buildPdfCssUrl(font: FontOption): string | null {
  if (!font.webFontFamilyName || !font.pdfWeights || font.pdfWeights.length === 0) {
    return null
  }
  const weightsParam = font.pdfWeights.join(';')
  const familyParam = `${font.webFontFamilyName.replace(/\s+/g, '+')}:wght@${weightsParam}`
  return `https://fonts.googleapis.com/css2?family=${familyParam}`
}

async function resolveGoogleFontTtfBuffers(font: FontOption): Promise<FontWeightBuffers | null> {
  const cacheKey = `${font.id}:${getVersionKey(font)}`
  const memCache = getMemoryCache()
  const cached = memCache.get(cacheKey)
  if (cached) return cached

  const diskDir = path.join(FONT_DISK_CACHE_DIR, cacheKey)
  const disk400 = path.join(diskDir, '400.ttf')
  const disk700 = path.join(diskDir, '700.ttf')
  if (fs.existsSync(disk400) && fs.existsSync(disk700)) {
    const buf400 = new Uint8Array(fs.readFileSync(disk400))
    const buf700 = new Uint8Array(fs.readFileSync(disk700))
    const buf500 = fs.existsSync(path.join(diskDir, '500.ttf'))
      ? new Uint8Array(fs.readFileSync(path.join(diskDir, '500.ttf')))
      : undefined
    const buf600 = fs.existsSync(path.join(diskDir, '600.ttf'))
      ? new Uint8Array(fs.readFileSync(path.join(diskDir, '600.ttf')))
      : undefined
    const loaded: FontWeightBuffers = {
      400: buf400,
      500: buf500,
      600: buf600,
      700: buf700,
      versionTag: cacheKey,
    }
    memCache.set(cacheKey, loaded)
    return loaded
  }

  const inflight = getInflightCache()
  const existingPromise = inflight.get(cacheKey)
  if (existingPromise) return existingPromise

  const promise = (async (): Promise<FontWeightBuffers | null> => {
    try {
      const cssUrl = buildPdfCssUrl(font)
      if (!cssUrl) return null

      // Google Fonts returns TTF font binaries when requested with a non-WOFF2 User-Agent
      const cssRes = await fetchWithTimeout(cssUrl, {
        headers: { 'User-Agent': 'curl/8.0.0' },
      })
      if (!cssRes.ok) {
        console.warn(`[pdf-fonts] Google Fonts CSS HTTP ${cssRes.status} for ${font.name}`)
        return null
      }

      const cssText = await cssRes.text()
      const weightUrls = parseGoogleFontTtfUrls(cssText)
      const url400 = weightUrls.get(400)
      const url700 = weightUrls.get(700) || url400
      if (!url400 || !url700) {
        console.warn(`[pdf-fonts] Missing regular/bold TTF URLs for ${font.name}`)
        return null
      }

      const downloadWeight = async (w: number, u?: string): Promise<Uint8Array | undefined> => {
        if (!u) return undefined
        const res = await fetchWithTimeout(u)
        if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${font.name} weight ${w}`)
        return new Uint8Array(await res.arrayBuffer())
      }

      const [buf400, buf500, buf600, buf700] = await Promise.all([
        downloadWeight(400, url400),
        downloadWeight(500, weightUrls.get(500)),
        downloadWeight(600, weightUrls.get(600)),
        url700 === url400 ? Promise.resolve(undefined) : downloadWeight(700, url700),
      ])

      if (!buf400) return null
      const final700 = buf700 || buf400

      const result: FontWeightBuffers = {
        400: buf400,
        500: buf500,
        600: buf600,
        700: final700,
        versionTag: cacheKey,
      }

      memCache.set(cacheKey, result)

      try {
        fs.mkdirSync(diskDir, { recursive: true })
        fs.writeFileSync(path.join(diskDir, '400.ttf'), buf400)
        if (buf500) fs.writeFileSync(path.join(diskDir, '500.ttf'), buf500)
        if (buf600) fs.writeFileSync(path.join(diskDir, '600.ttf'), buf600)
        fs.writeFileSync(path.join(diskDir, '700.ttf'), final700)
      } catch {
        // Non-fatal if temp directory is read-only
      }

      return result
    } catch (err) {
      console.warn(
        `[pdf-fonts] Could not fetch TTF binaries for ${font.name}; using embedded fallback:`,
        err instanceof Error ? err.message : err
      )
      return null
    } finally {
      inflight.delete(cacheKey)
    }
  })()

  inflight.set(cacheKey, promise)
  return promise
}

/**
 * Resolves and embeds the saved typography font family (plus symbol-safe fallback fonts for ₹ and ✓)
 * directly into the provided pdf-lib PDFDocument.
 */
export async function resolveAndEmbedPdfFonts(
  doc: PDFDocument,
  requestedFontName?: string
): Promise<ResolvedPdfFontSet> {
  doc.registerFontkit(fontkit)

  const targetFont = getFontByName(requestedFontName || DEFAULT_FONT_NAME)

  // Always embed local Segoe UI as our symbol-safe font (contains ₹ U+20B9 and ✓ U+2713) and reliable local fallback
  const segoeRegBytes = readLocalFontBytes('segoeui.ttf')
  const segoeBoldBytes = readLocalFontBytes('segoeuib.ttf')

  let symbolRegular: PDFFont
  let symbolBold: PDFFont

  if (segoeRegBytes && segoeBoldBytes) {
    symbolRegular = await doc.embedFont(segoeRegBytes, { subset: true })
    symbolBold = await doc.embedFont(segoeBoldBytes, { subset: true })
  } else {
    symbolRegular = await doc.embedFont(StandardFonts.Helvetica)
    symbolBold = await doc.embedFont(StandardFonts.HelveticaBold)
  }

  // Attempt dynamic Google Font TTF embedding when the selected font provides webfont assets
  if (targetFont.googleFontUrl && targetFont.pdfWeights && targetFont.pdfWeights.length > 0) {
    const buffers = await resolveGoogleFontTtfBuffers(targetFont)
    if (buffers) {
      try {
        const regular = await doc.embedFont(buffers[400], { subset: true })
        const bold = await doc.embedFont(buffers[700], { subset: true })
        const medium = buffers[500] ? await doc.embedFont(buffers[500], { subset: true }) : regular
        const semibold = buffers[600] ? await doc.embedFont(buffers[600], { subset: true }) : bold

        const loadedWeights: PdfFontWeight[] = [400]
        if (buffers[500]) loadedWeights.push(500)
        if (buffers[600]) loadedWeights.push(600)
        loadedWeights.push(700)

        return {
          regular,
          medium,
          semibold,
          bold,
          symbolRegular,
          symbolBold,
          requestedFont: targetFont.name,
          appliedFont: targetFont.name,
          usedFallback: false,
          loadedWeights,
        }
      } catch (embedErr) {
        console.warn(
          `[pdf-fonts] Failed to embed TTF font ${targetFont.name}, reverting to local fallback:`,
          embedErr
        )
      }
    }
  }

  // Documented fallback for local-only OS fonts (Arial, Helvetica World, Univers, Alibaba Sans)
  // or when external Google Font download fails/is offline.
  const fallbackReason = targetFont.googleFontUrl
    ? `External webfont assets for ${targetFont.name} could not be downloaded; embedded ${segoeRegBytes ? 'Segoe UI' : 'Helvetica'} fallback used.`
    : `${targetFont.name} is a local system font without downloadable PDF TTF assets; embedded ${segoeRegBytes ? 'Segoe UI' : 'Helvetica'} fallback used.`

  console.info(`[pdf-fonts] ${fallbackReason}`)

  return {
    regular: symbolRegular,
    medium: symbolRegular,
    semibold: symbolBold,
    bold: symbolBold,
    symbolRegular,
    symbolBold,
    requestedFont: targetFont.name,
    appliedFont: segoeRegBytes ? 'Segoe UI (Fallback)' : 'Helvetica (Fallback)',
    usedFallback: true,
    fallbackReason,
    loadedWeights: [400, 700],
  }
}

/**
 * Checks whether an embedded pdf-lib PDFFont supports the Unicode code point.
 */
export function fontSupportsCodePoint(font: PDFFont, codePoint: number): boolean {
  try {
    const internal = font as unknown as {
      embedder?: { font?: { hasGlyphForCodePoint?: (cp: number) => boolean } }
    }
    const fkFont = internal.embedder?.font
    if (fkFont && typeof fkFont.hasGlyphForCodePoint === 'function') {
      return fkFont.hasGlyphForCodePoint(codePoint)
    }
    // Standard Helvetica / WinAnsi: check encoding safely
    font.encodeText(String.fromCodePoint(codePoint))
    return true
  } catch {
    return false
  }
}
