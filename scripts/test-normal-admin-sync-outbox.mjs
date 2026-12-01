import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier
    if (target === 'next/server') {
      target = 'next/server.js'
    } else if (target.startsWith('@/')) {
      target = pathToFileURL(path.join(process.cwd(), target.slice(2))).href
    } else if ((target.startsWith('./') || target.startsWith('../')) && context.parentURL) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL))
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
      const p = fileURLToPath(target)
      if (fs.existsSync(p + '.ts')) target = target + '.ts'
    }
    return nextResolve(target, context)
  },
})

process.env.NODE_ENV = 'test'
process.env.ADMIN_PIN = '789123'
process.env.SUPER_ADMIN_SYNC_SECRET = 'shared_normal_admin_hmac_secret_987654321'

const syncMod = await import('../lib/integrations/super-admin-sync.ts')
const gatewayMod = await import('../lib/crm/verification-gateway.ts')
const crmMod = await import('../lib/super-admin/crm-server.ts')
const authMod = await import('../lib/auth/server.ts')
const approveRouteMod = await import('../app/api/admin/lead-verification/[customerId]/approve/route.ts')

let serverMode = 'ok' // 'ok' | 'invalid_hmac' | 'mongo_down' | 'bad_payload'
const received = []
const server = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const rawBody = Buffer.concat(chunks).toString('utf8')
  const urlPath = (req.url || '/').split('?')[0]
  const ts = String(req.headers['x-sylen-timestamp'] || '')
  const sig = String(req.headers['x-sylen-signature'] || '')
  const idempotencyKey = String(req.headers['x-sylen-idempotency-key'] || '')

  if (serverMode === 'invalid_hmac') {
    res.writeHead(401, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ success: false, error: 'Invalid HMAC signature.' }))
    return
  }
  if (serverMode === 'mongo_down') {
    res.writeHead(503, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ success: false, error: 'Super Admin database is currently unavailable.' }))
    return
  }
  if (serverMode === 'bad_payload') {
    res.writeHead(400, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ success: false, error: 'Validation failed: invalid payload.' }))
    return
  }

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

function createMockFirestore() {
  const fsCols = new Map()
  let autoId = 1

  const getCol = (name) => {
    if (!fsCols.has(name)) fsCols.set(name, new Map())
    return fsCols.get(name)
  }

  const makeDocRef = (name, id) => {
    const docId = id || `auto_${autoId++}`
    return {
      id: docId,
      async set(data) {
        getCol(name).set(docId, structuredClone(data))
      },
      async update(patch) {
        const cur = getCol(name).get(docId)
        if (!cur) throw new Error(`${name}/${docId} missing`)
        getCol(name).set(docId, structuredClone({ ...cur, ...patch }))
      },
      async get() {
        const data = getCol(name).get(docId)
        return {
          id: docId,
          exists: data !== undefined,
          ref: makeDocRef(name, docId),
          data: () => (data === undefined ? undefined : structuredClone(data)),
        }
      },
    }
  }

  const makeQuery = (name, filters = [], lim = Infinity) => ({
    where(field, op, val) {
      return makeQuery(name, [...filters, { field, op, val }], lim)
    },
    limit(n) {
      return makeQuery(name, filters, n)
    },
    async get() {
      const matched = []
      for (const [id, data] of getCol(name).entries()) {
        const ok = filters.every((f) => f.op === '==' && data[f.field] === f.value)
        if (ok) {
          matched.push({
            id,
            exists: true,
            ref: makeDocRef(name, id),
            data: () => structuredClone(data),
          })
          if (matched.length >= lim) break
        }
      }
      return { empty: matched.length === 0, size: matched.length, docs: matched }
    },
  })

  return {
    _cols: fsCols,
    collection(name) {
      return {
        doc: (id) => makeDocRef(name, id),
        ...makeQuery(name),
      }
    },
    batch() {
      const ops = []
      return {
        set: (ref, data) => ops.push(() => ref.set(data)),
        update: (ref, patch) => ops.push(() => ref.update(patch)),
        async commit() {
          for (const op of ops) await op()
        },
      }
    },
    async runTransaction(fn) {
      return fn({
        get: (ref) => ref.get(),
        set: (ref, data) => ref.set(data),
        update: (ref, patch) => ref.update(patch),
      })
    },
  }
}

const mockDb = createMockFirestore()

