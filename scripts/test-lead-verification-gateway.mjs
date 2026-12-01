import fs from 'node:fs'
import path from 'node:path'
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

const phoneMod = await import('../lib/utils/phone.ts')
const crmMod = await import('../lib/super-admin/crm-server.ts')
const gatewayMod = await import('../lib/crm/verification-gateway.ts')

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

// Lightweight faithful in-memory Firestore mock matching Firebase Admin SDK methods used by gateway
function createInMemoryFirestore() {
  const store = new Map() // collectionName -> Map<docId, object>
  let autoIdCounter = 1

  const getCol = (name) => {
    if (!store.has(name)) store.set(name, new Map())
    return store.get(name)
  }

  const clone = (obj) => (obj === undefined ? undefined : JSON.parse(JSON.stringify(obj)))

  const makeDocRef = (colName, id) => {
    const docId = id || `auto_${autoIdCounter++}`
    return {
      id: docId,
      async get() {
        const data = getCol(colName).get(docId)
        return {
          id: docId,
          exists: data !== undefined,
          ref: makeDocRef(colName, docId),
          data: () => clone(data),
        }
      },
      async set(data) {
        getCol(colName).set(docId, clone(data))
      },
      async update(updates) {
        const existing = getCol(colName).get(docId)
        if (!existing) throw new Error(`Document ${colName}/${docId} missing`)
        getCol(colName).set(docId, { ...clone(existing), ...clone(updates) })
      },
    }
  }

  const makeQuery = (colName, filters = [], limitNum = Infinity) => ({
    where(field, op, value) {
      return makeQuery(colName, [...filters, { field, op, value }], limitNum)
    },
    limit(n) {
      return makeQuery(colName, filters, n)
    },
    count() {
      return {
        async get() {
          const res = await makeQuery(colName, filters, limitNum).get()
          return { data: () => ({ count: res.size }) }
        },
      }
    },
    async get() {
      const col = getCol(colName)
      const matched = []
      for (const [docId, docData] of col.entries()) {
        let ok = true
        for (const f of filters) {
          if (f.op === '==' && docData[f.field] !== f.value) ok = false
        }
        if (ok) {
          matched.push({
            id: docId,
            exists: true,
            ref: makeDocRef(colName, docId),
            data: () => clone(docData),
          })
          if (matched.length >= limitNum) break
        }
      }
      return {
        empty: matched.length === 0,
        size: matched.length,
        docs: matched,
      }
    },
  })

  return {
    _store: store,
    collection(colName) {
      return {
        doc(id) {
          return makeDocRef(colName, id)
        },
        ...makeQuery(colName),
      }
    },
    batch() {
      const ops = []
      return {
        set(ref, data) {
          ops.push(() => ref.set(data))
        },
        update(ref, data) {
          ops.push(() => ref.update(data))
        },
        async commit() {
          for (const op of ops) await op()
        },
      }
    },
    async runTransaction(fn) {
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data) => ref.set(data),
        update: (ref, data) => ref.update(data),
      }
      return fn(tx)
    },
  }
}

console.log('========================================================================')
console.log('SYLEN ENQUIRIES - Lead Verification & Super Admin Approval Gateway Suite')
console.log('========================================================================\n')

// 1. Mobile Number Normalization & Canonical Keying
console.log('1. Mobile Number Normalization & Unique Customer Keying')
const formats = ['9876543210', '+91 9876543210', '91-9876543210', '+91-98765-43210']
const normalizedResults = formats.map((f) =>
  phoneMod.normalizeCustomerMobileKey(f, 'IN', '+91')
)
check(
  normalizedResults.every((r) => r.isValid && r.canonicalE164 === '+919876543210' && r.normalizedDigitsKey === '919876543210'),
  'All 4 Indian phone formatting variants resolve to +919876543210'
)

const usNum = phoneMod.normalizeCustomerMobileKey('+1 (202) 555-0123', 'US', '+1')
const uaeNum = phoneMod.normalizeCustomerMobileKey('501234567', 'AE', '+971')
check(
  usNum.isValid && usNum.canonicalE164 === '+12025550123' &&
    uaeNum.isValid && uaeNum.canonicalE164 === '+971501234567',
  'International numbers normalize accurately with distinct country codes'
)

const invalid1 = phoneMod.normalizeCustomerMobileKey('12345', 'IN', '+91')
const invalid2 = phoneMod.normalizeCustomerMobileKey('not-a-phone', 'IN', '+91')
check(!invalid1.isValid && !invalid2.isValid, 'Invalid phone numbers are rejected before matching')

