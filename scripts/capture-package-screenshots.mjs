import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const PORT = 3010
const CDP_PORT = 9225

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

async function waitForSelector(send, selector, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const res = await send('Runtime.evaluate', {
      expression: `Boolean(document.querySelector('${selector}'))`,
    })
    if (res.result?.value === true) return true
    await sleep(300)
  }
  throw new Error(`Timeout waiting for selector: ${selector}`)
}

async function runCDP(wsUrl, commands) {
  console.log('Connecting to WebSocket:', wsUrl)
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => {
    if (ws.readyState === 1) return resolve()
    ws.addEventListener('open', () => {
      console.log('✓ WebSocket connected')
      resolve()
    })
    ws.addEventListener('error', (err) => {
      console.error('WebSocket error:', err)
      reject(err)
    })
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

    console.log('2. Starting headless Edge on CDP port', CDP_PORT)
    edgeProcess = spawn(
      EDGE_PATH,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        '--remote-debugging-address=127.0.0.1',
        `--user-data-dir=${path.join(process.cwd(), '.edge-temp')}`,
        '--window-size=1280,1050',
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

      // ==========================================
      // JOURNEY 1: CONSTRUCTION COST
      // ==========================================
      { method: 'Page.navigate', params: { url: `http://127.0.0.1:${PORT}` } },
      
      // Wait for page hydration
      async (send) => {
        console.log('Waiting for [data-category="exterior"]...')
        await waitForSelector(send, '[data-category="exterior"]')
        console.log('✓ Category selector rendered!')
        await sleep(500)
      },

      // Step 1: Click Exterior Card & Next
      async (send) => {
        console.log('Step 1: Selecting Exterior category...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const extCard = document.querySelector('[data-category="exterior"]');
              if (extCard) extCard.click();
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 2: Wait for [data-service="construction-cost"] and click
      async (send) => {
        console.log('Waiting for [data-service="construction-cost"]...')
        await waitForSelector(send, '[data-service="construction-cost"]')
        console.log('Step 2: Selecting Construction Cost Service...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const constrService = document.querySelector('[data-service="construction-cost"]');
              if (constrService) constrService.click();
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 3: Wait for input[type="number"] (Square footage input)
      async (send) => {
        console.log('Waiting for Square Footage input...')
        await waitForSelector(send, 'input[type="number"]')
        console.log('Step 3: Entering Square Footage (2,400 sq.ft)...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const input = document.querySelector('input[type="number"]');
              if (input) {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                setter.call(input, '2400');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
              }
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1200)
      },

      // Step 4: Wait for [data-package="standard"] and capture Construction Package Selection
      async (send) => {
        console.log('Waiting for [data-package="standard"] (Construction Package Selector)...')
        await waitForSelector(send, '[data-package="standard"]')
        console.log('Step 4: Capturing Construction Cost Package Selection Screenshot...')
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const buffer = Buffer.from(res.data, 'base64')
        const outPath = path.join(artifactDir, 'construction-package-selection.png')
        fs.writeFileSync(outPath, buffer)
        console.log('✓ Saved:', outPath)
      },

      // Step 5: Advance to Name
      async (send) => {
        console.log('Step 5: Advancing to Customer Name...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 6: Wait for name input, enter Name & Advance to Phone
      async (send) => {
        console.log('Waiting for Name input...')
        await waitForSelector(send, 'input[type="text"]')
        console.log('Step 6: Entering Name...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const input = document.querySelector('input[type="text"]');
              if (input) {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                setter.call(input, 'Aditya Raman');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
              }
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 7: Wait for phone input, enter Mobile & Submit
      async (send) => {
        console.log('Waiting for Phone input...')
        await waitForSelector(send, 'input[type="tel"]')
        console.log('Step 7: Entering Mobile & Submitting...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const input = document.querySelector('input[type="tel"]');
              if (input) {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                setter.call(input, '9447919573');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
              }
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const submitBtn = document.querySelector('.submit-button');
              if (submitBtn && !submitBtn.disabled) submitBtn.click();
            })()
          `,
        })
        await sleep(4000)
      },

      // Step 8: Capture Construction Cost Results Screen
      async (send) => {
        console.log('Step 8: Capturing Construction Cost Results Screenshot...')
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const buffer = Buffer.from(res.data, 'base64')
        const outPath = path.join(artifactDir, 'construction-results-page.png')
        fs.writeFileSync(outPath, buffer)
        console.log('✓ Saved:', outPath)
      },

      // ==========================================
      // JOURNEY 2: DESIGN COST
      // ==========================================
      { method: 'Page.navigate', params: { url: `http://127.0.0.1:${PORT}` } },
      
      // Wait for page hydration
      async (send) => {
        console.log('\nWaiting for [data-category="exterior"] on reload...')
        await waitForSelector(send, '[data-category="exterior"]')
        await sleep(500)
      },

      // Step 9: Click Exterior Card & Next
      async (send) => {
        console.log('Step 9: Selecting Exterior for Design Cost...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const extCard = document.querySelector('[data-category="exterior"]');
              if (extCard) extCard.click();
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 10: Wait for [data-service="design-cost"] & Click & Next
      async (send) => {
        console.log('Waiting for [data-service="design-cost"]...')
        await waitForSelector(send, '[data-service="design-cost"]')
        console.log('Step 10: Selecting Design Cost Service...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const designService = document.querySelector('[data-service="design-cost"]');
              if (designService) designService.click();
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 11: Wait for [data-package="standard"] (Design Package Selector) & capture
      async (send) => {
        console.log('Waiting for [data-package="standard"] (Design Package Selector)...')
        await waitForSelector(send, '[data-package="standard"]')
        console.log('Step 11: Capturing Design Cost Package Selection Screenshot...')
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const buffer = Buffer.from(res.data, 'base64')
        const outPath = path.join(artifactDir, 'design-package-selection.png')
        fs.writeFileSync(outPath, buffer)
        console.log('✓ Saved:', outPath)
      },

      // Step 12: Advance to Name (step 4)
      async (send) => {
        console.log('Step 12: Advancing to Customer Name for Design Cost...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 13: Enter Customer Name & Advance to Phone (step 5)
      async (send) => {
        console.log('Waiting for Name input for Design Cost...')
        await waitForSelector(send, 'input[type="text"]')
        console.log('Step 13: Entering Name for Design Cost...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const input = document.querySelector('input[type="text"]');
              if (input) {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                setter.call(input, 'Vikram Sharma');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
              }
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const nextBtn = document.querySelector('.next-button');
              if (nextBtn && !nextBtn.disabled) nextBtn.click();
            })()
          `,
        })
        await sleep(1000)
      },

      // Step 14: Enter Mobile Number & Submit
      async (send) => {
        console.log('Waiting for Phone input for Design Cost...')
        await waitForSelector(send, 'input[type="tel"]')
        console.log('Step 14: Entering Mobile & Submitting Design Cost...')
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const input = document.querySelector('input[type="tel"]');
              if (input) {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                setter.call(input, '9123456789');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
              }
            })()
          `,
        })
        await sleep(500)
        await send('Runtime.evaluate', {
          expression: `
            (() => {
              const submitBtn = document.querySelector('.submit-button');
              if (submitBtn && !submitBtn.disabled) submitBtn.click();
            })()
          `,
        })
        await sleep(4000)
      },

      // Step 15: Capture Design Cost Results Screen
      async (send) => {
        console.log('Step 15: Capturing Design Cost Results Screenshot...')
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const buffer = Buffer.from(res.data, 'base64')
        const outPath = path.join(artifactDir, 'design-results-page.png')
        fs.writeFileSync(outPath, buffer)
        console.log('✓ Saved:', outPath)
      },
    ])

    console.log('\n✓ All 4 screenshots captured successfully!')
  } catch (err) {
    console.error('Screenshot capture error:', err)
  } finally {
    if (edgeProcess) edgeProcess.kill()
    if (nextServer) nextServer.kill()
  }
}

main()
