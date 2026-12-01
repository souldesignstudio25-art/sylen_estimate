import fs from 'fs'
import path from 'path'
import assertModule from 'node:assert/strict'
import { spawn } from 'child_process'
import sharp from 'sharp'
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib'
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

const { generateEstimatePdfBuffer } = await import('../lib/exterior/pdf-engine.ts')

const ARTIFACT_DIR = 'C:/Users/adith/.gemini/antigravity/brain/5092763c-65d7-4604-b19c-7eb5034602d3'
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

let passed = 0
let failed = 0
function check(cond, label, detail = '') {
  if (cond) {
    console.log(`  ✓ PASS: ${label}`)
    passed++
  } else {
    console.error(`  ✗ FAIL: ${label}${detail ? ` (${detail})` : ''}`)
    failed++
  }
}

async function inspectEmbeddedFontNames(pdfBytes) {
  const doc = await PDFDocument.load(pdfBytes)
  const baseFonts = new Set()
  const baseFontKey = PDFName.of('BaseFont')
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      const bf = obj.get(baseFontKey)
      if (bf) {
        baseFonts.add(bf.toString().replace(/^\//, ''))
      }
    }
  }
  return {
    pageCount: doc.getPageCount(),
    baseFonts: [...baseFonts],
  }
}

console.log('========================================================================')
console.log('SYLEN DESIGNS - Synchronized PDF Typography Verification Suite')
console.log('========================================================================\n')

// Build 4 sample estimate records (all 4 service flows) + multi-page stress test
const interiorEstimate = {
  estimateId: 'est_int_typo_test',
  fullName: 'Vikramaditya & Lakshmi Narayanan',
  email: 'vikram.narayanan@example.com',
  mobileNumber: '+91 94479 19573',
  projectCategory: 'interior',
  spaceSelectionMode: 'custom',
  selectedSpaces: ['living_room', 'kitchen', 'bedroom'],
  interiorRoomQuantities: { living_room: 1, kitchen: 2, bedroom: 3 },
  projectType: 'whole-renovation',
  finishLevel: 'premium',
  estimatedMinPrice: 1350000,
  estimatedMaxPrice: 2250000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    category: 'interior',
    projectScope: 'Whole Renovation',
    finishLevel: 'premium',
    combinationDiscountPercent: 10,
    interiorSelectedRooms: [
      { spaceId: 'living_room', name: 'Living Room (Hall)', quantity: 1, areaPerUnit: 220, totalArea: 220, minPrice: 220000, maxPrice: 380000 },
      { spaceId: 'kitchen', name: 'Modular Kitchen & Service', quantity: 2, areaPerUnit: 110, totalArea: 220, minPrice: 520000, maxPrice: 880000 },
      { spaceId: 'bedroom', name: 'Master & Guest Bedrooms', quantity: 3, areaPerUnit: 140, totalArea: 420, minPrice: 540000, maxPrice: 960000 },
    ],
  },
}

const customExtEstimate = {
  estimateId: 'est_ext_cust_typo_test',
  fullName: 'Dr. Meenakshi Sundaram',
  email: 'meenakshi@example.com',
  mobileNumber: '+91 94479 19573',
  projectCategory: 'exterior',
  exteriorService: 'customization-rooms',
  exteriorPackageTier: 'premium',
  estimatedMinPrice: 1540000,
  estimatedMaxPrice: 1760000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    exteriorService: 'customization-rooms',
    exteriorPackageTier: 'premium',
    customizationRooms: {
      netRoomArea: 480,
      enclosedArea: 380,
      coveredArea: 60,
      openToSkyArea: 40,
      allowancePercent: 20,
      wallCirculationAllowanceArea: 76,
      estimatedBuiltUpArea: 550,
      minRate: 2800,
      maxRate: 3200,
      minCustomizationCost: 1540000,
      maxCustomizationCost: 1760000,
      selectedRooms: [
        { name: 'Living Room', quantity: 1, areaPerUnit: 200, totalArea: 200, isEnclosed: true },
        { name: 'Master Suite', quantity: 1, areaPerUnit: 180, totalArea: 180, isEnclosed: true },
        { name: 'Verandah / Sit-out', quantity: 1, areaPerUnit: 60, totalArea: 60, isCovered: true },
        { name: 'Internal Courtyard', quantity: 1, areaPerUnit: 40, totalArea: 40, isOpenToSky: true },
      ],
    },
  },
}

