import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
dotenv.config({ path: '.env' })

import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const base64Key = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
let creds = null
if (base64Key) {
  const decoded = Buffer.from(base64Key, 'base64').toString('utf8')
  const parsed = JSON.parse(decoded)
  creds = {
    projectId: parsed.project_id || parsed.projectId,
    clientEmail: parsed.client_email || parsed.clientEmail,
    privateKey: (parsed.private_key || parsed.privateKey).replace(/\\n/g, '\n'),
  }
}

const app = getApps().length === 0
  ? initializeApp({ credential: cert(creds) })
  : getApps()[0]

const db = getFirestore(app)
db.settings({ ignoreUndefinedProperties: true })

let passed = 0
let failed = 0

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`)
    passed++
  } else {
    console.error(`  ✗ FAIL: ${message}`)
    failed++
  }
}

const DEFAULT_EXTERIOR_SERVICES = [
  {
    id: 'customization-rooms',
    name: 'Customization Cost',
    subtitle: 'To find sq.ft',
    description: 'Configure residential spaces, room quantities, dimensions and area calculations.',
    badge: 'Space Planning',
    displayOrder: 1,
    isActive: true,
  },
  {
    id: 'construction-cost',
    name: 'Construction Cost',
    subtitle: 'With full design',
    description: 'Estimate residential construction costs based on total square footage and selected package.',
    badge: 'Turnkey Execution',
    displayOrder: 2,
    isActive: true,
  },
  {
    id: 'design-cost',
    name: 'Design Cost',
    subtitle: 'Design services only',
    description: 'Estimate architectural design fees using administrator-assigned package areas and design rates.',
    badge: 'Pure Consultancy',
    displayOrder: 3,
    isActive: true,
  },
]

async function getExteriorServicesServer() {
  const snap = await db.collection('exteriorServices').get()
  const dbItemsMap = new Map()
  snap.forEach((doc) => {
    dbItemsMap.set(doc.id, { id: doc.id, ...doc.data() })
  })

  const merged = DEFAULT_EXTERIOR_SERVICES.map((def) => {
    return dbItemsMap.get(def.id) || def
  })

  return merged.sort((a, b) => a.displayOrder - b.displayOrder)
}

async function saveExteriorServiceServer(service, adminEmail) {
  const now = new Date().toISOString()
  const docId = service.id
  await db
    .collection('exteriorServices')
    .doc(docId)
    .set(
      {
        ...service,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}

async function runServicesRegression() {
  console.log('=== TEST SUITE: EXTERIOR THREE-SERVICES ADMIN CONFIG & PERSISTENCE ===\n')

  // 1. Initial Load: Verify exactly 3 services are returned with proper identifiers
  const initialServices = await getExteriorServicesServer()
  assert(initialServices.length === 3, `Exactly 3 services returned (got ${initialServices.length})`)

  const custService = initialServices.find(s => s.id === 'customization-rooms')
  const constrService = initialServices.find(s => s.id === 'construction-cost')
  const designService = initialServices.find(s => s.id === 'design-cost')

  assert(Boolean(custService), 'Service 1: customization-rooms is present')
  assert(custService?.name === 'Customization Cost', `Customization Cost display name is "${custService?.name}"`)
  assert(Boolean(constrService), 'Service 2: construction-cost is present')
  assert(constrService?.name === 'Construction Cost', `Construction Cost display name is "${constrService?.name}"`)
  assert(Boolean(designService), 'Service 3: design-cost is present')
  assert(designService?.name === 'Design Cost', `Design Cost display name is "${designService?.name}"`)

  // 2. Test Editing Service 1 (name/description change)
  const updatedCust = {
    ...custService,
    description: 'Configure residential rooms, custom dimensions and floor areas.',
    updatedAt: new Date().toISOString(),
  }
  await saveExteriorServiceServer(updatedCust, 'admin@sdesign.co.in')

  const afterEdit = await getExteriorServicesServer()
  const custAfterEdit = afterEdit.find(s => s.id === 'customization-rooms')
  assert(custAfterEdit?.description === 'Configure residential rooms, custom dimensions and floor areas.', 'Customization Cost description updated')
  assert(afterEdit.find(s => s.id === 'construction-cost')?.name === 'Construction Cost', 'Construction Cost remains untouched')
  assert(afterEdit.find(s => s.id === 'design-cost')?.name === 'Design Cost', 'Design Cost remains untouched')

  // 3. Test Disabling Service 3 (Design Cost)
  const disabledDesign = {
    ...designService,
    isActive: false,
    updatedAt: new Date().toISOString(),
  }
  await saveExteriorServiceServer(disabledDesign, 'admin@sdesign.co.in')

  const afterDisable = await getExteriorServicesServer()
  assert(afterDisable.find(s => s.id === 'design-cost')?.isActive === false, 'Design Cost successfully marked inactive')
  assert(afterDisable.find(s => s.id === 'customization-rooms')?.isActive === true, 'Customization Cost remains active')
  assert(afterDisable.find(s => s.id === 'construction-cost')?.isActive === true, 'Construction Cost remains active')

  // 4. Test Re-enabling Service 3
  const reenabledDesign = {
    ...disabledDesign,
    isActive: true,
    updatedAt: new Date().toISOString(),
  }
  await saveExteriorServiceServer(reenabledDesign, 'admin@sdesign.co.in')

  const afterReenable = await getExteriorServicesServer()
  assert(afterReenable.find(s => s.id === 'design-cost')?.isActive === true, 'Design Cost successfully re-enabled')

  // 5. Restore original descriptions
  await saveExteriorServiceServer(custService, 'admin@sdesign.co.in')

  const finalCheck = await getExteriorServicesServer()
  assert(finalCheck.length === 3, 'All 3 services present in final check')
  assert(finalCheck.every(s => s.isActive), 'All 3 services are active')

  console.log(`\n========================================`)
  console.log(`Test Results: ${passed} passed, ${failed} failed`)
  console.log(`========================================\n`)

  if (failed > 0) process.exit(1)
  process.exit(0)
}

runServicesRegression().catch(err => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
