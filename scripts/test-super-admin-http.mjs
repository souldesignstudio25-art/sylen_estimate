import fs from 'node:fs'
import { spawn } from 'node:child_process'

let envPin = process.env.ADMIN_PIN || '789123'
if (fs.existsSync('.env')) {
  const match = fs.readFileSync('.env', 'utf8').match(/^ADMIN_PIN=(.+)$/m)
  if (match) {
    envPin = match[1].trim().replace(/^['"]|['"]$/g, '')
  }
}

const PORT = 3112
const BASE = `http://127.0.0.1:${PORT}`

const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
  stdio: ['ignore', 'pipe', 'pipe'],
})

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/super-admin/login`)
      if (res.status === 200) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Next server did not become ready in time')
}

let passed = 0
let failed = 0

function check(cond, name, info = '') {
  if (cond) {
    console.log(`  PASS: ${name}${info ? ` [${info}]` : ''}`)
    passed++
  } else {
    console.error(`  FAIL: ${name}${info ? ` [${info}]` : ''}`)
    failed++
  }
}

try {
  await waitForServer()

  check((await fetch(`${BASE}/`)).status === 200, 'Public estimator responds 200')
  check((await fetch(`${BASE}/admin/login`)).status === 200, 'Legacy /admin/login responds 200')
  check((await fetch(`${BASE}/super-admin/login`)).status === 200, 'Super Admin login responds 200')
  check(
    (await fetch(`${BASE}/api/admin/lead-verification`)).status === 401,
    'Unauthenticated GET /api/admin/lead-verification blocked',
    401
  )
  check(
    (
      await fetch(`${BASE}/api/admin/enquiries/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'soft_delete', estimateIds: ['est_1'] }),
      })
    ).status === 401,
    'Unauthenticated POST /api/admin/enquiries/bulk blocked',
    401
  )
  check(
    (
      await fetch(`${BASE}/api/super-admin/leads/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove', estimateIds: ['est_1'] }),
      })
    ).status === 401,
    'Unauthenticated POST /api/super-admin/leads/bulk blocked',
    401
  )
  check(
    (
      await fetch(`${BASE}/api/super-admin/leads/est_1/crm-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove' }),
      })
    ).status === 401,
    'Unauthenticated POST /api/super-admin/leads/[id]/crm-status blocked',
    401
  )

  const protectedPaths = [
    '/api/super-admin/leads',
    '/api/super-admin/customers',
    '/api/super-admin/pipeline',
    '/api/super-admin/follow-ups',
    '/api/super-admin/analytics',
    '/api/super-admin/automations',
    '/api/super-admin/team',
    '/api/super-admin/audit-logs',
    '/api/super-admin/system',
  ]
  for (const p of protectedPaths) {
    const r = await fetch(`${BASE}${p}`)
    check(r.status === 401, `Unauthenticated GET ${p} blocked`, r.status)
  }

  const rPin = await fetch(`${BASE}/api/admin/auth/pin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: envPin }),
  })
  const pinJson = await rPin.json()
  check(rPin.status === 200 && Boolean(pinJson.token), 'Legacy /api/admin/auth/pin works', rPin.status)

  if (pinJson.token) {
    for (const p of [
      '/api/super-admin/leads',
      '/api/super-admin/team',
      '/api/super-admin/analytics',
      '/api/super-admin/automations',
      '/api/super-admin/system',
    ]) {
      const rEsc = await fetch(`${BASE}${p}`, {
        headers: { Authorization: `Bearer ${pinJson.token}` },
      })
      check(rEsc.status === 403, `Normal Admin PIN rejected (403) on ${p}`, rEsc.status)
    }

    const rAdminVerify = await fetch(`${BASE}/api/admin/auth/verify`, {
      headers: { Authorization: `Bearer ${pinJson.token}` },
    })
    check(rAdminVerify.status === 200, 'Legacy /api/admin/auth/verify still 200', rAdminVerify.status)
  }

  const rCb = await fetch(`${BASE}/api/super-admin/automations/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'lead.created', workflowName: 'probe', status: 'success' }),
  })
  check(rCb.status === 401 || rCb.status === 503, 'Unsigned n8n callback rejected', rCb.status)

  console.log(`\nHTTP BOUNDARY SUMMARY: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exitCode = 1
} finally {
  server.kill()
}
