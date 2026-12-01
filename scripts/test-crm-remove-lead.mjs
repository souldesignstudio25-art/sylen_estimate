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

const crmMod = await import('../lib/super-admin/crm-server.ts')
const gatewayMod = await import('../lib/crm/verification-gateway.ts')
const removalMod = await import('../lib/super-admin/crm-removal.ts')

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
console.log('SYLEN SUPER ADMIN - Remove Lead, Bulk Remove & Restore Test Suite')
console.log('========================================================================\n')

const db = createMockDb()

const ownerUser = {
  uid: 'owner_1',
  email: 'owner@sdesign.co.in',
  fullName: 'Founder Owner',
  role: 'Super Admin',
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}
const analystUser = { ...ownerUser, uid: 'analyst_1', email: 'analyst@sdesign.co.in', role: 'Read-only Analyst' }
const execUser = { ...ownerUser, uid: 'exec_1', email: 'exec@sdesign.co.in', role: 'Sales Executive' }

const estBase = {
  fullName: 'Arjun Nair',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '9876501234',
  e164PhoneNumber: '+919876501234',
  email: 'arjun@example.com',
  projectCategory: 'interior',
  finishLevel: 'luxury',
  estimatedMinPrice: 1400000,
  estimatedMaxPrice: 1850000,
  currency: 'INR',
  pricingConfigured: true,
  leadStatus: 'New',
  contactStatus: 'Pending',
  source: 'Web',
  isDeleted: false,
}

