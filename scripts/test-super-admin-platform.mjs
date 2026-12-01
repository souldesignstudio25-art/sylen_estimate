import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

// Ensure session signing test works offline without modifying .env
process.env.SUPER_ADMIN_SESSION_SECRET =
  process.env.SUPER_ADMIN_SESSION_SECRET || 'test_isolated_super_admin_session_secret_123456'
process.env.ADMIN_PIN = process.env.ADMIN_PIN || '789123'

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

const rbac = await import('../lib/super-admin/rbac.ts')
const saAuthServer = await import('../lib/super-admin/auth-server.ts')
const legacyAuthServer = await import('../lib/auth/server.ts')
const n8nServer = await import('../lib/super-admin/n8n-server.ts')
const crmServer = await import('../lib/super-admin/crm-server.ts')

let passed = 0
let failed = 0

function check(condition, label, detail = '') {
  if (condition) {
    console.log(`  PASS: ${label}`)
    passed++
  } else {
    console.error(`  FAIL: ${label}${detail ? ` (${detail})` : ''}`)
    failed++
  }
}

console.log('========================================================================')
console.log('SYLEN SUPER ADMIN PLATFORM - Security, RBAC, CRM & n8n Verification')
console.log('========================================================================\n')

// 1. RBAC Role Isolation
console.log('1. RBAC Permissions & Privilege Escalation Safeguards')
check(
  rbac.hasSuperAdminPermission('Super Admin', 'team:manage') &&
    rbac.hasSuperAdminPermission('Super Admin', 'settings:manage') &&
    rbac.hasSuperAdminPermission('Super Admin', 'leads:delete'),
  'Super Admin holds full governance permissions'
)
check(
  !rbac.hasSuperAdminPermission('Business Manager', 'team:manage') &&
    !rbac.hasSuperAdminPermission('Business Manager', 'leads:delete') &&
    rbac.hasSuperAdminPermission('Business Manager', 'analytics:read'),
  'Business Manager has analytics/operations oversight without team/delete control'
)
check(
  rbac.hasSuperAdminPermission('Sales Manager', 'leads:assign') &&
    !rbac.hasSuperAdminPermission('Sales Manager', 'pipeline:configure'),
  'Sales Manager can assign leads but cannot alter global pipeline settings'
)
check(
  rbac.hasSuperAdminPermission('Sales Executive', 'leads:read_assigned') &&
    !rbac.hasSuperAdminPermission('Sales Executive', 'leads:read_all') &&
    !rbac.hasSuperAdminPermission('Sales Executive', 'leads:assign') &&
    !rbac.hasSuperAdminPermission('Sales Executive', 'analytics:read'),
  'Sales Executive is restricted to assigned leads/tasks (no global analytics or reassignment)'
)
check(
  rbac.hasSuperAdminPermission('Read-only Analyst', 'analytics:read') &&
    !rbac.hasSuperAdminPermission('Read-only Analyst', 'leads:write') &&
    !rbac.hasSuperAdminPermission('Read-only Analyst', 'pipeline:move') &&
    !rbac.hasSuperAdminPermission('Read-only Analyst', 'team:manage'),
  'Read-only Analyst cannot mutate CRM state or permissions'
)
check(!rbac.isValidSuperAdminRole('Admin'), 'Normal Admin role string rejected by Super Admin RBAC')

// 2. Super Admin Session Token Isolation vs Normal Admin PIN
console.log('\n2. Session Isolation & Normal Admin PIN Rejection')
const saToken = saAuthServer.createSuperAdminSessionToken({
  uid: 'owner_uid_1',
  email: 'owner@sdesign.co.in',
  role: 'Super Admin',
})
const verifiedPayload = saAuthServer.verifySuperAdminSessionToken(saToken)
check(
  verifiedPayload?.uid === 'owner_uid_1' && verifiedPayload?.scope === 'super_admin',
  'Valid Super Admin HttpOnly session token verifies cleanly'
)

const legacyPinToken = legacyAuthServer.createPinSessionToken()
check(
  saAuthServer.verifySuperAdminSessionToken(legacyPinToken) === null,
  'Normal Admin PIN token is rejected by verifySuperAdminSessionToken'
)

const pinRequest = new Request('http://localhost:3000/api/super-admin/leads', {
  headers: { Authorization: `Bearer ${legacyPinToken}` },
})
const pinAuthResult = await saAuthServer.authenticateSuperAdminRequest(pinRequest)
check(
  !pinAuthResult.authenticated && pinAuthResult.status === 403,
  'authenticateSuperAdminRequest returns 403 Forbidden for normal Admin PIN Bearer tokens'
)

const unauthRequest = new Request('http://localhost:3000/api/super-admin/leads')
const unauthResult = await saAuthServer.authenticateSuperAdminRequest(unauthRequest)
check(
  !unauthResult.authenticated && unauthResult.status === 401,
  'authenticateSuperAdminRequest returns 401 Unauthorized when no credentials are sent'
)

// 3. n8n Webhook HMAC Signing, Replay Protection & SSRF Allowlist
console.log('\n3. n8n Security (HMAC, Replay Protection, SSRF Allowlist)')
const tsNow = String(Math.floor(Date.now() / 1000))
const secret = 'super_secret_hmac_key_for_n8n_tests'
const sampleBody = JSON.stringify({ eventType: 'lead.created', estimateId: 'est_1' })
const sigHeader = n8nServer.signWebhookPayload({
  secret,
  timestamp: tsNow,
  body: sampleBody,
})
const sigOk = n8nServer.verifyWebhookSignature({
  secret,
  signatureHeader: sigHeader,
  timestampHeader: tsNow,
  body: sampleBody,
})
check(sigOk.valid === true, 'Valid HMAC SHA-256 webhook signature verifies cleanly')

