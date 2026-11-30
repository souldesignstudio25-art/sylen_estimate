import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const PORT = 3008
const CDP_PORT = 9223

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

async function runCDP(wsUrl, commands) {
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve) => ws.onopen = resolve)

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

  const results = []
  for (const cmd of commands) {
    if (typeof cmd === 'function') {
      results.push(await cmd(send))
    } else {
      results.push(await send(cmd.method, cmd.params))
    }
  }

  ws.close()
  return results
}

async function main() {
  console.log('1. Starting Next.js production server on port', PORT)
  const nextServer = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    stdio: 'ignore',
  })

  let edgeProcess = null

  try {
    await waitForServer(`http://127.0.0.1:${PORT}`)
    console.log('✓ Next.js server ready on port', PORT)

    console.log('2. Starting headless Edge with remote debugging on port', CDP_PORT)
    edgeProcess = spawn(
      EDGE_PATH,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        '--window-size=1280,960',
        '--no-first-run',
        '--no-default-browser-check',
        'about:blank',
      ],
      { stdio: 'ignore' }
    )

    await waitForServer(`http://127.0.0.1:${CDP_PORT}/json`)
    console.log('✓ Edge CDP server ready')

    const targetsRes = await fetch(`http://127.0.0.1:${CDP_PORT}/json`)
    const targets = await targetsRes.json()
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0]
    if (!pageTarget || !pageTarget.webSocketDebuggerUrl) {
      throw new Error('No valid CDP page target found')
    }

    const wsUrl = pageTarget.webSocketDebuggerUrl
    console.log('3. Connecting to CDP WebSocket:', wsUrl)

    const artifactDir = 'C:\\Users\\adith\\.gemini\\antigravity\\brain\\5092763c-65d7-4604-b19c-7eb5034602d3'

    await runCDP(wsUrl, [
      { method: 'Page.enable' },
      { method: 'Runtime.enable' },
      { method: 'Page.navigate', params: { url: `http://127.0.0.1:${PORT}` } },
      async () => {
        await sleep(2500)
      },
      // Click 'Exterior'
      async (send) => {
        console.log('4. Navigating to Exterior Service selection...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const buttons = Array.from(document.querySelectorAll('button, [role="button"], label'));
              const exteriorBtn = buttons.find(b => b.textContent && b.textContent.includes('Exterior Architecture') || b.textContent.includes('Exterior'));
              if (exteriorBtn) {
                exteriorBtn.click();
                return 'clicked exterior';
              }
              return 'not found';
            })()
          `,
        })
        await sleep(1500)
      },
      // Capture Exterior Service Cards screenshot
      async (send) => {
        console.log('5. Capturing Exterior Service Cards screenshot...')
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const buffer = Buffer.from(res.data, 'base64')
        const outPath = path.join(artifactDir, 'exterior-service-cards.png')
        fs.writeFileSync(outPath, buffer)
        console.log('✓ Saved Exterior screenshot to:', outPath)
      },
      // Reset or Navigate to Interior Finishes
      async (send) => {
        console.log('6. Navigating to Interior Finish Level Cards...')
        await send('Page.navigate', { url: `http://127.0.0.1:${PORT}` })
        await sleep(1500)
        // Click Interior
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const buttons = Array.from(document.querySelectorAll('button, [role="button"], label'));
              const interiorBtn = buttons.find(b => b.textContent && (b.textContent.includes('Interior Design') || b.textContent.includes('Interior')));
              if (interiorBtn) interiorBtn.click();
            })()
          `,
        })
        await sleep(800)
        // Step 2 for Interior: Property / Scope selection
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              // Click next or first option
              const options = Array.from(document.querySelectorAll('.option-card, [role="button"]'));
              if (options.length > 0) options[0].click();
              const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Next') || b.textContent.includes('Continue'));
              if (nextBtn) nextBtn.click();
            })()
          `,
        })
        await sleep(800)
        // Advance to Step 4 (Finishes)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const options = Array.from(document.querySelectorAll('.option-card, [role="button"]'));
              if (options.length > 0) options[0].click();
              const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Next') || b.textContent.includes('Continue'));
              if (nextBtn) nextBtn.click();
            })()
          `,
        })
        await sleep(1500)
      },
      // Capture Interior Finish Cards screenshot
      async (send) => {
        console.log('7. Capturing Interior Finish Cards screenshot...')
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const buffer = Buffer.from(res.data, 'base64')
        const outPath = path.join(artifactDir, 'interior-finish-cards.png')
        fs.writeFileSync(outPath, buffer)
        console.log('✓ Saved Interior screenshot to:', outPath)
      },
    ])
  } finally {
    if (edgeProcess) {
      console.log('Cleaning up Edge process...')
      edgeProcess.kill()
    }
    if (nextServer) {
      console.log('Cleaning up Next.js server...')
      nextServer.kill()
    }
  }
}

main().catch((err) => {
  console.error('Error during screenshot capture:', err)
  process.exit(1)
})