const constrExtEstimate = {
  estimateId: 'est_ext_constr_typo_test',
  fullName: 'Raghavendra & Shreya Nair',
  email: 'raghavendra.nair@example.com',
  mobileNumber: '+91 94479 19573',
  projectCategory: 'exterior',
  exteriorService: 'construction-cost',
  exteriorPackageTier: 'standard',
  exteriorTotalArea: 2400,
  estimatedMinPrice: 5760000,
  estimatedMaxPrice: 6240000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    exteriorService: 'construction-cost',
    exteriorPackageTier: 'standard',
    constructionCost: {
      totalSquareFootage: 2400,
      packageTier: 'standard',
      minRate: 2400,
      maxRate: 2600,
      minQuotation: 5760000,
      maxQuotation: 6240000,
    },
  },
}

const designExtEstimate = {
  estimateId: 'est_ext_design_typo_test',
  fullName: 'Arjun & Kavitha Menon',
  email: 'arjun.menon@example.com',
  mobileNumber: '+91 94479 19573',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  exteriorPackageTier: 'basic',
  exteriorTotalArea: 1500,
  estimatedMinPrice: 45000,
  estimatedMaxPrice: 75000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    exteriorService: 'design-cost',
    exteriorPackageTier: 'basic',
    designCost: {
      packageTier: 'basic',
      packageName: 'Basic Design',
      totalSquareFootage: 1500,
      minRate: 30,
      maxRate: 50,
      minDesignFee: 45000,
      maxDesignFee: 75000,
      deliverables: [
        '3D Architectural Renders & Facade Elevation Studies',
        '2D Municipal Approval & Working Drawings',
        'Basic Structural Layout & Schematic Grid',
      ],
    },
  },
}

// Multi-page test (22 rooms -> overflows page 1 cleanly onto page 2 with BEIGE.pdf)
const multiPageEstimate = {
  ...customExtEstimate,
  estimateId: 'est_multipage_poppins',
  calculationBreakdown: {
    ...customExtEstimate.calculationBreakdown,
    customizationRooms: {
      ...customExtEstimate.calculationBreakdown.customizationRooms,
      selectedRooms: Array.from({ length: 24 }, (_, idx) => ({
        name: `Architectural Zone ${idx + 1}`,
        quantity: 1,
        areaPerUnit: 120,
        totalArea: 120,
        isEnclosed: true,
      })),
    },
  },
}

// 1. Test Font Family 1: Montserrat across all 4 PDF types
console.log('1. Testing Font 1: Montserrat across all 4 Estimate PDF types')
const montserratDesignPdf = await generateEstimatePdfBuffer(designExtEstimate, { fontFamily: 'Montserrat' })
const montserratDesignPath = path.join(ARTIFACT_DIR, 'pdf_design_montserrat.pdf')
fs.writeFileSync(montserratDesignPath, montserratDesignPdf)

const montDesignMeta = await inspectEmbeddedFontNames(montserratDesignPdf)
check(
  montDesignMeta.baseFonts.some((f) => f.includes('Montserrat')),
  `Design Cost PDF embeds Montserrat fonts (${montDesignMeta.baseFonts.filter((f) => f.includes('Montserrat')).join(', ')})`
)

const montInteriorMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(interiorEstimate, { fontFamily: 'Montserrat' }))
check(montInteriorMeta.baseFonts.some((f) => f.includes('Montserrat')), 'Interior PDF embeds Montserrat fonts')

const montCustomMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(customExtEstimate, { fontFamily: 'Montserrat' }))
check(montCustomMeta.baseFonts.some((f) => f.includes('Montserrat')), 'Exterior Customization Cost PDF embeds Montserrat fonts')

const montConstrMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(constrExtEstimate, { fontFamily: 'Montserrat' }))
check(montConstrMeta.baseFonts.some((f) => f.includes('Montserrat')), 'Exterior Construction Cost PDF embeds Montserrat fonts')

// 2. Test Font Family 2: Poppins across all 4 PDF types + Multi-page + Barlow (lacks ₹ -> symbol fallback test)
console.log('\n2. Testing Font 2: Poppins & Font 3: Barlow (₹ glyph fallback) + Multi-page')
const poppinsDesignPdf = await generateEstimatePdfBuffer(designExtEstimate, { fontFamily: 'Poppins' })
const poppinsDesignPath = path.join(ARTIFACT_DIR, 'pdf_design_poppins.pdf')
fs.writeFileSync(poppinsDesignPath, poppinsDesignPdf)

const popDesignMeta = await inspectEmbeddedFontNames(poppinsDesignPdf)
check(
  popDesignMeta.baseFonts.some((f) => f.includes('Poppins')),
  `Design Cost PDF embeds Poppins fonts (${popDesignMeta.baseFonts.filter((f) => f.includes('Poppins')).join(', ')})`
)

const popInteriorMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(interiorEstimate, { fontFamily: 'Poppins' }))
check(popInteriorMeta.baseFonts.some((f) => f.includes('Poppins')), 'Interior PDF embeds Poppins fonts')

const popCustomMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(customExtEstimate, { fontFamily: 'Poppins' }))
check(popCustomMeta.baseFonts.some((f) => f.includes('Poppins')), 'Exterior Customization Cost PDF embeds Poppins fonts')

const popConstrMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(constrExtEstimate, { fontFamily: 'Poppins' }))
check(popConstrMeta.baseFonts.some((f) => f.includes('Poppins')), 'Exterior Construction Cost PDF embeds Poppins fonts')

const barlowConstrPdf = await generateEstimatePdfBuffer(constrExtEstimate, { fontFamily: 'Barlow' })
const barlowMeta = await inspectEmbeddedFontNames(barlowConstrPdf)
check(
  barlowMeta.baseFonts.some((f) => f.includes('Barlow')) && barlowMeta.baseFonts.some((f) => f.includes('SegoeUI')),
  'Barlow PDF embeds Barlow plus SegoeUI symbol fallback for ₹ and ✓'
)

const multiPagePdf = await generateEstimatePdfBuffer(multiPageEstimate, { fontFamily: 'Poppins' })
const multiPageMeta = await inspectEmbeddedFontNames(multiPagePdf)
check(multiPageMeta.pageCount >= 2 && multiPageMeta.baseFonts.some((f) => f.includes('Poppins')), `Multi-page PDF renders ${multiPageMeta.pageCount} pages cleanly with Poppins`)

// Verify earlier saved Montserrat PDF file remains unmodified on disk
const reReadMontMeta = await inspectEmbeddedFontNames(fs.readFileSync(montserratDesignPath))
check(
  reReadMontMeta.baseFonts.some((f) => f.includes('Montserrat')) && !reReadMontMeta.baseFonts.some((f) => f.includes('Poppins')),
  'Previously downloaded Montserrat PDF remains unchanged after switching to Poppins'
)

// 3. Fallback verification for system font without TTF download
console.log('\n3. Testing Fallback Handling (Arial / System Font)')
const fallbackMeta = await inspectEmbeddedFontNames(await generateEstimatePdfBuffer(designExtEstimate, { fontFamily: 'Arial' }))
check(fallbackMeta.baseFonts.some((f) => f.includes('SegoeUI')), 'Arial safely resolves to embedded SegoeUI local fallback')

// 4. Capture visual before-and-after PDF screenshots via Headless Edge
console.log('\n4. Rendering PDFs in Headless Edge for Before/After Visual Comparison')

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