const invEst1 = {
  estimateId: 'est_inv_1',
  fullName: 'Test One',
  mobileNumber: '12345',
  e164PhoneNumber: '',
  email: 'same@example.com',
  country: 'India',
  countryCode: 'IN',
}
const invEst2 = {
  estimateId: 'est_inv_2',
  fullName: 'Test Two',
  mobileNumber: '12345',
  e164PhoneNumber: '',
  email: 'same@example.com',
  country: 'India',
  countryCode: 'IN',
}
check(
  crmMod.buildCustomerIdFromEstimate(invEst1) !== crmMod.buildCustomerIdFromEstimate(invEst2),
  'Invalid phone estimates never group together even when sharing an email'
)

// 2. Customer Grouping & Gateway Isolation (Pending vs Verified vs Approved)
console.log('\n2. Customer Mobile Grouping, Pending Isolation & Approval Gateway')
const db = createInMemoryFirestore()

const estA = {
  estimateId: 'est_john_interior',
  fullName: 'John Abraham',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '9876543210',
  e164PhoneNumber: '+919876543210',
  email: 'john@example.com',
  projectCategory: 'interior',
  spaceSelectionMode: 'standard',
  propertyType: '3 BHK',
  finishLevel: 'premium',
  estimatedMinPrice: 1200000,
  estimatedMaxPrice: 1550000,
  currency: 'INR',
  pricingConfigured: true,
  leadStatus: 'New',
  contactStatus: 'Pending',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  source: 'Web',
  isDeleted: false,
}

const estB = {
  ...estA,
  estimateId: 'est_john_exterior',
  mobileNumber: '+91-98765-43210',
  e164PhoneNumber: '+91 98765 43210',
  email: 'john.second@example.com',
  projectCategory: 'exterior',
  exteriorService: 'construction-cost',
  exteriorPackageTier: 'standard',
  estimatedMinPrice: 3000000,
  estimatedMaxPrice: 3600000,
  createdAt: '2026-12-01T11:00:00.000Z',
  updatedAt: '2026-12-01T11:00:00.000Z',
}

const estOther = {
  ...estA,
  estimateId: 'est_sara_uae',
  fullName: 'Sara Ali',
  country: 'United Arab Emirates',
  countryCode: 'AE',
  mobileNumber: '501234567',
  e164PhoneNumber: '+971501234567',
  email: 'sara@example.com',
  estimatedMinPrice: 900000,
  estimatedMaxPrice: 1100000,
}

await db.collection('estimates').doc(estA.estimateId).set(estA)
await db.collection('estimates').doc(estB.estimateId).set(estB)
await db.collection('estimates').doc(estOther.estimateId).set(estOther)

const rA = await crmMod.findOrCreateCustomerForEstimate(db, estA)
const rB = await crmMod.findOrCreateCustomerForEstimate(db, estB)
const rOther = await crmMod.findOrCreateCustomerForEstimate(db, estOther)

check(rA.createdNewGroup === true && rA.customer.verificationStatus === 'pending', 'New mobile group starts pending verification')
check(
  rB.createdNewGroup === false &&
    rB.customer.customerId === rA.customer.customerId &&
    rB.customer.linkedEstimateIds?.length === 2,
  'Second enquiry with formatted variant of same mobile attaches to the SAME customer group'
)
check(rOther.customer.customerId !== rA.customer.customerId, 'Different mobile number creates separate group')

const preApprovalSuperLeads = await crmMod.loadEnrichedLeads(db)
check(
  preApprovalSuperLeads.leads.length === 0 && preApprovalSuperLeads.customersMap.size === 0,
  'Pending customer groups are 100% hidden from Super Admin loadEnrichedLeads'
)
check(
  (await crmMod.ensureLeadCrmForEstimate(db, estA)) === null,
  'Direct ensureLeadCrmForEstimate returns null for pending enquiry'
)

// Pending group cannot be approved directly
const prematureApprove = await gatewayMod.approveCustomerGroupForSuperAdmin(db, {
  customerId: rA.customer.customerId,
  adminUid: 'admin_1',
  adminEmail: 'admin@sdesign.co.in',
})
check(
  !prematureApprove.success && prematureApprove.status === 400,
  'Pending group cannot be approved into Super Admin before verification'
)

// Verify John's group, then approve into Super Admin
await db.collection('customers').doc(rA.customer.customerId).update({
  verificationStatus: 'verified',
  verifiedAt: new Date().toISOString(),
  verifiedByAdminUid: 'admin_1',
})

const approvedRes = await gatewayMod.approveCustomerGroupForSuperAdmin(db, {
  customerId: rA.customer.customerId,
  adminUid: 'admin_1',
  adminEmail: 'admin@sdesign.co.in',
})
check(
  approvedRes.success &&
    !approvedRes.alreadyApproved &&
    approvedRes.linkedEstimatesCount === 2 &&
    approvedRes.customer?.superAdminApprovalStatus === 'approved',
  'Verified group approval publishes BOTH linked enquiries into Super Admin under 1 customer'
)

