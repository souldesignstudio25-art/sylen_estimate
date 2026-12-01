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

const delMod = await import('../lib/crm/enquiry-deletion.ts')
const crmMod = await import('../lib/super-admin/crm-server.ts')
const gatewayMod = await import('../lib/crm/verification-gateway.ts')

let passed = 0
let failed = 0

function check(cond, label, detail = '') {
  if (cond) {
    console.log(`  PASS: ${label}`)
    passed++
  } else {
    console.error(`  FAIL: ${label}${detail ? ` (${detail})` : ''}`)
    failed++
  }
}

function createMockDb() {
  const store = new Map()
  let autoId = 1

  const getCol = (name) => {
    if (!store.has(name)) store.set(name, new Map())
    return store.get(name)
  }

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))

  const docRef = (col, id) => {
    const docId = id || `auto_${autoId++}`
    return {
      id: docId,
      async get() {
        const d = getCol(col).get(docId)
        return { id: docId, exists: d !== undefined, ref: docRef(col, docId), data: () => clone(d) }
      },
      async set(d) {
        getCol(col).set(docId, clone(d))
      },
      async update(u) {
        const cur = getCol(col).get(docId)
        if (!cur) throw new Error(`${col}/${docId} missing`)
        getCol(col).set(docId, { ...clone(cur), ...clone(u) })
      },
      async delete() {
        getCol(col).delete(docId)
      },
    }
  }

  const makeQuery = (col, filters = [], lim = Infinity) => ({
    where(field, op, value) {
      return makeQuery(col, [...filters, { field, op, value }], lim)
    },
    limit(n) {
      return makeQuery(col, filters, n)
    },
    count() {
      return {
        async get() {
          const r = await makeQuery(col, filters, lim).get()
          return { data: () => ({ count: r.size }) }
        },
      }
    },
    async get() {
      const out = []
      for (const [id, d] of getCol(col).entries()) {
        if (filters.every((f) => f.op === '==' && d[f.field] === f.value)) {
          out.push({ id, exists: true, ref: docRef(col, id), data: () => clone(d) })
          if (out.length >= lim) break
        }
      }
      return { empty: out.length === 0, size: out.length, docs: out }
    },
  })

  return {
    _store: store,
    collection: (name) => ({ doc: (id) => docRef(name, id), ...makeQuery(name) }),
    batch() {
      const ops = []
      return {
        set: (r, d) => ops.push(() => r.set(d)),
        update: (r, d) => ops.push(() => r.update(d)),
        delete: (r) => ops.push(() => r.delete()),
        async commit() {
          for (const op of ops) await op()
        },
      }
    },
    async runTransaction(fn) {
      return fn({
        get: (r) => r.get(),
        set: (r, d) => r.set(d),
        update: (r, d) => r.update(d),
      })
    },
  }
}

console.log('========================================================================')
console.log('SYLEN ENQUIRIES - Bulk Delete, Restoration & CRM Protection Test Suite')
console.log('========================================================================\n')

const db = createMockDb()

const baseEst = {
  fullName: 'Priya Menon',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '9447919573',
  e164PhoneNumber: '+919447919573',
  email: 'priya@example.com',
  projectCategory: 'interior',
  finishLevel: 'premium',
  estimatedMinPrice: 800000,
  estimatedMaxPrice: 1100000,
  currency: 'INR',
  pricingConfigured: true,
  leadStatus: 'New',
  contactStatus: 'Pending',
  source: 'Web',
  isDeleted: false,
}