const tempProfile = path.join(process.cwd(), '.edge-temp-pdf-vis')
const cdpPort = 9228
const edgeProc = spawn(
  EDGE_PATH,
  [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${tempProfile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1100,1500',
    'about:blank',
  ],
  { stdio: 'ignore' }
)

try {
  let target = null
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${cdpPort}/json/list`)
      const list = await r.json()
      target = list.find((t) => t.type === 'page')
      if (target?.webSocketDebuggerUrl) break
    } catch {}
    await sleep(300)
  }
  if (!target) throw new Error('Edge CDP failed to start')

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', rej)
  })
  let idCounter = 1
  const send = (method, params = {}) => {
    const id = idCounter++
    return new Promise((resolve, reject) => {
      const handler = (event) => {
        const msg = JSON.parse(event.data)
        if (msg.id === id) {
          ws.removeEventListener('message', handler)
          if (msg.error) reject(new Error(msg.error.message))
          else resolve(msg.result)
        }
      }
      ws.addEventListener('message', handler)
      ws.send(JSON.stringify({ id, method, params }))
    })
  }

  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1050,
    height: 1480,
    deviceScaleFactor: 1,
    mobile: false,
  })

  // Render Montserrat PDF
  await send('Page.navigate', { url: pathToFileURL(montserratDesignPath).href + '#toolbar=0&navpanes=0&view=Fit' })
  await sleep(2200)
  const shotMont = await send('Page.captureScreenshot', { format: 'png' })
  const bufMont = Buffer.from(shotMont.data, 'base64')
  fs.writeFileSync(path.join(ARTIFACT_DIR, 'pdf-preview-montserrat.png'), bufMont)

  // Render Poppins PDF
  await send('Page.navigate', { url: pathToFileURL(poppinsDesignPath).href + '#toolbar=0&navpanes=0&view=Fit' })
  await sleep(2200)
  const shotPop = await send('Page.captureScreenshot', { format: 'png' })
  const bufPop = Buffer.from(shotPop.data, 'base64')
  fs.writeFileSync(path.join(ARTIFACT_DIR, 'pdf-preview-poppins.png'), bufPop)

  // Composite Before/After Comparison (Arial Fallback vs Montserrat vs Poppins — comparing Montserrat vs Poppins or Fallback vs Montserrat)
  const fallbackPdfPath = path.join(ARTIFACT_DIR, 'pdf_design_fallback_arial.pdf')
  fs.writeFileSync(fallbackPdfPath, await generateEstimatePdfBuffer(designExtEstimate, { fontFamily: 'Arial' }))
  await send('Page.navigate', { url: pathToFileURL(fallbackPdfPath).href + '#toolbar=0&navpanes=0&view=Fit' })
  await sleep(2200)
  const shotFall = await send('Page.captureScreenshot', { format: 'png' })
  const bufFall = Buffer.from(shotFall.data, 'base64')

  const meta = await sharp(bufFall).metadata()
  const w = 680
  const h = Math.round((meta.height / meta.width) * w)
  const rA = await sharp(bufFall).resize(w, h).toBuffer()
  const rB = await sharp(bufMont).resize(w, h).toBuffer()

  const headerSvg = Buffer.from(`
    <svg width="${w * 2 + 24}" height="56" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#1f231d"/>
      <text x="${w / 2}" y="35" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="bold" fill="#ffffff" text-anchor="middle">BEFORE / FALLBACK: Segoe UI</text>
      <text x="${w + 24 + w / 2}" y="35" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="bold" fill="#eab308" text-anchor="middle">AFTER / ADMIN FONT SAVED: Montserrat</text>
    </svg>
  `)

  await sharp({
    create: {
      width: w * 2 + 24,
      height: h + 56,
      channels: 4,
      background: { r: 220, g: 215, b: 203, alpha: 1 },
    },
  })
    .composite([
      { input: headerSvg, top: 0, left: 0 },
      { input: rA, top: 56, left: 0 },
      { input: rB, top: 56, left: w + 24 },
    ])
    .png()
    .toFile(path.join(ARTIFACT_DIR, 'pdf-typography-before-after.png'))

  console.log('  ✓ PASS: Generated pdf-typography-before-after.png')
  passed++
  ws.close()
} finally {
  edgeProc.kill()
  try {
    fs.rmSync(tempProfile, { recursive: true, force: true })
  } catch {}
}

console.log('\n========================================================================')
console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`)
console.log('========================================================================')
assertModule.equal(failed, 0)
