import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier
    if (target.startsWith('@/')) {
      target = pathToFileURL(path.join(process.cwd(), target.slice(2))).href
    } else if ((target.startsWith('./') || target.startsWith('../')) && context.parentURL) {
      const parentDir = path.dirname(
        new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, '$1')
      )
      const candidate = path.resolve(parentDir, target)
      if (!fs.existsSync(candidate) && fs.existsSync(candidate + '.ts')) {
        target = pathToFileURL(candidate + '.ts').href
      }
    }
    if (
      !target.endsWith('.ts') &&
      !target.endsWith('.js') &&
      !target.endsWith('.mjs') &&
      target.startsWith('file://')
    ) {
      const p = new URL(target).pathname.replace(/^\/([A-Za-z]:)/, '$1')
      if (fs.existsSync(p + '.ts')) target = target + '.ts'
    }
    return nextResolve(target, context)
  },
})

process.env.NODE_ENV = 'test'
process.env.SUPER_ADMIN_SYNC_SECRET = 'shared_normal_admin_hmac_secret_987654321'

const syncMod = await import('../lib/integrations/super-admin-sync.ts')

// Self-contained standalone HTTP HMAC receiver implementing the standalone Super Admin API contract
const received = []
const server = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const rawBody = Buffer.concat(chunks).toString('utf8')
  const urlPath = (req.url || '/').split('?')[0]
  const ts = String(req.headers['x-sylen-timestamp'] || '')
  const sig = String(req.headers['x-sylen-signature'] || '')
  const idempotencyKey = String(req.headers['x-sylen-idempotency-key'] || '')

  const canonical = `${ts}.${req.method.toUpperCase()}.${urlPath}.${rawBody}`
  const expected = `t=${ts},v1=${crypto
    .createHmac('sha256', process.env.SUPER_ADMIN_SYNC_SECRET)
    .update(canonical)
    .digest('hex')}`

  if (!ts || sig !== expected) {
    res.writeHead(401, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ success: false, error: 'Invalid HMAC signature' }))
    return
  }

  received.push({ path: urlPath, idempotencyKey, body: JSON.parse(rawBody || '{}') })
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ success: true }))
})

await new Promise((r) => server.listen(0, '127.0.0.1', r))
const { port } = server.address()
process.env.SUPER_ADMIN_API_BASE_URL = `http://127.0.0.1:${port}`

const fsCols = new Map()
const mockDb = {
  collection(name) {
    if (!fsCols.has(name)) fsCols.set(name, new Map())
    const map = fsCols.get(name)
    return {
      doc(id) {
        return {
          async set(data) {
            map.set(id, { ...data })
          },
          async update(patch) {
            const cur = map.get(id) || {}
            map.set(id, { ...cur, ...patch })
          },
          async get() {
            return { exists: map.has(id), data: () => map.get(id) }
          },
        }
      },
      where(field, _op, val) {
        const docs = Array.from(map.values())
          .filter((d) => d[field] === val)
          .map((d) => ({ data: () => d }))
        return {
          limit: () => ({ get: async () => ({ empty: docs.length === 0, docs }) }),
          get: async () => ({ empty: docs.length === 0, docs }),
        }
      },
      async get() {
        return { docs: Array.from(map.values()).map((d) => ({ data: () => d })) }
      },
    }
  },
}

try {
  const customer = {
    customerId: 'cust_wire_1',
    fullName: 'Arjun Menon',
    primaryPhone: '+919845012345',
    normalizedPhone: '919845012345',
    country: 'India',
    countryCode: '+91',
    verificationStatus: 'verified',
    superAdminApprovalStatus: 'approved',
    approvedAt: new Date().toISOString(),
  }
  const estimate = {
    estimateId: 'est_wire_1',
    fullName: 'Arjun Menon',
    mobileNumber: '9845012345',
    e164PhoneNumber: '+919845012345',
    country: 'India',
    countryCode: '+91',
    projectCategory: 'exterior',
    exteriorService: 'design-cost',
    estimatedMinPrice: 450000,
    estimatedMaxPrice: 700000,
    currency: 'INR',
    pricingConfigured: true,
    leadStatus: 'New',
    createdAt: new Date().toISOString(),
  }

  const ev1 = await syncMod.queueCustomerApprovedSync(mockDb, {
    customer,
    estimates: [estimate],
    approvedByAdminUid: 'admin_uid',
    approvedByAdminEmail: 'admin@sylen.studio',
    approvedAt: customer.approvedAt,
  })
  assert.equal(ev1.status, 'synchronized')
  assert.equal(received[0].path, '/api/v1/integrations/normal-admin/customers/sync')
  assert.equal(received[0].body.sourceCustomerId, 'cust_wire_1')

  const evDel = await syncMod.queueEnquiryDeletionSync(mockDb, {
    estimateIds: ['est_wire_1'],
    isDeleted: true,
    actorUid: 'admin_uid',
    actorEmail: 'admin@sylen.studio',
    reason: 'Duplicate',
    operationId: 'op_del_1',
  })
  assert.equal(evDel.status, 'synchronized')
  assert.equal(received[1].path, '/api/v1/integrations/normal-admin/enquiries/deletion-sync')

  const evRev = await syncMod.queueCustomerApprovalRevokedSync(mockDb, {
    customerId: 'cust_wire_1',
    actorUid: 'admin_uid',
    actorEmail: 'admin@sylen.studio',
    reason: 'Revoked on verification check',
  })
  assert.equal(evRev.status, 'synchronized')
  assert.equal(received[2].path, '/api/v1/integrations/normal-admin/customers/cust_wire_1/revoke')

  process.env.SUPER_ADMIN_API_BASE_URL = 'http://127.0.0.1:1'
  const evFail = await syncMod.queueEnquiryDeletionSync(mockDb, {
    estimateIds: ['est_wire_1'],
    isDeleted: true,
    actorUid: 'admin_uid',
    actorEmail: 'admin@sylen.studio',
    operationId: 'op_retry_test',
  })
  assert.equal(evFail.status, 'retry_scheduled')
  assert.ok(evFail.nextRetryAt)

  // Recover connection and manually retry pending outbox item
  process.env.SUPER_ADMIN_API_BASE_URL = `http://127.0.0.1:${port}`
  const retried = await syncMod.dispatchSuperAdminSyncEvent(mockDb, evFail.syncEventId)
  assert.equal(retried.status, 'synchronized')

  console.log('ALL SELF-CONTAINED NORMAL ADMIN OUTBOX & HMAC TESTS PASSED!')
} finally {
  server.close()
}