const e1 = { ...baseEst, estimateId: 'est_p1', createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' }
const e2 = { ...baseEst, estimateId: 'est_p2', projectCategory: 'exterior', exteriorService: 'design-cost', estimatedMinPrice: 90000, estimatedMaxPrice: 140000, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' }
const e3 = { ...baseEst, estimateId: 'est_p3', projectCategory: 'exterior', exteriorService: 'construction-cost', estimatedMinPrice: 2500000, estimatedMaxPrice: 3100000, createdAt: '2026-12-01T11:00:00.000Z', updatedAt: '2026-12-01T11:00:00.000Z' }

for (const e of [e1, e2, e3]) {
  await db.collection('estimates').doc(e.estimateId).set(e)
}
const { customer } = await crmMod.findOrCreateCustomerForEstimate(db, e1)
await crmMod.findOrCreateCustomerForEstimate(db, e2)
await crmMod.findOrCreateCustomerForEstimate(db, e3)

// Verify and approve Priya's customer group with CRM activity & follow-up task
await db.collection('customers').doc(customer.customerId).update({
  verificationStatus: 'verified',
  verifiedAt: new Date().toISOString(),
  verifiedByAdminUid: 'admin_1',
})
await gatewayMod.approveCustomerGroupForSuperAdmin(db, {
  customerId: customer.customerId,
  adminUid: 'admin_1',
  adminEmail: 'admin@sdesign.co.in',
})
await db.collection('followUpTasks').doc('tsk_keep_1').set({
  taskId: 'tsk_keep_1',
  estimateId: 'est_p1',
  customerId: customer.customerId,
  title: 'Call Priya',
  status: 'Pending',
  dueAt: '2026-12-05T10:00:00.000Z',
})

console.log('1. Bulk Soft Delete Preserves Sibling Enquiries, Customer Group & CRM History')
const delRes = await delMod.softDeleteEnquiries(db, {
  estimateIds: ['est_p1', 'est_p2'],
  actorUid: 'admin_1',
  actorEmail: 'admin@sdesign.co.in',
  reason: 'Duplicate customer quote tests',
})
check(
  delRes.succeededCount === 2 && delRes.failedCount === 0 && delRes.bulkOperationId.startsWith('bulk_del_'),
  'Bulk soft delete succeeded for 2 selected enquiries with unique bulkOperationId'
)

const e1After = (await db.collection('estimates').doc('est_p1').get()).data()
const e3After = (await db.collection('estimates').doc('est_p3').get()).data()
const custAfter = (await db.collection('customers').doc(customer.customerId).get()).data()
const mgmt1After = (await db.collection('leadManagement').doc('est_p1').get()).data()
const taskKeep = (await db.collection('followUpTasks').doc('tsk_keep_1').get()).data()

check(
  e1After.isDeleted === true &&
    e1After.deletedBy === 'admin@sdesign.co.in' &&
    e1After.deletionReason === 'Duplicate customer quote tests' &&
    e1After.estimatedMinPrice === 800000,
  'Soft delete sets metadata while preserving original estimate prices'
)
check(e3After.isDeleted === false, 'Unselected sibling enquiry est_p3 under same mobile remains active')
check(
  custAfter && custAfter.totalEnquiries === 1 && custAfter.superAdminApprovalStatus === 'approved',
  'Approved customer record preserved and totalEnquiries accurately recalculated to 1'
)
check(mgmt1After.isArchived === true, 'Deleted approved enquiry CRM opportunity marked isArchived=true')
check(Boolean(taskKeep), 'Related Super Admin followUpTasks and CRM activities preserved')

const superActiveAfterPartial = await crmMod.loadEnrichedLeads(db)
check(
  superActiveAfterPartial.leads.length === 1 && superActiveAfterPartial.leads[0].estimateId === 'est_p3',
  'Super Admin active CRM hides deleted enquiries (est_p1, est_p2) and keeps est_p3'
)

console.log('\n2. Idempotency, Partial Failures & Empty Customer Protection')
const partialRes = await delMod.softDeleteEnquiries(db, {
  estimateIds: ['est_p1', 'est_nonexistent_999'],
  actorUid: 'admin_1',
  actorEmail: 'admin@sdesign.co.in',
})
check(
  partialRes.skippedCount === 1 && partialRes.failedCount === 1 && partialRes.failures[0].estimateId === 'est_nonexistent_999',
  'Already-deleted ID skipped idempotently and missing ID reported cleanly without failing batch'
)

await delMod.softDeleteEnquiries(db, {
  estimateIds: ['est_p3'],
  actorUid: 'admin_1',
  actorEmail: 'admin@sdesign.co.in',
})
const custAllDeleted = (await db.collection('customers').doc(customer.customerId).get()).data()
const superAfterAllDeleted = await crmMod.loadEnrichedLeads(db)
check(
  Boolean(custAllDeleted) && custAllDeleted.totalEnquiries === 0 && superAfterAllDeleted.leads.length === 0,
  'Deleting all enquiries keeps customer record intact (totalEnquiries=0) and leaves 0 active Super Admin leads'
)

console.log('\n3. Filter & Trash View Separation + Restoration')
const allEstRaw = (await db.collection('estimates').get()).docs.map((d) => d.data())
const activeList = delMod.filterAndSortEnquiries(allEstRaw, { view: 'active' })
const trashList = delMod.filterAndSortEnquiries(allEstRaw, { view: 'trash' })
check(
  activeList.records.length === 0 && activeList.activeCount === 0 && trashList.records.length === 3 && trashList.trashCount === 3,
  'Filter helper cleanly separates Active Enquiries (0) vs Trash (3)'
)

const restoreRes = await delMod.restoreEnquiries(db, {
  estimateIds: ['est_p1', 'est_p3'],
  actorUid: 'admin_1',
  actorEmail: 'admin@sdesign.co.in',
})
const custRestored = (await db.collection('customers').doc(customer.customerId).get()).data()
const superRestored = await crmMod.loadEnrichedLeads(db)
check(
  restoreRes.succeededCount === 2 &&
    custRestored.totalEnquiries === 2 &&
    superRestored.leads.length === 2,
  'Bulk restore returns est_p1 & est_p3 to exact customer group (totalEnquiries=2) and restores Super Admin CRM visibility'
)

console.log('\n4. Permanent Delete Guard & Audit Trail')
const activePermFail = await delMod.permanentlyDeleteEnquiries(db, {
  estimateIds: ['est_p1'],
  actorUid: 'owner_1',
  actorEmail: 'owner@sdesign.co.in',
})
check(
  activePermFail.failedCount === 1 && activePermFail.succeededCount === 0,
  'Active enquiry cannot be permanently deleted until moved to Trash first'
)

const trashPermOk = await delMod.permanentlyDeleteEnquiries(db, {
  estimateIds: ['est_p2'],
  actorUid: 'owner_1',
  actorEmail: 'owner@sdesign.co.in',
  reason: 'Confirmed spam cleanup',
})
const e2Gone = await db.collection('estimates').doc('est_p2').get()
const custAfterPerm = (await db.collection('customers').doc(customer.customerId).get()).data()
check(
  trashPermOk.succeededCount === 1 &&
    !e2Gone.exists &&
    custAfterPerm &&
    custAfterPerm.linkedEstimateIds.length === 2 &&
    !custAfterPerm.linkedEstimateIds.includes('est_p2'),
  'Permanent delete removes only the trashed estimate while preserving customer group and other active enquiries'
)

const auditDocs = (await db.collection('auditLogs').get()).docs.map((d) => d.data())
check(
  auditDocs.some((a) => a.action === 'BULK_SOFT_DELETE_ENQUIRIES') &&
    auditDocs.some((a) => a.action === 'BULK_RESTORE_ENQUIRIES') &&
    auditDocs.some((a) => a.action === 'BULK_PERMANENT_DELETE_ENQUIRIES'),
  'Audit logs record bulk soft delete, bulk restore, and permanent delete events with operation IDs'
)

console.log('\n========================================================================')
console.log(`SUMMARY: ${passed} passed, ${failed} failed`)
console.log('========================================================================')
process.exit(failed > 0 ? 1 : 0)
