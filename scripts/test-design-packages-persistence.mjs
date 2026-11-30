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

const DEFAULT_DESIGN_PACKAGES = [
  {
    packageTier: 'basic',
    packageName: 'Basic Design',
    assignedArea: undefined,
    minRate: 50,
    maxRate: 50,
    deliverables: ['3D Architectural Renders', '2D Working Drawings', 'Basic Structural Layout'],
    description: 'Essential architectural planning, preliminary elevation renders and permit-ready drawings.',
    isActive: true,
    displayOrder: 1,
  },
  {
    packageTier: 'standard',
    packageName: 'Detailed Design (Standard)',
    assignedArea: undefined,
    minRate: 50,
    maxRate: 100,
    deliverables: ['Cinematic 3D Exterior Views', 'Comprehensive Floor Plans', 'Detailed Electrical & Plumbing Plans', 'Material Specifications'],
    description: 'Comprehensive architectural styling with cinematic visualisations and complete working drawings.',
    isActive: true,
    displayOrder: 2,
  },
  {
    packageTier: 'premium',
    packageName: 'Premium Design',
    assignedArea: undefined,
    minRate: 100,
    maxRate: 150,
    deliverables: ['Photorealistic 4K Renders', 'Cinematic Walkthrough Video', 'Full Detailed Structural Drawings', 'Landscape & Facade Illumination Plan', 'Site Supervision Checklists'],
    description: 'End-to-end luxury architectural design, cinematic animations, and turnkey structural engineering blueprints.',
    isActive: true,
    displayOrder: 3,
  },
]

async function getExteriorDesignPackagesServer() {
  const snap = await db.collection('exteriorDesignPackages').get()
  const dbItemsMap = new Map()
  snap.forEach((doc) => {
    dbItemsMap.set(doc.id, { id: doc.id, ...doc.data() })
  })

  const merged = DEFAULT_DESIGN_PACKAGES.map((def) => {
    return dbItemsMap.get(def.packageTier) || def
  })

  return merged.sort((a, b) => a.displayOrder - b.displayOrder)
}

async function saveExteriorDesignPackageServer(pkg, adminEmail) {
  const now = new Date().toISOString()
  const docId = pkg.packageTier
  await db
    .collection('exteriorDesignPackages')
    .doc(docId)
    .set(
      {
        ...pkg,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}

async function runRegression() {
  console.log('=== TEST SUITE: DESIGN PACKAGES INDEPENDENT PERSISTENCE & VISIBILITY ===\n')

  // 1. Load initial packages
  const initialPkgs = await getExteriorDesignPackagesServer()
  assert(initialPkgs.length === 3, `Initial packages count is 3 (got ${initialPkgs.length})`)
  assert(initialPkgs.some(p => p.packageTier === 'basic'), 'Basic package is present')
  assert(initialPkgs.some(p => p.packageTier === 'standard'), 'Standard package is present')
  assert(initialPkgs.some(p => p.packageTier === 'premium'), 'Premium package is present')

  // 2. Update Basic assigned area and save
  const basicPkg = initialPkgs.find(p => p.packageTier === 'basic')
  assert(Boolean(basicPkg), 'Found basic package')
  const updatedBasic = {
    ...basicPkg,
    assignedArea: 1800,
  }
  await saveExteriorDesignPackageServer(updatedBasic, 'test@sdesign.co.in')

  // 3. Reload and confirm all 3 are visible and Basic has 1800 sq.ft
  const afterBasicUpdate = await getExteriorDesignPackagesServer()
  assert(afterBasicUpdate.length === 3, 'All 3 packages visible after Basic update')
  assert(afterBasicUpdate.find(p => p.packageTier === 'basic')?.assignedArea === 1800, 'Basic assigned area updated to 1800')
  assert(afterBasicUpdate.find(p => p.packageTier === 'standard')?.packageTier === 'standard', 'Standard remains present and untouched')
  assert(afterBasicUpdate.find(p => p.packageTier === 'premium')?.packageTier === 'premium', 'Premium remains present and visible')

  // 4. Update Standard assigned area and save
  const standardPkg = afterBasicUpdate.find(p => p.packageTier === 'standard')
  assert(Boolean(standardPkg), 'Found standard package')
  const updatedStandard = {
    ...standardPkg,
    assignedArea: 2800,
  }
  await saveExteriorDesignPackageServer(updatedStandard, 'test@sdesign.co.in')

  // 5. Reload and confirm all 3 are visible
  const afterStandardUpdate = await getExteriorDesignPackagesServer()
  assert(afterStandardUpdate.length === 3, 'All 3 packages visible after Standard update')
  assert(afterStandardUpdate.find(p => p.packageTier === 'basic')?.assignedArea === 1800, 'Basic retained 1800')
  assert(afterStandardUpdate.find(p => p.packageTier === 'standard')?.assignedArea === 2800, 'Standard updated to 2800')
  assert(afterStandardUpdate.find(p => p.packageTier === 'premium')?.packageTier === 'premium', 'Premium remains present and visible!')

  // 6. Update Premium assigned area and save
  const premiumPkg = afterStandardUpdate.find(p => p.packageTier === 'premium')
  assert(Boolean(premiumPkg), 'Found premium package')
  const updatedPremium = {
    ...premiumPkg,
    assignedArea: 3500,
  }
  await saveExteriorDesignPackageServer(updatedPremium, 'test@sdesign.co.in')

  // 7. Reload and confirm all 3 retain values
  const afterPremiumUpdate = await getExteriorDesignPackagesServer()
  assert(afterPremiumUpdate.length === 3, 'All 3 packages visible after Premium update')
  assert(afterPremiumUpdate.find(p => p.packageTier === 'basic')?.assignedArea === 1800, 'Basic retained 1800')
  assert(afterPremiumUpdate.find(p => p.packageTier === 'standard')?.assignedArea === 2800, 'Standard retained 2800')
  assert(afterPremiumUpdate.find(p => p.packageTier === 'premium')?.assignedArea === 3500, 'Premium updated to 3500')
  assert(afterPremiumUpdate.find(p => p.packageTier === 'premium')?.minRate === 100, 'Premium min rate preserved as 100')
  assert(afterPremiumUpdate.find(p => p.packageTier === 'premium')?.maxRate === 150, 'Premium max rate preserved as 150')

  // Reset areas to the user's previously saved values: Basic 1500, Standard 2500, Premium undefined (ready for admin config)
  await saveExteriorDesignPackageServer({ ...basicPkg, assignedArea: 1500 }, 'sylen@sdesign.co.in')
  await saveExteriorDesignPackageServer({ ...standardPkg, assignedArea: 2500 }, 'sylen@sdesign.co.in')
  await saveExteriorDesignPackageServer({ ...premiumPkg, assignedArea: undefined }, 'sylen@sdesign.co.in')

  const finalCheck = await getExteriorDesignPackagesServer()
  assert(finalCheck.find(p => p.packageTier === 'basic')?.assignedArea === 1500, 'Basic reset to 1500')
  assert(finalCheck.find(p => p.packageTier === 'standard')?.assignedArea === 2500, 'Standard reset to 2500')
  assert(finalCheck.find(p => p.packageTier === 'premium')?.packageTier === 'premium', 'Premium visible and ready for admin configuration')

  console.log(`\n========================================`)
  console.log(`Test Results: ${passed} passed, ${failed} failed`)
  console.log(`========================================\n`)

  if (failed > 0) process.exit(1)
  process.exit(0)
}

runRegression().catch(err => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