const postApprovalSuperLeads = await crmMod.loadEnrichedLeads(db)
check(
  postApprovalSuperLeads.leads.length === 2 &&
    postApprovalSuperLeads.customersMap.size === 1 &&
    postApprovalSuperLeads.leads.every((l) => l.customer?.customerId === rA.customer.customerId),
  'Super Admin now sees only approved customer (1) and both its enquiries (2), NOT pending Sara'
)

// Idempotency check
const repeatApprove = await gatewayMod.approveCustomerGroupForSuperAdmin(db, {
  customerId: rA.customer.customerId,
  adminUid: 'admin_2',
  adminEmail: 'admin2@sdesign.co.in',
})
check(
  repeatApprove.success &&
    repeatApprove.alreadyApproved === true &&
    (await db.collection('customers').get()).size === 2,
  'Repeated approval is idempotent and creates zero duplicate customers'
)

// Future enquiry from already-approved customer
console.log('\n3. Future Enquiry From Already-Approved Customer')
const estFuture = {
  ...estA,
  estimateId: 'est_john_design_future',
  mobileNumber: '91-9876543210',
  e164PhoneNumber: '+919876543210',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  estimatedMinPrice: 75000,
  estimatedMaxPrice: 125000,
  createdAt: '2026-12-01T14:00:00.000Z',
  updatedAt: '2026-12-01T14:00:00.000Z',
}
await db.collection('estimates').doc(estFuture.estimateId).set(estFuture)
const rFuture = await crmMod.findOrCreateCustomerForEstimate(db, estFuture)
check(
  rFuture.customer.customerId === rA.customer.customerId &&
    crmMod.isCustomerApprovedForSuperAdmin(rFuture.customer) &&
    rFuture.customer.linkedEstimateIds?.length === 3,
  'Future enquiry attaches to existing approved customer preserving verified + approved status'
)
await crmMod.provisionCrmForApprovedEstimate(db, estFuture, rFuture.customer, 'system')
const afterFutureSuperLeads = await crmMod.loadEnrichedLeads(db)
check(
  afterFutureSuperLeads.leads.length === 3 &&
    afterFutureSuperLeads.customersMap.size === 1 &&
    afterFutureSuperLeads.leads.some((l) => l.estimateId === 'est_john_design_future'),
  'Future enquiry from approved customer becomes automatically visible in Super Admin CRM'
)

// Preserving historical estimates untouched
const origEstA = (await db.collection('estimates').doc('est_john_interior').get()).data()
check(
  origEstA.estimatedMinPrice === 1200000 && origEstA.estimatedMaxPrice === 1550000,
  'Original estimate pricing snapshot remains completely unchanged after verification & approval'
)

// Dashboard summary counting rules
const rejectedUpdate = await db
  .collection('customers')
  .doc(rOther.customer.customerId)
  .update({ verificationStatus: 'rejected', superAdminApprovalStatus: 'not_approved' })
void rejectedUpdate

const allCustDocs = (await db.collection('customers').get()).docs.map((d) => d.data())
const summary = gatewayMod.computeVerificationDashboardSummary(allCustDocs, 4)
check(
  summary.totalUniqueLeads === 2 &&
    summary.verifiedLeads === 1 &&
    summary.rejectedLeads === 1 &&
    summary.approvedForSuperAdmin === 1 &&
    summary.totalEnquiries === 4,
  'Dashboard summary counts unique leads, statuses, approvals, and total enquiries separately'
)

// 4. Route Security Boundary Check (No approve/verify endpoints under /api/super-admin)
console.log('\n4. Route Security Separation Audit')
const saApiDir = path.join(process.cwd(), 'app', 'api', 'super-admin')
const saFiles = []
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name)
    if (e.isDirectory()) walk(full)
    else if (e.name.endsWith('.ts')) saFiles.push(full)
  }
}
walk(saApiDir)
const hasDirectApproveInSA = saFiles.some((f) => f.includes('approve') || f.includes('verify-lead'))
const syncEstSrc = fs.readFileSync(
  path.join(process.cwd(), 'lib', 'super-admin', 'crm-server.ts'),
  'utf8'
)
check(
  !hasDirectApproveInSA &&
    syncEstSrc.includes('if (!isCustomerApprovedForSuperAdmin(customer))') &&
    syncEstSrc.includes('customer.new_enquiry_received'),
  'Super Admin has zero direct approval routes and public submission respects approval gateway'
)

console.log('\n========================================================================')
console.log(`SUMMARY: ${passed} passed, ${failed} failed`)
console.log('========================================================================')
process.exit(failed > 0 ? 1 : 0)