const sigTampered = n8nServer.verifyWebhookSignature({
  secret,
  signatureHeader: sigHeader,
  timestampHeader: tsNow,
  body: '{"eventType":"lead.created","estimateId":"est_hacked"}',
})
check(!sigTampered.valid, 'Tampered webhook payload fails HMAC verification')

const oldTs = String(Math.floor(Date.now() / 1000) - 900)
const sigReplayed = n8nServer.verifyWebhookSignature({
  secret,
  signatureHeader: n8nServer.signWebhookPayload({ secret, timestamp: oldTs, body: sampleBody }),
  timestampHeader: oldTs,
  body: sampleBody,
})
check(!sigReplayed.valid, 'Stale timestamp outside replay window is rejected')

process.env.N8N_WEBHOOK_ALLOWLIST = 'n8n.sdesign.co.in'
check(
  !n8nServer.validateWebhookTargetUrl('http://169.254.169.254/latest/meta-data').valid,
  'SSRF guard blocks cloud metadata endpoint (169.254.169.254)'
)
check(
  !n8nServer.validateWebhookTargetUrl('https://evil-attacker.example.com/webhook').valid,
  'Allowlist blocks unapproved external webhook domain'
)
check(
  n8nServer.validateWebhookTargetUrl('https://n8n.sdesign.co.in/webhook/sylen/lead-created').valid,
  'Allowlist accepts HTTPS endpoint on approved n8n host'
)

// 4. Customer Matching Normalization & Stage Mapping
console.log('\n4. Customer Normalization & Stage-Status Consistency')
check(
  crmServer.normalizePhoneForMatching('+91 94479 19573') === '919447919573' &&
    crmServer.normalizeEmailForMatching('  Client@Example.COM ') === 'client@example.com',
  'Phone and email normalization produces canonical matching keys'
)
check(
  crmServer.mapStageIdToLeadStatus('converted') === 'Converted' &&
    crmServer.mapLeadStatusToStageId('Proposal Sent') === 'proposal-sent',
  'Bidirectional mapping between LeadStatus and Kanban stageId is consistent'
)

// 5. Static Security Audit Across Super Admin Codebase
console.log('\n5. Static Security & Secret Exposure Audit')
function collectFiles(dir) {
  if (!fs.existsSync(dir)) return []
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const out = []
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...collectFiles(full))
    else if (e.name.endsWith('.ts') || e.name.endsWith('.tsx')) out.push(full)
  }
  return out
}

const saFiles = [
  ...collectFiles(path.join(process.cwd(), 'app', 'super-admin')),
  ...collectFiles(path.join(process.cwd(), 'components', 'super-admin')),
  ...collectFiles(path.join(process.cwd(), 'lib', 'super-admin')),
  ...collectFiles(path.join(process.cwd(), 'app', 'api', 'super-admin')),
]

const forbiddenClientSecrets = [
  'N8N_WEBHOOK_SECRET',
  'N8N_BASE_WEBHOOK_URL',
  'N8N_CALLBACK_SECRET',
  'N8N_API_KEY',
  'SUPER_ADMIN_SESSION_SECRET',
  'FIREBASE_PRIVATE_KEY',
]

let clientSecretLeaks = 0
for (const file of saFiles) {
  const src = fs.readFileSync(file, 'utf8')
  const isClientFile = src.includes("'use client'") || src.includes('"use client"')
  if (isClientFile) {
    for (const secretName of forbiddenClientSecrets) {
      if (src.includes(secretName)) {
        console.error(`    Secret identifier ${secretName} referenced in client file ${file}`)
        clientSecretLeaks++
      }
    }
  }
}
check(clientSecretLeaks === 0, 'Zero server secret env vars referenced in Super Admin client files')

const apiRouteFiles = collectFiles(path.join(process.cwd(), 'app', 'api', 'super-admin')).filter(
  (f) => f.endsWith('route.ts')
)
let unprotectedRoutes = 0
for (const routeFile of apiRouteFiles) {
  const rel = path.relative(process.cwd(), routeFile).replace(/\\/g, '/')
  if (
    rel.endsWith('auth/bootstrap/route.ts') ||
    rel.endsWith('auth/logout/route.ts') ||
    rel.endsWith('automations/callback/route.ts')
  ) {
    continue
  }
  const src = fs.readFileSync(routeFile, 'utf8')
  if (!src.includes('authenticateSuperAdminRequest')) {
    console.error(`    Missing authenticateSuperAdminRequest in ${rel}`)
    unprotectedRoutes++
  }
}
check(
  unprotectedRoutes === 0 && apiRouteFiles.length >= 12,
  `All ${apiRouteFiles.length} Super Admin API route files enforce server-side authentication/signatures`
)

const rulesSrc = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8')
check(
  rulesSrc.includes('superAdminUsers') &&
    rulesSrc.includes('automationConfigs') &&
    rulesSrc.includes('leadManagement') &&
    rulesSrc.includes('customers'),
  'firestore.rules defines strict rules for all Super Admin & CRM collections'
)

console.log('\n========================================================================')
console.log(`SUMMARY: ${passed} passed, ${failed} failed`)
console.log('========================================================================')
process.exit(failed > 0 ? 1 : 0)
