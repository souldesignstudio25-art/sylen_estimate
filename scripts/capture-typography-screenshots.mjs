import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const PORT = 3011
const CDP_PORT = 9226
const ARTIFACT_DIR = 'C:/Users/adith/.gemini/antigravity/brain/5092763c-65d7-4604-b19c-7eb5034602d3'

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch {}
    await sleep(400)
  }
  throw new Error(`Timeout waiting for server at ${url}`)
}

async function main() {
  console.log('1. Starting Next.js production server on port', PORT)
  const nextServer = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    stdio: 'ignore',
  })

  let edgeProcess = null

  try {
    await waitForServer(`http://127.0.0.1:${PORT}`)
    console.log('✓ Next.js server ready')

    const userDataDir = path.join(process.cwd(), '.edge-temp-typo')
    console.log('2. Starting headless Edge on CDP port', CDP_PORT)
    edgeProcess = spawn(
      EDGE_PATH,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        '--remote-debugging-address=127.0.0.1',
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--window-size=1440,950',
        'about:blank',
      ],
      { stdio: 'ignore' }
    )

    let target = null
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)
        const list = await res.json()
        target = list.find((t) => t.type === 'page')
        if (target?.webSocketDebuggerUrl) break
      } catch {}
      await sleep(300)
    }
    if (!target) throw new Error('Could not attach to Edge CDP target')
    console.log('✓ Edge CDP connected:', target.url)

    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve)
      ws.addEventListener('error', reject)
    })

    let mockedSavedFont = 'Arial'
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

    // Intercept /api/settings to simulate persisted font across real browser refreshes without mutating Firestore
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data)
      if (msg.method === 'Fetch.requestPaused') {
        const { requestId, request } = msg.params
        if (request.url.includes('/api/settings')) {
          const body = JSON.stringify({
            success: true,
            data: {
              studioName: 'SYLEN DESIGNS',
              whatsappNumber: '919447919573',
              officialEmail: 'sylen@sdesign.co.in',
              defaultCurrency: 'INR',
              defaultCountry: 'India',
              defaultCountryCode: '+91',
              estimatorEnabled: true,
              fontFamily: mockedSavedFont,
              updatedAt: new Date().toISOString(),
            },
          })
          ws.send(
            JSON.stringify({
              id: idCounter++,
              method: 'Fetch.fulfillRequest',
              params: {
                requestId,
                responseCode: 200,
                responseHeaders: [
                  { name: 'Content-Type', value: 'application/json' },
                  { name: 'Cache-Control', value: 'no-store' },
                ],
                body: Buffer.from(body).toString('base64'),
              },
            })
          )
        } else {
          ws.send(
            JSON.stringify({
              id: idCounter++,
              method: 'Fetch.continueRequest',
              params: { requestId },
            })
          )
        }
      }
    })

    await send('Page.enable')
    await send('Runtime.enable')
    await send('Fetch.enable', { patterns: [{ urlPattern: '*api/settings*' }] })
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 950,
      deviceScaleFactor: 1,
      mobile: false,
    })

    const waitReady = async () => {
      for (let i = 0; i < 30; i++) {
        const r = await send('Runtime.evaluate', {
          expression: "Boolean(document.querySelector('.question-heading h2'))",
        })
        if (r.result?.value) break
        await sleep(300)
      }
      await sleep(1600)
      await send('Runtime.evaluate', {
        expression:
          "Promise.race([document.fonts ? document.fonts.ready.then(() => true) : Promise.resolve(true), new Promise(r => setTimeout(() => r('timeout'), 4000))])",
        awaitPromise: true,
      })
      await sleep(400)
    }

    const inspectFonts = async () => {
      const r = await send('Runtime.evaluate', {
        expression: `JSON.stringify({
          activeFontAttr: document.documentElement.getAttribute('data-active-font'),
          cssVar: getComputedStyle(document.documentElement).getPropertyValue('--app-font-family').trim(),
          bodyFont: getComputedStyle(document.body).fontFamily,
          h2Font: getComputedStyle(document.querySelector('.question-heading h2')).fontFamily,
          pFont: getComputedStyle(document.querySelector('.question-heading p')).fontFamily,
          btnFont: getComputedStyle(document.querySelector('.primary-button')).fontFamily,
          cardHeadingFont: getComputedStyle(document.querySelector('[data-category="interior"] h3')).fontFamily,
        })`,
      })
      return JSON.parse(r.result.value)
    }

    // 1. Load with Arial persisted & verify after refresh
    mockedSavedFont = 'Arial'
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}` })
    await waitReady()
    const arialMetrics = await inspectFonts()
    console.log('Font A (Arial) Computed Styles:', arialMetrics)
    if (arialMetrics.activeFontAttr !== 'Arial' || !arialMetrics.h2Font.toLowerCase().includes('arial')) {
      throw new Error(`Expected Arial across elements, got: ${JSON.stringify(arialMetrics)}`)
    }
    const shotA = await send('Page.captureScreenshot', { format: 'png' })
    const bufA = Buffer.from(shotA.data, 'base64')
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'typography-font-arial.png'), bufA)
    console.log('✓ Captured Font A (Arial) screenshot')

    // 2. Simulate saving Montserrat & performing full browser reload
    mockedSavedFont = 'Montserrat'
    await send('Page.reload', { ignoreCache: true })
    await waitReady()
    const montserratMetrics = await inspectFonts()
    console.log('Font B (Montserrat after Reload) Computed Styles:', montserratMetrics)
    for (const [k, v] of Object.entries(montserratMetrics)) {
      if (k === 'activeFontAttr') continue
      if (!v.toLowerCase().includes('montserrat')) {
        throw new Error(`Expected Montserrat on ${k}, got: ${v}`)
      }
    }
    const shotB = await send('Page.captureScreenshot', { format: 'png' })
    const bufB = Buffer.from(shotB.data, 'base64')
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'typography-font-montserrat.png'), bufB)
    console.log('✓ Captured Font B (Montserrat) screenshot')

    // 3. Test Poppins across reload & navigate into Exterior Service Selection
    mockedSavedFont = 'Poppins'
    await send('Page.reload', { ignoreCache: true })
    await waitReady()
    await send('Runtime.evaluate', {
      expression: "document.querySelector('[data-category=\"exterior\"]')?.click()",
    })
    await sleep(250)
    await send('Runtime.evaluate', {
      expression: "document.querySelector('.next-button')?.click()",
    })
    await sleep(1000)

    const poppinsExterior = await send('Runtime.evaluate', {
      expression: `JSON.stringify({
        activeFontAttr: document.documentElement.getAttribute('data-active-font'),
        h2Font: getComputedStyle(document.querySelector('.question-heading h2')).fontFamily,
        serviceCardTitleFont: getComputedStyle(document.querySelector('[data-service="design-cost"] h3')).fontFamily,
        btnFont: getComputedStyle(document.querySelector('.next-button')).fontFamily,
      })`,
    })
    const poppinsMetrics = JSON.parse(poppinsExterior.result.value)
    console.log('Font C (Poppins on Exterior Page after Reload) Computed Styles:', poppinsMetrics)
    if (!poppinsMetrics.h2Font.toLowerCase().includes('poppins') || !poppinsMetrics.serviceCardTitleFont.toLowerCase().includes('poppins')) {
      throw new Error(`Expected Poppins across Exterior cards & headings, got: ${JSON.stringify(poppinsMetrics)}`)
    }

    // Create side-by-side comparison PNG (Arial vs Montserrat)
    const metaA = await sharp(bufA).metadata()
    const w = 720
    const h = Math.round((metaA.height / metaA.width) * w)
    const resizedA = await sharp(bufA).resize(w, h).toBuffer()
    const resizedB = await sharp(bufB).resize(w, h).toBuffer()

    const bannerSvg = Buffer.from(`
      <svg width="${w * 2 + 24}" height="56" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="#1f231d"/>
        <text x="${w / 2}" y="35" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="bold" fill="#ffffff" text-anchor="middle">BEFORE / DEFAULT: Arial</text>
        <text x="${w + 24 + w / 2}" y="35" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="bold" fill="#eab308" text-anchor="middle">AFTER / SAVED &amp; RELOADED: Montserrat</text>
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
        { input: bannerSvg, top: 0, left: 0 },
        { input: resizedA, top: 56, left: 0 },
        { input: resizedB, top: 56, left: w + 24 },
      ])
      .png()
      .toFile(path.join(ARTIFACT_DIR, 'typography-before-after.png'))

    console.log('✓ Comparison screenshot saved to typography-before-after.png')
    ws.close()
  } finally {
    if (edgeProcess) edgeProcess.kill()
    nextServer.kill()
    try {
      fs.rmSync(path.join(process.cwd(), '.edge-temp-typo'), { recursive: true, force: true })
    } catch {}
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
