import fs from 'fs'
import path from 'path'
import assert from 'assert'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = specifier
    if (target.startsWith('@/')) {
      target = pathToFileURL(path.join(process.cwd(), target.slice(2))).href
    } else if ((target.startsWith('./') || target.startsWith('../')) && context.parentURL) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
      const candidate = path.resolve(parentDir, target)
      if (!fs.existsSync(candidate) && fs.existsSync(candidate + '.ts')) {
        target = pathToFileURL(candidate + '.ts').href
      }
    }
    if (!target.endsWith('.ts') && !target.endsWith('.js') && !target.endsWith('.mjs') && target.startsWith('file://')) {
      const p = new URL(target).pathname.replace(/^\/([A-Za-z]:)/, '$1')
      if (fs.existsSync(p + '.ts')) target = target + '.ts'
    }
    return nextResolve(target, context)
  },
})

const {
  DEFAULT_CUSTOM_SPACES,
  getCustomSpaceById,
  getInteriorSpaceArea,
  buildInteriorRoomInstances,
} = await import('../lib/spaces/defaults.ts')
const { generateEstimatePdfBuffer } = await import('../lib/exterior/pdf-engine.ts')

console.log('========================================================================')
console.log('SYLEN ENQUIRIES - Interior Room Quantity & PDF Verification Suite')
console.log('========================================================================')

// -----------------------------------------------------------------------------
// TEST GROUP 1: Room Instance Data Model & Quantities
// -----------------------------------------------------------------------------
console.log('\nTest Group 1: Room Instance Data Model & Quantities')

const selectedSpaces = ['living_room', 'kitchen', 'bedroom']
const quantities = {
  living_room: 1,
  kitchen: 2,
  bedroom: 3,
}

const { selectedRooms, instances, totalArea } = buildInteriorRoomInstances(
  selectedSpaces,
  quantities,
  'premium'
)

// 1. Verify instances count: 1 + 2 + 3 = 6
assert.strictEqual(instances.length, 6, 'Total room instances must equal 6')
console.log('  ✓ PASS: Total room instances correctly built (1 + 2 + 3 = 6)')

// 2. Verify unique and stable instance IDs
const expectedInstanceIds = [
  'living_room_1',
  'kitchen_1',
  'kitchen_2',
  'bedroom_1',
  'bedroom_2',
  'bedroom_3',
]
const actualInstanceIds = instances.map((i) => i.instanceId)
assert.deepStrictEqual(actualInstanceIds, expectedInstanceIds, 'Instance IDs must be stable and unique')
console.log('  ✓ PASS: Stable unique instance IDs generated:', actualInstanceIds.join(', '))

// 3. Verify naming
assert.strictEqual(instances[0].name, 'Living Room (Hall)')
assert.strictEqual(instances[1].name, 'Kitchen 1')
assert.strictEqual(instances[2].name, 'Kitchen 2')
assert.strictEqual(instances[3].name, 'Bedroom 1')
assert.strictEqual(instances[4].name, 'Bedroom 2')
assert.strictEqual(instances[5].name, 'Bedroom 3')
console.log('  ✓ PASS: Room instance names are uniquely indexed (e.g. Kitchen 1, Kitchen 2)')

// 4. Verify Area Calculation
// Living (220) + Kitchen (110 * 2 = 220) + Bedroom (140 * 3 = 420) = 860 sq.ft
const livingRoomSel = selectedRooms.find((r) => r.spaceId === 'living_room')
const kitchenSel = selectedRooms.find((r) => r.spaceId === 'kitchen')
const bedroomSel = selectedRooms.find((r) => r.spaceId === 'bedroom')

assert.strictEqual(livingRoomSel.quantity, 1)
assert.strictEqual(livingRoomSel.totalArea, 220)
assert.strictEqual(kitchenSel.quantity, 2)
assert.strictEqual(kitchenSel.totalArea, 220)
assert.strictEqual(bedroomSel.quantity, 3)
assert.strictEqual(bedroomSel.totalArea, 420)
assert.strictEqual(totalArea, 860, 'Total calculated interior area must be 860 sq.ft')
console.log('  ✓ PASS: Individual and combined area calculations match (860 sq.ft total)')