const estA = { ...estBase, estimateId: 'est_rm_a', createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z' }
const estB = { ...estBase, estimateId: 'est_rm_b', projectCategory: 'exterior', exteriorService: 'construction-cost', estimatedMinPrice: 3200000, estimatedMaxPrice: 4100000, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' }
const estFuture = { ...estBase, estimateId: 'est_rm_future', projectCategory: 'exterior', exteriorService: 'design-cost', estimatedMinPrice: 90000, estimatedMaxPrice: 135000, createdAt: '2026-12-01T14:00:00.000Z', updatedAt: '2026-12-01T14:00:00.000Z' }

await db.collection('estimates').doc(estA.estimateId).set(estA)
await db.collection('estimates').doc(estB.estimateId).set(estB)

const { customer } = await crmMod.findOrCreateCustomerForEstimate(db, estA)
await crmMod.findOrCreateCustomerForEstimate(db, estB)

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

// Move estA to proposal-sent & create pending + completed follow-ups
await db.collection('leadManagement').doc('est_rm_a').update({
  pipelineStageId: 'proposal-sent',
  pipelineStageName: 'Proposal Sent',
  assignedToUid: 'exec_1',
})
await db.collection('followUpTasks').doc('tsk_pending_a').set({
  taskId: 'tsk_pending_a',
  estimateId: 'est_rm_a',
  customerId: customer.customerId,
  title: 'Follow up on proposal',
  status: 'Pending',
  dueAt: '2026-12-10T10:00:00.000Z',
})
await db.collection('followUpTasks').doc('tsk_completed_a').set({
  taskId: 'tsk_completed_a',
  estimateId: 'est_rm_a',
  customerId: customer.customerId,
  title: 'Initial discovery call',
  status: 'Completed',
  dueAt: '2026-12-01T10:00:00.000Z',
})

console.log('1. RBAC Permissions on Remove & Restore')
const analystAttempt = await removalMod.removeLeadsFromCrm(db, {
  estimateIds: ['est_rm_a'],
  actor: analystUser,
  reason: 'Should fail',
})
check(analystAttempt.failedCount === 1 && analystAttempt.succeededCount === 0, 'Read-only Analyst blocked from removing leads')

const execBulkAttempt = await removalMod.removeLeadsFromCrm(db, {
  estimateIds: ['est_rm_a', 'est_rm_b'],
  actor: execUser,
})
check(execBulkAttempt.failedCount === 2 && execBulkAttempt.succeededCount === 0, 'Sales Executive blocked from bulk removal')

const execUnassignedAttempt = await removalMod.removeLeadsFromCrm(db, {
  estimateIds: ['est_rm_b'],
  actor: execUser,
})
check(execUnassignedAttempt.failedCount === 1 && execUnassignedAttempt.succeededCount === 0, 'Sales Executive blocked from removing unassigned lead')

console.log('\n2. Individual Soft Removal Preserves Enquiries, Normal Admin Verification & History')
const remOne = await removalMod.removeLeadsFromCrm(db, {
  estimateIds: ['est_rm_a'],
  actor: ownerUser,
  reason: 'Client postponed interiors till next year',
})
check(remOne.succeededCount === 1 && remOne.failedCount === 0, 'Owner removed est_rm_a successfully')

const estARaw = (await db.collection('estimates').doc('est_rm_a').get()).data()
const custAfterOne = (await db.collection('customers').doc(customer.customerId).get()).data()
const mgmtAAfter = (await db.collection('leadManagement').doc('est_rm_a').get()).data()
const pendingTaskAfter = (await db.collection('followUpTasks').doc('tsk_pending_a').get()).data()
const completedTaskAfter = (await db.collection('followUpTasks').doc('tsk_completed_a').get()).data()

check(
  estARaw && estARaw.isDeleted === false && estARaw.leadStatus === 'New' && estARaw.estimatedMaxPrice === 1850000,
  'Original estimate record, status, and quotation prices remain 100% untouched'
)
check(
  custAfterOne.verificationStatus === 'verified' &&
    custAfterOne.superAdminApprovalStatus === 'approved' &&
    custAfterOne.crmStatus !== 'removed',
  'Normal Admin verificationStatus & approval remain unchanged and customer remains active for sibling est_rm_b'
)
check(
  mgmtAAfter.crmStatus === 'removed' &&
    mgmtAAfter.previousStageIdBeforeRemoval === 'proposal-sent' &&
    mgmtAAfter.removalReason === 'Client postponed interiors till next year',
  'leadManagement records crmStatus=removed, previousStage, and removal reason'
)
check(
  pendingTaskAfter.suppressedByCrmRemoval === true && completedTaskAfter.status === 'Completed' && !completedTaskAfter.suppressedByCrmRemoval,
  'Pending follow-up suppressed from active queues while completed follow-up is preserved'
)

const activeList1 = await crmMod.loadEnrichedLeads(db, { crmStatus: 'active' })
const removedList1 = await crmMod.loadEnrichedLeads(db, { crmStatus: 'removed' })
check(
  activeList1.leads.length === 1 &&
    activeList1.leads[0].estimateId === 'est_rm_b' &&
    removedList1.leads.length === 1 &&
    removedList1.leads[0].estimateId === 'est_rm_a',
  'Active CRM list excludes est_rm_a while Removed Leads list displays est_rm_a'
)

console.log('\n3. Bulk Removal & Future Repeat Enquiry From Removed Customer')
const bulkRem = await removalMod.removeLeadsFromCrm(db, {
  estimateIds: ['est_rm_a', 'est_rm_b'],
  actor: ownerUser,
  reason: 'Bulk archive cycle',
})
check(
  bulkRem.succeededCount === 1 && bulkRem.skippedCount === 1 && bulkRem.bulkOperationId.startsWith('crm_rem_'),
  'Bulk removal removes remaining est_rm_b and idempotently skips already-removed est_rm_a'
)

const custAfterAllRemoved = (await db.collection('customers').doc(customer.customerId).get()).data()
check(
  custAfterAllRemoved.crmStatus === 'removed' &&
    custAfterAllRemoved.verificationStatus === 'verified' &&
    custAfterAllRemoved.superAdminApprovalStatus === 'approved',
  'Customer crmStatus transitions to removed without touching Normal Admin verified/approved statuses'
)

// Future enquiry arrives for removed CRM customer
await db.collection('estimates').doc(estFuture.estimateId).set(estFuture)
const futMatch = await crmMod.findOrCreateCustomerForEstimate(db, estFuture)
const futCrm = await crmMod.provisionCrmForApprovedEstimate(db, estFuture, futMatch.customer, 'system')
const activeAfterFuture = await crmMod.loadEnrichedLeads(db, { crmStatus: 'active' })
check(
  futMatch.customer.customerId === customer.customerId &&
    futCrm.crmStatus === 'removed' &&
    activeAfterFuture.leads.length === 0,
  'Future enquiry from removed CRM customer attaches to same group and is held out of active CRM'
)

console.log('\n4. Restore Guards (Revoked Approval Block vs Valid Restore)')
await db.collection('customers').doc(customer.customerId).update({ verificationStatus: 'rejected', superAdminApprovalStatus: 'not_approved' })
const blockedRestore = await removalMod.restoreLeadsToCrm(db, {
  estimateIds: ['est_rm_a'],
  actor: ownerUser,
})
check(
  blockedRestore.failedCount === 1 && blockedRestore.succeededCount === 0,
  'Restore blocked when Normal Admin verification/approval was revoked'
)

// Restore Normal Admin verified + approved state, then restore CRM leads
await db.collection('customers').doc(customer.customerId).update({ verificationStatus: 'verified', superAdminApprovalStatus: 'approved' })
const restoreOk = await removalMod.restoreLeadsToCrm(db, {
  estimateIds: ['est_rm_a', 'est_rm_future'],
  actor: ownerUser,
})
const mgmtARestored = (await db.collection('leadManagement').doc('est_rm_a').get()).data()
const pendingTaskRestored = (await db.collection('followUpTasks').doc('tsk_pending_a').get()).data()
const activeRestored = await crmMod.loadEnrichedLeads(db, { crmStatus: 'active' })
check(
  restoreOk.succeededCount === 2 &&
    mgmtARestored.crmStatus === 'active' &&
    mgmtARestored.pipelineStageId === 'proposal-sent' &&
    pendingTaskRestored.suppressedByCrmRemoval === false &&
    activeRestored.leads.length === 2,
  'Explicit restore reactivates CRM leads into previous stage, unsuppresses tasks, and restores active CRM visibility'
)

console.log('\n5. Audit Logs & n8n Outbox Events Check')
const audits = (await db.collection('auditLogs').get()).docs.map((d) => d.data())
const outboxEvents = (await db.collection('automationEvents').get()).docs.map((d) => d.data())
check(
  audits.some((a) => a.action === 'CRM_REMOVE_LEAD') &&
    audits.some((a) => a.action === 'CRM_BULK_REMOVE_LEADS') &&
    audits.some((a) => a.action === 'CRM_BULK_RESTORE_LEADS') &&
    outboxEvents.some((e) => e.eventType === 'crm.lead_removed') &&
    outboxEvents.some((e) => e.eventType === 'crm.lead_restored'),
  'Audit logs & n8n outbox record individual remove, bulk remove, and restore events'
)

console.log('\n========================================================================')
console.log(`SUMMARY: ${passed} passed, ${failed} failed`)
console.log('========================================================================')
process.exit(failed > 0 ? 1 : 0)
