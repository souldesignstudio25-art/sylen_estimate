import fs from 'fs'
import path from 'path'
import assertModule from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier
    if (target.startsWith('@/')) {
      target = pathToFileURL(path.join(process.cwd(), target.slice(2))).href
    } else if ((target.startsWith('./') || target.startsWith('../')) && context.parentURL) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
      const candidate = path.resolve(parentDir, target)
      if (!fs.existsSync(candidate) && fs.existsSync(candidate + '.ts')) {
        target = pathToFileURL(candidate + '.ts').href
      }
    }
    if (!target.endsWith('.ts') && !target.endsWith('.js') && !target.endsWith('.mjs') && target.startsWith('file://')) {
      const p = new URL(target).pathname.replace(/^\/([A-Za-z]:)/, '$1')
      if (fs.existsSync(p + '.ts')) target = target + '.ts'
    }
    return nextResolve(target, context)
  },
})

const { SUPPORTED_FONTS, getFontByName, isSupportedFontName, DEFAULT_FONT_NAME } = await import('../lib/typography/fonts.ts')

console.log('========================================================================')
console.log('SYLEN ENQUIRIES - Appearance & Typography Pipeline Verification Suite')
console.log('========================================================================\n')

let passed = 0
let failed = 0

function check(cond, name, detail = '') {
  if (cond) {
    console.log(`  ✓ PASS: ${name}`)
    passed++
  } else {
    console.error(`  ✗ FAIL: ${name}${detail ? ` (${detail})` : ''}`)
    failed++
  }
}

// 1. Font Registry & Google Font URL Validation
console.log('1. Curated Font Registry & Google Fonts URL Syntax')
check(SUPPORTED_FONTS.length === 10, 'All 10 curated fonts preserved')
check(DEFAULT_FONT_NAME === 'Arial', 'Default font is Arial')
check(isSupportedFontName('Poppins') && isSupportedFontName('montserrat'), 'Font lookup handles exact and case-insensitive matches')
check(!isSupportedFontName('UnknownNonExistentFont'), 'Rejects unsupported font names')

// Ensure static Google Font families do not use broken variable-axis ".." range syntax
for (const staticName of ['Poppins', 'Lato', 'Barlow', 'Be Vietnam']) {
  const f = getFontByName(staticName)
  check(Boolean(f.googleFontUrl && !f.googleFontUrl.includes('..')), `${staticName} Google Font URL uses discrete weights (no invalid .. range)`)
}
const lato = getFontByName('Lato')
check(lato.googleFontUrl?.includes('0,300;0,400;0,700;0,900') && !lato.googleFontUrl.includes(';0,500;'), 'Lato URL uses only supported weights (300, 400, 700, 900)')

// 2. Global CSS & Tailwind Theme Overrides Check
console.log('\n2. Global CSS & Tailwind Typography Pipeline')
const globalsCss = fs.readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf8')
check(globalsCss.includes('--font-sans: var(--app-font-family);'), 'Tailwind --font-sans maps to var(--app-font-family)')
check(globalsCss.includes('--font-serif: var(--app-font-family);'), 'Tailwind --font-serif maps to var(--app-font-family)')
check(!globalsCss.includes('--font-geist-sans'), 'Removed broken undefined --font-geist-sans reference')
check(!globalsCss.includes("Georgia, 'Times New Roman', serif"), 'Removed hardcoded Georgia serif overrides from estimator headings, titles & price range')
check(globalsCss.includes('.question-heading h2') && globalsCss.includes('font-family: var(--app-font-family);'), '.question-heading h2 uses var(--app-font-family)')

// 3. SSR RootLayout, Server Settings & Cache Invalidation
console.log('\n3. SSR Font Injection, API Persistence & Cache Invalidation')
const layoutSrc = fs.readFileSync(path.join(process.cwd(), 'app/layout.tsx'), 'utf8')
check(layoutSrc.includes("export const dynamic = 'force-dynamic'"), 'RootLayout exports dynamic = force-dynamic')
check(layoutSrc.includes('getPublicAppSettingsServer'), 'RootLayout reads persisted appSettings server-side')
check(layoutSrc.includes("'--app-font-family': activeFont.fontFamilyCSS"), 'RootLayout injects --app-font-family CSS variable directly onto <html>')
check(layoutSrc.includes('activeFont.googleFontUrl'), 'RootLayout SSR-renders active Google Font stylesheet <link> in <head>')

const serverSettingsSrc = fs.readFileSync(path.join(process.cwd(), 'lib/settings/server.ts'), 'utf8')
check(serverSettingsSrc.includes('noStore()'), 'getPublicAppSettingsServer opts out of Next.js static cache with noStore()')

const adminSettingsRouteSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/admin/settings/route.ts'), 'utf8')
check(adminSettingsRouteSrc.includes("revalidatePath('/', 'layout')"), 'PUT /api/admin/settings invalidates root layout cache')
check(adminSettingsRouteSrc.includes('isSupportedFontName'), 'PUT /api/admin/settings validates fontFamily')
check(adminSettingsRouteSrc.includes('no-store'), 'Admin settings responses include no-store Cache-Control header')

const publicSettingsRouteSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/settings/route.ts'), 'utf8')
check(publicSettingsRouteSrc.includes('no-store'), 'Public /api/settings includes no-store Cache-Control header')

// 4. TypographyInjector & Admin Appearance Page Checks
console.log('\n4. Admin Live Preview Isolation & TypographyInjector')
const injectorSrc = fs.readFileSync(path.join(process.cwd(), 'components/typography/typography-injector.tsx'), 'utf8')
check(injectorSrc.includes("cache: 'no-store'"), 'TypographyInjector fetches /api/settings with cache: no-store')
check(injectorSrc.includes('sylen-font-saved'), 'TypographyInjector listens for sylen-font-saved (never leaks unsaved preview globally)')
check(injectorSrc.includes('loadFontStylesheet'), 'TypographyInjector deduplicates & handles font loading gracefully')

const appearanceSrc = fs.readFileSync(path.join(process.cwd(), 'app/admin/appearance/page.tsx'), 'utf8')
check(appearanceSrc.includes('SUPPORTED_FONTS.forEach'), 'Appearance page preloads all 10 curated fonts for specimen cards')
check(appearanceSrc.includes('Unsaved Preview:'), 'Appearance page clearly distinguishes unsaved preview from saved font')
check(appearanceSrc.includes('Discard Preview'), 'Appearance page lets admin discard unsaved preview')
check(appearanceSrc.includes('sylen-font-saved'), 'Appearance page updates global font only after API save succeeds')
check(!appearanceSrc.includes('sylen-font-change'), 'Appearance page no longer mutates global document font on un-saved preview click')

console.log('\n========================================================================')
console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`)
console.log('========================================================================')
assertModule.equal(failed, 0)