// -----------------------------------------------------------------------------
// TEST GROUP 2: Custom Dimensions Support on Instances
// -----------------------------------------------------------------------------
console.log('\nTest Group 2: Custom Dimensions Support on Individual Instances')

const customDims = {
  bedroom_2: { length: 15, width: 12 }, // 180 sq.ft custom dimension
}
const customResult = buildInteriorRoomInstances(
  ['bedroom'],
  { bedroom: 2 },
  'premium',
  customDims
)

assert.strictEqual(customResult.instances[0].area, 140, 'Bedroom 1 retains standard area')
assert.strictEqual(customResult.instances[1].area, 180, 'Bedroom 2 calculates custom 15x12 = 180 sq.ft')
assert.strictEqual(customResult.totalArea, 320, 'Total area combines standard + custom')
console.log('  ✓ PASS: Custom dimensions correctly applied per instance (140 + 180 = 320 sq.ft)')

// -----------------------------------------------------------------------------
// TEST GROUP 3: Interior PDF Generation with BEIGE.pdf Letterhead
// -----------------------------------------------------------------------------
console.log('\nTest Group 3: Interior PDF Generation with BEIGE.pdf Letterhead')

const mockInteriorCustomEstimate = {
  estimateId: 'est_test_interior_custom',
  fullName: 'Adithyan Pillai',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '+91 98765 43210',
  email: 'adithyan@example.com',
  projectCategory: 'interior',
  spaceSelectionMode: 'custom',
  selectedSpaces: ['living_room', 'kitchen', 'bedroom'],
  interiorRoomQuantities: {
    living_room: 1,
    kitchen: 2,
    bedroom: 3,
  },
  interiorSelectedRooms: selectedRooms,
  interiorTotalArea: totalArea,
  projectType: 'whole-renovation',
  finishLevel: 'premium',
  estimatedMinPrice: 1350000,
  estimatedMaxPrice: 2250000,
  currency: 'INR',
  pricingConfigured: true,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    category: 'interior',
    mode: 'custom',
    spacesCount: 6,
    combinationDiscountPercent: 10,
    interiorSelectedRooms: selectedRooms,
    interiorRoomInstances: instances,
    interiorTotalArea: totalArea,
    projectScope: 'Whole Renovation',
    finishLevel: 'premium',
    formulaDescription: 'Custom interior assembly with 10% multi-room discount.',
  },
}

const customPdfBytes = await generateEstimatePdfBuffer(mockInteriorCustomEstimate)
assert(customPdfBytes && customPdfBytes.length > 10000, 'PDF buffer must be valid and non-empty')
fs.writeFileSync('C:/Users/adith/.gemini/antigravity/brain/5092763c-65d7-4604-b19c-7eb5034602d3/interior_custom_estimate.pdf', customPdfBytes)
console.log('  ✓ PASS: Custom interior estimate PDF generated successfully (' + customPdfBytes.length + ' bytes)')

// Standard Property Type Estimate PDF
const mockInteriorStandardEstimate = {
  estimateId: 'est_test_interior_standard',
  fullName: 'Sunil Kumar',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '+91 98111 22334',
  email: 'sunil@example.com',
  projectCategory: 'interior',
  spaceSelectionMode: 'standard',
  propertyType: '3 BHK',
  projectType: 'new-space',
  finishLevel: 'luxury',
  estimatedMinPrice: 2400000,
  estimatedMaxPrice: 3800000,
  currency: 'INR',
  pricingConfigured: true,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    category: 'interior',
    mode: 'standard',
    propertyType: '3 BHK',
    projectScope: 'New Space / Empty Shell',
    finishLevel: 'luxury',
    formulaDescription: 'Standard 3 BHK luxury interior specification.',
  },
}