try {
  // 1. Production URL validation checks (non-HTTPS & localhost in production + /api/v1 normalization)
  const prevEnv = process.env.NODE_ENV
  const prevUrl = process.env.SUPER_ADMIN_API_BASE_URL
  process.env.NODE_ENV = 'production'

  process.env.SUPER_ADMIN_API_BASE_URL = 'http://localhost:4001'
  const prodLocalCfg = syncMod.getSuperAdminSyncConfig()
  assert.equal(prodLocalCfg.configured, false)
  assert.match(prodLocalCfg.reason || '', /localhost/i)

  process.env.SUPER_ADMIN_API_BASE_URL = 'http://api.example.com'
  const prodHttpCfg = syncMod.getSuperAdminSyncConfig()
  assert.equal(prodHttpCfg.configured, false)
  assert.match(prodHttpCfg.reason || '', /HTTPS/i)

  process.env.SUPER_ADMIN_API_BASE_URL = 'https://api.example.com/api/v1/'
  const prodHttpsCfg = syncMod.getSuperAdminSyncConfig()
  assert.equal(prodHttpsCfg.configured, true)
  assert.equal(prodHttpsCfg.baseUrl, 'https://api.example.com')

  process.env.NODE_ENV = prevEnv
  process.env.SUPER_ADMIN_API_BASE_URL = prevUrl

  // 2. Multiple enquiries under one normalized mobile number + Unauthorized / unverified approval guard
  const est1 = {
    estimateId: 'est_wire_1',
    fullName: 'Arjun Menon',
    mobileNumber: '9845012345',
    e164PhoneNumber: '+919845012345',
    country: 'India',
    countryCode: 'IN',
    projectCategory: 'exterior',
    exteriorService: 'design-cost',
    estimatedMinPrice: 450000,
    estimatedMaxPrice: 700000,
    currency: 'INR',
    pricingConfigured: true,
    leadStatus: 'New',
    isDeleted: false,
    createdAt: '2026-12-01T10:00:00.000Z',
  }
  const est2 = {
    ...est1,
    estimateId: 'est_wire_2',
    mobileNumber: '+91 98450 12345',
    projectCategory: 'interior',
    exteriorService: undefined,
    finishLevel: 'premium',
    estimatedMinPrice: 900000,
    estimatedMaxPrice: 1200000,
    createdAt: '2026-12-01T10:30:00.000Z',
  }
  await mockDb.collection('estimates').doc(est1.estimateId).set(est1)
  await mockDb.collection('estimates').doc(est2.estimateId).set(est2)

  const g1 = await crmMod.findOrCreateCustomerForEstimate(mockDb, est1)
  const g2 = await crmMod.findOrCreateCustomerForEstimate(mockDb, est2)
  assert.equal(g1.customer.customerId, g2.customer.customerId)
  assert.equal(g2.customer.linkedEstimateIds.length, 2)

  // Unauthenticated / invalid token approval must return 401
  const unauthReq = new Request('http://localhost:3000/api/admin/lead-verification/x/approve', {
    method: 'POST',
  })
  const unauthRes = await approveRouteMod.POST(unauthReq, {
    params: Promise.resolve({ customerId: g1.customer.customerId }),
  })
  assert.equal(unauthRes.status, 401)

  // Unverified customer group cannot be approved (400)
  const unverifiedApprove = await gatewayMod.approveCustomerGroupForSuperAdmin(mockDb, {
    customerId: g1.customer.customerId,
    adminUid: 'admin_1',
    adminEmail: 'admin@sylen.studio',
  })
  assert.equal(unverifiedApprove.success, false)
  assert.equal(unverifiedApprove.status, 400)

  // Verify customer group
  await mockDb.collection('customers').doc(g1.customer.customerId).update({
    verificationStatus: 'verified',
    verifiedAt: new Date().toISOString(),
  })

  // 3. Approval while production URL misconfigured -> local approval saved, syncSummary reports 'failed' (NOT false success!)
  process.env.NODE_ENV = 'production'
  process.env.SUPER_ADMIN_API_BASE_URL = 'http://localhost:4001'
  const misconfigApprove = await gatewayMod.approveCustomerGroupForSuperAdmin(mockDb, {
    customerId: g1.customer.customerId,
    adminUid: 'admin_1',
    adminEmail: 'admin@sylen.studio',
  })
  assert.equal(misconfigApprove.success, true)
  assert.equal(misconfigApprove.syncSummary?.displayStatus, 'failed')
  assert.equal(misconfigApprove.syncSummary?.displayLabel, 'Synchronization Failed')
  assert.match(misconfigApprove.syncSummary?.lastErrorSummary || '', /localhost/i)
  assert.equal(received.length, 0)

  // 4. Restore valid URL & re-approve (alreadyApproved=true) -> automatically retries unsynchronized outbox event & succeeds!
  process.env.NODE_ENV = 'test'
  process.env.SUPER_ADMIN_API_BASE_URL = `http://127.0.0.1:${port}`
  const recoveredApprove = await gatewayMod.approveCustomerGroupForSuperAdmin(mockDb, {
    customerId: g1.customer.customerId,
    adminUid: 'admin_1',
    adminEmail: 'admin@sylen.studio',
  })
  assert.equal(recoveredApprove.success, true)
  assert.equal(recoveredApprove.alreadyApproved, true)
  assert.equal(recoveredApprove.syncSummary?.displayStatus, 'synchronized')
  assert.equal(recoveredApprove.syncSummary?.displayLabel, 'Successfully Added to Super Admin')
  assert.equal(received.length, 1)
  assert.equal(received[0].path, '/api/v1/integrations/normal-admin/customers/sync')
  assert.equal(received[0].body.enquiries.length, 2)

  // 5. Duplicate approval after already synchronized -> idempotent, sends ZERO duplicate requests
  const dupApprove = await gatewayMod.approveCustomerGroupForSuperAdmin(mockDb, {
    customerId: g1.customer.customerId,
    adminUid: 'admin_1',
    adminEmail: 'admin@sylen.studio',
  })
  assert.equal(dupApprove.syncSummary?.displayStatus, 'synchronized')
  assert.equal(received.length, 1)

  // 6. Future enquiry from already-approved customer -> preserves approval & syncs repeat enquiry
  const estFuture = {
    ...est1,
    estimateId: 'est_wire_3_future',
    mobileNumber: '91-9845012345',
    createdAt: '2026-12-01T12:00:00.000Z',
  }
  await mockDb.collection('estimates').doc(estFuture.estimateId).set(estFuture)
  const rFuture = await crmMod.findOrCreateCustomerForEstimate(mockDb, estFuture)
  assert.equal(rFuture.customer.customerId, g1.customer.customerId)
  assert.equal(rFuture.customer.superAdminApprovalStatus, 'approved')
  const evFuture = await syncMod.queueApprovedCustomerNewEnquirySync(mockDb, {
    customer: rFuture.customer,
    estimate: estFuture,
    allEstimates: [est1, est2, estFuture],
  })
  assert.equal(evFuture.status, 'synchronized')
  assert.equal(received[1].path, '/api/v1/integrations/normal-admin/enquiries/sync')
  assert.equal(received[1].body.enquiries.length, 3)

  // 7. Error scenarios: invalid HMAC (401), MongoDB unavailable (503), invalid payload (400), and retry recovery
  serverMode = 'invalid_hmac'
  const evBadHmac = await syncMod.queueEnquiryDeletionSync(mockDb, {
    estimateIds: ['est_wire_1'],
    isDeleted: true,
    actorUid: 'admin_uid',
    actorEmail: 'admin@sylen.studio',
    operationId: 'op_bad_hmac',
  })
  assert.equal(evBadHmac.status, 'retry_scheduled')
  assert.equal(evBadHmac.lastHttpStatus, 401)

  serverMode = 'mongo_down'
  const evMongoDown = await syncMod.queueEnquiryDeletionSync(mockDb, {
    estimateIds: ['est_wire_1'],
    isDeleted: true,
    actorUid: 'admin_uid',
    actorEmail: 'admin@sylen.studio',
    operationId: 'op_mongo_down',
  })
  assert.equal(evMongoDown.status, 'retry_scheduled')
  assert.equal(evMongoDown.lastHttpStatus, 503)

  serverMode = 'bad_payload'
  const evBadPayload = await syncMod.queueEnquiryDeletionSync(mockDb, {
    estimateIds: ['est_wire_1'],
    isDeleted: true,
    actorUid: 'admin_uid',
    actorEmail: 'admin@sylen.studio',
    operationId: 'op_bad_payload',
  })
  assert.equal(evBadPayload.status, 'retry_scheduled')
  assert.equal(evBadPayload.lastHttpStatus, 400)

  // Recover backend and manually retry
  serverMode = 'ok'
  const retried = await syncMod.dispatchSuperAdminSyncEvent(mockDb, evMongoDown.syncEventId)
  assert.equal(retried.status, 'synchronized')

  // 8. Secret & stack trace sanitization check
  const dirtyErr = syncMod.sanitizeSyncError(
    'Error: failed at https://user:supersecret@api.example.com v1=abcdef1234567890abcdef1234567890\n    at Object.<anonymous> (/app/secret.ts:10:2)'
  )
  assert.ok(dirtyErr && !dirtyErr.includes('supersecret') && !dirtyErr.includes('/app/secret.ts') && !dirtyErr.includes('abcdef1234567890'))

  // Sanity check PIN token generation for auth
  const pinToken = authMod.createPinSessionToken('789123')
  assert.equal(authMod.verifyPinSessionToken(pinToken), true)

  console.log('ALL NORMAL ADMIN OUTBOX, GATEWAY, RETRY & SECURITY TESTS PASSED!')
} finally {
  server.close()
}
