import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier
    if (target === 'next/server') {
      target = 'next/server.js'
    } else if (target.startsWith('@/')) {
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
process.env.ADMIN_PIN = '789123'
process.env.SUPER_ADMIN_SYNC_SECRET = 'shared_test_sync_secret_1234567890'

const gatewayMod = await import('../lib/crm/verification-gateway.ts')
const deletionMod = await import('../lib/crm/verification-deletion.ts')
const crmMod = await import('../lib/super-admin/crm-server.ts')
const bulkRouteMod = await import('../app/api/admin/lead-verification/bulk/route.ts')
const listRouteMod = await import('../app/api/admin/lead-verification/route.ts')
const detailRouteMod = await import('../app/api/admin/lead-verification/[customerId]/route.ts')

function makeInMemoryFirestore() {
  const cols = new Map()
  let autoId = 0

  const getCol = (name) => {
    if (!cols.has(name)) cols.set(name, new Map())
    return cols.get(name)
  }

  const makeDocRef = (colName, id) => ({
    id,
    async get() {
      const m = getCol(colName)
      return { id, ref: this, exists: m.has(id), data: () => m.get(id) }
    },
    async set(data) {
      getCol(colName).set(id, structuredClone(data))
    },
    async update(patch) {
      const m = getCol(colName)
      const prev = m.get(id) || {}
      m.set(id, structuredClone({ ...prev, ...patch }))
    },
    async delete() {
      getCol(colName).delete(id)
    },
  })

  const buildQuery = (colName, filters = [], maxDocs = null) => ({
    where(field, op, val) {
      return buildQuery(colName, [...filters, { field, op, val }], maxDocs)
    },
    limit(n) {
      return buildQuery(colName, filters, n)
    },
    async get() {
      let entries = Array.from(getCol(colName).entries()).filter(([, data]) =>
        filters.every(({ field, op, val }) => {
          const cur = data?.[field]
          if (op === '==') return cur === val
          if (op === '!=') return cur !== val
          return true
        })
      )
      if (maxDocs !== null) entries = entries.slice(0, maxDocs)
      const docs = entries.map(([id, data]) => ({
        id,
        ref: makeDocRef(colName, id),
        data: () => structuredClone(data),
      }))
      return { empty: docs.length === 0, size: docs.length, docs }
    },
    count() {
      const self = this
      return {
        async get() {
          const snap = await self.get()
          return { data: () => ({ count: snap.size }) }
        },
      }
    },
  })

  return {
    _cols: cols,
    collection(name) {
      return {
        doc(id) {
          const docId = id || `auto_${++autoId}`
          return makeDocRef(name, docId)
        },
        where(field, op, val) {
          return buildQuery(name, [{ field, op, val }])
        },
        async get() {
          return buildQuery(name).get()
        },
      }
    },
    batch() {
      const ops = []
      return {
        update(ref, patch) {
          ops.push(() => ref.update(patch))
        },
        set(ref, data) {
          ops.push(() => ref.set(data))
        },
        async commit() {
          for (const op of ops) await op()
        },
      }
    },
    async runTransaction(fn) {
      const tx = {
        get: (ref) => ref.get(),
        update: (ref, patch) => ref.update(patch),
        set: (ref, data) => ref.set(data),
      }
      return fn(tx)
    },
  }
}

const db = makeInMemoryFirestore()

// Seed estimates & customer groups representing pending, verified, approved, and pagination datasets
async function seedGroup(params) {
  const est = {
    estimateId: params.estimateId,
    fullName: params.fullName,
    mobileNumber: params.mobile,
    e164PhoneNumber: params.e164,
    email: params.email,
    country: 'India',
    countryCode: '+91',
    projectCategory: 'interior',
    finishLevel: 'Luxury',
    estimatedMinPrice: params.minPrice || 900000,
    estimatedMaxPrice: params.maxPrice || 1350000,
    currency: 'INR',
    pricingConfigured: true,
    leadStatus: 'New',
    isDeleted: false,
    createdAt: params.createdAt || new Date().toISOString(),
  }
  await db.collection('estimates').doc(est.estimateId).set(est)
  const res = await crmMod.findOrCreateCustomerForEstimate(db, est)
  const customerId = res.customer.customerId

  if (params.verified) {
    await db.collection('customers').doc(customerId).update({
      verificationStatus: 'verified',
      verifiedAt: '2026-12-01T10:00:00.000Z',
      verifiedByAdminUid: 'admin_1',
      verifiedByAdminEmail: 'admin@sylen.studio',
    })
  }
  if (params.approved) {
    await gatewayMod.approveCustomerGroupForSuperAdmin(db, {
      customerId,
      adminUid: 'admin_1',
      adminEmail: 'admin@sylen.studio',
    })
  }
  return { customerId, estimateId: est.estimateId }
}

const gPending = await seedGroup({
  estimateId: 'est_vg_pending',
  fullName: 'Pending Customer',
  mobile: '9876543201',
  e164: '+919876543201',
  email: 'pending@example.com',
  createdAt: '2026-12-01T08:00:00.000Z',
})

const gVerified = await seedGroup({
  estimateId: 'est_vg_verified',
  fullName: 'Verified Customer',
  mobile: '9876543202',
  e164: '+919876543202',
  email: 'verified@example.com',
  verified: true,
  createdAt: '2026-12-01T09:00:00.000Z',
})

const gApproved = await seedGroup({
  estimateId: 'est_vg_approved',
  fullName: 'Approved Customer',
  mobile: '9876543203',
  e164: '+919876543203',
  email: 'approved@example.com',
  verified: true,
  approved: true,
  createdAt: '2026-12-01T10:00:00.000Z',
})

// Seed pre-existing follow-up on approved lead to prove history preservation
await db.collection('followUpTasks').doc('tsk_vg_1').set({
  taskId: 'tsk_vg_1',
  estimateId: gApproved.estimateId,
  customerId: gApproved.customerId,
  title: 'Call Approved Customer',
  status: 'Pending',
  dueAt: '2026-12-05T10:00:00.000Z',
})

// 1. Individual Pending Group Deletion
const delPending = await deletionMod.softDeleteVerificationGroups(db, {
  customerIds: [gPending.customerId],
  actorUid: 'admin_1',
  actorEmail: 'admin@sylen.studio',
  reason: 'Duplicate test request',
})
assert.equal(delPending.succeededCount, 1)
const pAfter = (await db.collection('customers').doc(gPending.customerId).get()).data()
assert.equal(pAfter.isDeleted, true)
assert.equal(pAfter.deletedBy, 'admin@sylen.studio')
assert.equal(pAfter.deletionReason, 'Duplicate test request')
assert.equal(pAfter.verificationStatus, 'pending')
assert.equal((await db.collection('estimates').doc(gPending.estimateId).get()).data().isDeleted, false)
console.log('PASS 1: Individual pending group soft deletion preserves original estimate & pending status')

// 2. Individual Verified (not approved) Group Deletion
const delVerified = await deletionMod.softDeleteVerificationGroups(db, {
  customerIds: [gVerified.customerId],
  actorUid: 'admin_1',
  actorEmail: 'admin@sylen.studio',
})
assert.equal(delVerified.succeededCount, 1)
const vAfter = (await db.collection('customers').doc(gVerified.customerId).get()).data()
assert.equal(vAfter.isDeleted, true)
assert.equal(vAfter.verificationStatus, 'verified', 'Verification history must be preserved')
assert.equal(vAfter.superAdminApprovalStatus, 'not_approved')
console.log('PASS 2: Individual verified group soft deletion preserves verified status')

// 3. Approved Group Deletion with Super Admin Relationship Protection
const delApproved = await deletionMod.softDeleteVerificationGroups(db, {
  customerIds: [gApproved.customerId],
  actorUid: 'admin_1',
  actorEmail: 'admin@sylen.studio',
  reason: 'Customer paused project until Q2',
})
assert.equal(delApproved.succeededCount, 1)
assert.equal(delApproved.approvedGroupsAffected, 1)
const aAfter = (await db.collection('customers').doc(gApproved.customerId).get()).data()
assert.equal(aAfter.isDeleted, true)
assert.equal(aAfter.verificationStatus, 'verified', 'Approved group must NOT be auto-marked rejected')
assert.equal(aAfter.superAdminApprovalStatus, 'approved', 'Approval flag remains independent from deletion')
assert.equal(crmMod.isCustomerApprovedForSuperAdmin(aAfter), false, 'Deleted group hidden from active Super Admin')

// Original estimate, CRM leadManagement record, activities, and follow-up preserved
assert.equal((await db.collection('estimates').doc(gApproved.estimateId).get()).data().estimatedMaxPrice, 1350000)
const mgmtDoc = (await db.collection('leadManagement').doc(gApproved.estimateId).get()).data()
assert.equal(mgmtDoc.isArchived, true, 'Active CRM opportunity archived instead of hard-deleted')
assert.ok((await db.collection('followUpTasks').doc('tsk_vg_1').get()).exists, 'Follow-up task preserved')
const activities = (await db.collection('leadActivities').where('estimateId', '==', gApproved.estimateId).get()).docs
assert.ok(activities.length >= 2, 'CRM activities preserved + deletion sync logged')
const syncEvents = (await db.collection('normalAdminSyncEvents').get()).docs.map((d) => d.data())
assert.ok(
  syncEvents.some((e) => e.eventType === 'enquiry.deleted'),
  'Outbox queued enquiry.deleted sync event to standalone Super Admin'
)
console.log('PASS 3: Approved group deletion protects Super Admin CRM history & queues outbox sync')

// 4. Bulk Delete Multiple Groups + Idempotency + Missing ID + Cross-page Filtering Safeguard
const gBulk1 = await seedGroup({
  estimateId: 'est_vg_bulk_1',
  fullName: 'Bulk One',
  mobile: '9876543211',
  e164: '+919876543211',
  createdAt: '2026-12-01T11:00:00.000Z',
})
const gBulk2 = await seedGroup({
  estimateId: 'est_vg_bulk_2',
  fullName: 'Bulk Two',
  mobile: '9876543212',
  e164: '+919876543212',
  createdAt: '2026-12-01T12:00:00.000Z',
})
const gBulkKeep = await seedGroup({
  estimateId: 'est_vg_bulk_keep',
  fullName: 'Page Two Unselected',
  mobile: '9876543213',
  e164: '+919876543213',
  createdAt: '2026-12-01T13:00:00.000Z',
})

const bulkDel = await deletionMod.softDeleteVerificationGroups(db, {
  customerIds: [gBulk1.customerId, gBulk2.customerId, gPending.customerId, 'missing_cust_id'],
  actorUid: 'admin_1',
  actorEmail: 'admin@sylen.studio',
  reason: 'Bulk cleanup',
})
assert.equal(bulkDel.succeededCount, 2)
assert.equal(bulkDel.skippedCount, 1)
assert.equal(bulkDel.failedCount, 1)
assert.ok(bulkDel.bulkOperationId.startsWith('vg_del_'))
assert.equal(
  (await db.collection('customers').doc(gBulkKeep.customerId).get()).data().isDeleted || false,
  false,
  'Unselected page group must NOT be deleted'
)
console.log('PASS 4 & 5: Bulk deletion idempotent & respects page selection scope')

// 6. Recently Deleted Listing & Search + Summary Accuracy
const allCusts = (await db.collection('customers').get()).docs.map((d) => d.data())
const activeList = deletionMod.filterAndSortVerificationGroups(allCusts, { view: 'active' })
const deletedList = deletionMod.filterAndSortVerificationGroups(allCusts, {
  view: 'deleted',
  search: 'Approved',
})
assert.equal(activeList.activeCount, 1)
assert.equal(activeList.deletedCount, 5)
assert.equal(deletedList.groups.length, 1)
assert.equal(deletedList.groups[0].customerId, gApproved.customerId)
const summary = gatewayMod.computeVerificationDashboardSummary(allCusts, 6)
assert.equal(summary.totalUniqueLeads, 1)
assert.equal(summary.deletedCount, 5)
console.log('PASS 6: Recently Deleted listing, search & summary counts accurate')

// 7. Duplicate Mobile-Number Submission While Group Is Deleted
const newEstOnDeleted = {
  estimateId: 'est_vg_future_while_deleted',
  fullName: 'Approved Customer Variant',
  mobileNumber: '098765 43203',
  e164PhoneNumber: '+919876543203',
  country: 'India',
  countryCode: '+91',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  estimatedMinPrice: 300000,
  estimatedMaxPrice: 500000,
  currency: 'INR',
  pricingConfigured: true,
  leadStatus: 'New',
  isDeleted: false,
  createdAt: '2026-12-01T14:00:00.000Z',
}
await db.collection('estimates').doc(newEstOnDeleted.estimateId).set(newEstOnDeleted)
// Force real Firebase bypass cleanly? Note: syncLeadOnEstimateCreated uses getAdminDb(), so invoke findOrCreateCustomerForEstimate + verify gateway checks directly:
const attachResult = await crmMod.findOrCreateCustomerForEstimate(db, newEstOnDeleted)
assert.equal(attachResult.createdNewGroup, false, 'Must NOT create duplicate customer group')
assert.equal(attachResult.customer.customerId, gApproved.customerId)
assert.equal(attachResult.customer.isDeleted, true, 'Must NOT silently restore deleted group')
assert.equal(attachResult.customer.needsDeletionReview, true, 'Deleted group flagged for admin review')
assert.equal(crmMod.isCustomerApprovedForSuperAdmin(attachResult.customer), false)
console.log('PASS 7: Duplicate mobile enquiry on deleted group attaches without duplicating or auto-restoring')

// 8. Individual Restoration & Super Admin CRM Reconciliation (without duplicating customer)
const restoreApproved = await deletionMod.restoreVerificationGroups(db, {
  customerIds: [gApproved.customerId],
  actorUid: 'admin_1',
  actorEmail: 'admin@sylen.studio',
})
assert.equal(restoreApproved.succeededCount, 1)
assert.equal(restoreApproved.approvedGroupsAffected, 1)
const restoredApprovedDoc = (await db.collection('customers').doc(gApproved.customerId).get()).data()
assert.equal(restoredApprovedDoc.isDeleted, false)
assert.equal(restoredApprovedDoc.needsDeletionReview, false)
assert.equal(restoredApprovedDoc.totalEnquiries, 2, 'Recalculated enquiries to include new submission while deleted')
assert.equal(restoredApprovedDoc.verificationStatus, 'verified')
assert.equal(restoredApprovedDoc.superAdminApprovalStatus, 'approved')
assert.equal(crmMod.isCustomerApprovedForSuperAdmin(restoredApprovedDoc), true)
assert.equal((await db.collection('leadManagement').doc(gApproved.estimateId).get()).data().isArchived, false)
assert.ok(
  (await db.collection('leadManagement').doc(newEstOnDeleted.estimateId).get()).exists,
  'Future enquiry provisioned in CRM only AFTER explicit restore of approved group'
)

// 9. Bulk Restoration of Pending & Verified Groups does NOT auto-publish them to Super Admin
const bulkRestore = await deletionMod.restoreVerificationGroups(db, {
  customerIds: [gPending.customerId, gVerified.customerId],
  actorUid: 'admin_1',
  actorEmail: 'admin@sylen.studio',
})
assert.equal(bulkRestore.succeededCount, 2)
assert.equal(bulkRestore.approvedGroupsAffected, 0)
assert.equal((await db.collection('leadManagement').doc(gPending.estimateId).get()).exists, false)
assert.equal((await db.collection('leadManagement').doc(gVerified.estimateId).get()).exists, false)
console.log('PASS 8 & 9: Individual & bulk restore recalculate counts and respect approval gateway')

// 10. Audit Logs Verification
const audits = (await db.collection('auditLogs').get()).docs.map((d) => d.data())
const delAudits = audits.filter((a) => a.action === 'VERIFICATION_GROUP_SOFT_DELETED')
const resAudits = audits.filter((a) => a.action === 'VERIFICATION_GROUP_RESTORED')
assert.ok(delAudits.length >= 4)
assert.ok(resAudits.length >= 3)
assert.ok(delAudits[0].updatedData.operationType === 'soft_delete')
assert.ok(delAudits[0].updatedData.bulkOperationId)
assert.ok(Array.isArray(delAudits[0].updatedData.estimateIds))
assert.ok(delAudits[0].previousData && delAudits[0].updatedData)
console.log('PASS 10: Comprehensive audit logs recorded for delete and restore operations')

// 11. HTTP Route Auth & Security Separation Verification
const unauthBulk = await bulkRouteMod.POST(
  new Request('http://localhost/api/admin/lead-verification/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'soft_delete', customerIds: [gPending.customerId] }),
  })
)
assert.equal(unauthBulk.status, 401, 'Unauthenticated bulk delete must be rejected')

const unauthDeletedView = await listRouteMod.GET(
  new Request('http://localhost/api/admin/lead-verification?view=deleted')
)
assert.equal(unauthDeletedView.status, 401)

const unauthSingle = await detailRouteMod.POST(
  new Request(`http://localhost/api/admin/lead-verification/${gPending.customerId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'soft_delete' }),
  }),
  { params: Promise.resolve({ customerId: gPending.customerId }) }
)
assert.equal(unauthSingle.status, 401)
console.log('PASS 11: Unauthorized requests rejected across individual, bulk, and Recently Deleted endpoints')

console.log('\nALL LEAD VERIFICATION DELETE, BULK DELETE & RESTORE TESTS PASSED!')