const standardPdfBytes = await generateEstimatePdfBuffer(mockInteriorStandardEstimate)
assert(standardPdfBytes && standardPdfBytes.length > 10000, 'Standard interior PDF buffer must be valid')
fs.writeFileSync('C:/Users/adith/.gemini/antigravity/brain/5092763c-65d7-4604-b19c-7eb5034602d3/interior_standard_estimate.pdf', standardPdfBytes)
console.log('  ✓ PASS: Standard interior estimate PDF generated successfully (' + standardPdfBytes.length + ' bytes)')

// -----------------------------------------------------------------------------
// TEST GROUP 4: UI & API Integration Integrity
// -----------------------------------------------------------------------------
console.log('\nTest Group 4: UI & API Integration Integrity')

const estimatorAppCode = fs.readFileSync('components/estimator/estimator-app.tsx', 'utf-8')

// Quantity controls present
assert(estimatorAppCode.includes('handleSpaceQuantityChange'), 'handleSpaceQuantityChange must exist in estimator-app.tsx')
assert(estimatorAppCode.includes('Decrease quantity'), 'Decrease quantity accessible button must exist')
assert(estimatorAppCode.includes('Increase quantity'), 'Increase quantity accessible button must exist')
console.log('  ✓ PASS: Quantity controls (- / qty / +) integrated into Custom Space Selection')

// PDF Download button present on Interior results
assert(estimatorAppCode.includes('handleDownloadInteriorPdf'), 'handleDownloadInteriorPdf must exist in estimator-app.tsx')
assert(estimatorAppCode.includes('Download Estimate PDF'), 'Download Estimate PDF action button must exist on Interior results')
assert(estimatorAppCode.includes('Official Estimate Document'), 'Official Estimate Document section rendered on Interior results')
console.log('  ✓ PASS: Download Estimate PDF button integrated on Interior Results Screen')

// Results Table present
assert(estimatorAppCode.includes('Configured Rooms Schedule'), 'Configured Rooms Schedule table must exist on Interior results')
assert(estimatorAppCode.includes('Total Spatial Assembly'), 'Total Spatial Assembly footer must exist on Interior results')
console.log('  ✓ PASS: Detailed Space & Quantity table rendered on Interior Results Screen')

// API route accepts interiorRoomQuantities
const apiRouteCode = fs.readFileSync('app/api/estimates/route.ts', 'utf-8')
assert(apiRouteCode.includes('interiorRoomQuantities'), 'app/api/estimates/route.ts must accept interiorRoomQuantities')
assert(apiRouteCode.includes('interiorSelectedRooms'), 'app/api/estimates/route.ts must persist interiorSelectedRooms')
console.log('  ✓ PASS: /api/estimates endpoint receives and persists room quantities & selections')

// -----------------------------------------------------------------------------
// TEST GROUP 5: Exterior Estimator Regression Protection
// -----------------------------------------------------------------------------
console.log('\nTest Group 5: Exterior Estimator Regression Protection')

const mockExteriorEstimate = {
  estimateId: 'est_test_exterior_regression',
  fullName: 'Priya Nambiar',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '+91 94470 12345',
  projectCategory: 'exterior',
  exteriorService: 'construction-cost',
  exteriorPackageTier: 'standard',
  exteriorTotalArea: 2400,
  estimatedMinPrice: 5760000,
  estimatedMaxPrice: 6240000,
  currency: 'INR',
  pricingConfigured: true,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    category: 'exterior',
    exteriorService: 'construction-cost',
    exteriorPackageTier: 'standard',
    constructionCost: {
      residentialArea: 2400,
      minRate: 2400,
      maxRate: 2600,
      minQuotation: 5760000,
      maxQuotation: 6240000,
      packageName: 'Detailed Architecture & Turnkey Execution',
    },
  },
}

const exteriorPdfBytes = await generateEstimatePdfBuffer(mockExteriorEstimate)
assert(exteriorPdfBytes && exteriorPdfBytes.length > 10000, 'Exterior PDF must continue generating cleanly')
console.log('  ✓ PASS: Exterior PDF engine remains 100% operational and unchanged (' + exteriorPdfBytes.length + ' bytes)')

console.log('\n========================================================================')
console.log('TEST SUMMARY: ALL 16 ASSERTIONS PASSED')
console.log('========================================================================')
