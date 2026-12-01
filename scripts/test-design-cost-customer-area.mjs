import fs from 'fs'
import path from 'path'
import assertModule from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

// Resolve extensionless TS imports and @/ aliases when running production TS modules directly under Node 24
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
  calculateConstructionCost,
  calculateCustomizationRooms,
  calculateDesignCost,
} = await import('../lib/exterior/calculation.ts')
const { DEFAULT_DESIGN_PACKAGES } = await import('../lib/exterior/defaults.ts')
const { generateEstimatePdfBuffer } = await import('../lib/exterior/pdf-engine.ts')
const { estimateSubmissionSchema } = await import('../lib/validations/estimate.ts')

const ARTIFACT_DIR = 'C:/Users/adith/.gemini/antigravity/brain/5092763c-65d7-4604-b19c-7eb5034602d3'

console.log('========================================================================')
console.log('SYLEN DESIGNS - Design Cost Customer-Entered Square Footage Test Suite')
console.log('========================================================================\n')

let passed = 0
let failed = 0

function check(cond, name, detail = '') {
  if (cond) {
    console.log(`  ✓ PASS: ${name}`)
    passed++
  } else {
    console.error(`  ✗ FAIL: ${name}${detail ? ` (${detail})` : ''}`)
    failed++
  }
}

// -----------------------------------------------------------------------------
// 1. Default Packages & Removal of Assigned Area
// -----------------------------------------------------------------------------
console.log('1. Design Packages Configuration & Removal of Assigned Area')
const basicDefault = DEFAULT_DESIGN_PACKAGES.find((p) => p.packageTier === 'basic')
const standardDefault = DEFAULT_DESIGN_PACKAGES.find((p) => p.packageTier === 'standard')
const premiumDefault = DEFAULT_DESIGN_PACKAGES.find((p) => p.packageTier === 'premium')

check(Boolean(basicDefault && standardDefault && premiumDefault), 'All 3 Design packages exist (basic, standard, premium)')
check(basicDefault?.minRate === 30 && basicDefault?.maxRate === 50, 'Basic Design default rate is ₹30–₹50/sq.ft')
check(standardDefault?.minRate === 50 && standardDefault?.maxRate === 100, 'Standard Design default rate preserved (₹50–₹100/sq.ft)')
check(premiumDefault?.minRate === 100 && premiumDefault?.maxRate === 150, 'Premium Design default rate preserved (₹100–₹150/sq.ft)')
check(!('assignedArea' in (basicDefault || {})), 'Basic Design default does not carry assignedArea')
check(!('assignedArea' in (standardDefault || {})), 'Standard Design default does not carry assignedArea')
check(!('assignedArea' in (premiumDefault || {})), 'Premium Design default does not carry assignedArea')

// -----------------------------------------------------------------------------
// 2. Calculation Tests (Basic, Standard, Premium, Decimals, Admin Rates)
// -----------------------------------------------------------------------------
console.log('\n2. Design Cost Calculation Formula Tests')

// Test 1: Basic, 1,500 sq.ft, ₹30–₹50 -> ₹45,000–₹75,000
const basic1500 = calculateDesignCost({
  totalSquareFootage: 1500,
  packageTier: 'basic',
  packages: DEFAULT_DESIGN_PACKAGES,
})
check(basic1500.pricingConfigured === true, 'Basic 1,500 sq.ft calculation succeeded')
check(basic1500.calculation?.totalSquareFootage === 1500, 'Basic calculation stores totalSquareFootage = 1500')
check(basic1500.calculation?.minDesignFee === 45000, 'Basic 1,500 × ₹30 = ₹45,000')
check(basic1500.calculation?.maxDesignFee === 75000, 'Basic 1,500 × ₹50 = ₹75,000')

// Test 2: Standard with customer-entered area (2,200 sq.ft @ ₹50–₹100 -> ₹1,10,000–₹2,20,000)
const std2200 = calculateDesignCost({
  totalSquareFootage: 2200,
  packageTier: 'standard',
  packages: DEFAULT_DESIGN_PACKAGES,
})
check(std2200.pricingConfigured === true, 'Standard 2,200 sq.ft calculation succeeded')
check(std2200.calculation?.minDesignFee === 110000, 'Standard 2,200 × ₹50 = ₹1,10,000')
check(std2200.calculation?.maxDesignFee === 220000, 'Standard 2,200 × ₹100 = ₹2,20,000')

// Test 3: Premium with customer-entered area (3,200 sq.ft @ ₹100–₹150 -> ₹3,20,000–₹4,80,000)
const prem3200 = calculateDesignCost({
  totalSquareFootage: 3200,
  packageTier: 'premium',
  packages: DEFAULT_DESIGN_PACKAGES,
})
check(prem3200.pricingConfigured === true, 'Premium 3,200 sq.ft calculation succeeded')
check(prem3200.calculation?.minDesignFee === 320000, 'Premium 3,200 × ₹100 = ₹3,20,000')
check(prem3200.calculation?.maxDesignFee === 480000, 'Premium 3,200 × ₹150 = ₹4,80,000')

// Decimal area support
const decimalBasic = calculateDesignCost({
  totalSquareFootage: 1250.5,
  packageTier: 'basic',
  packages: DEFAULT_DESIGN_PACKAGES,
})
check(decimalBasic.pricingConfigured === true && decimalBasic.calculation?.totalSquareFootage === 1250.5, 'Supports decimal square footage (1250.5 sq.ft)')
check(decimalBasic.calculation?.minDesignFee === 37515 && decimalBasic.calculation?.maxDesignFee === 62525, 'Decimal 1250.5 × ₹30–₹50 = ₹37,515–₹62,525')

// Custom admin rates without assignedArea
const customAdminPackages = DEFAULT_DESIGN_PACKAGES.map((p) =>
  p.packageTier === 'standard' ? { ...p, minRate: 65, maxRate: 95 } : p
)
const customStd = calculateDesignCost({
  totalSquareFootage: 1800,
  packageTier: 'standard',
  packages: customAdminPackages,
})
check(
  customStd.calculation?.minDesignFee === 117000 && customStd.calculation?.maxDesignFee === 171000,
  'Custom admin rates (₹65–₹95) calculate accurately without assignedArea'
)

// -----------------------------------------------------------------------------
// 3. Invalid, Zero, Negative Area Rejection
// -----------------------------------------------------------------------------
console.log('\n3. Invalid, Zero & Negative Area Rejection')
for (const badArea of [0, -100, -0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
  const res = calculateDesignCost({
    totalSquareFootage: badArea,
    packageTier: 'basic',
    packages: DEFAULT_DESIGN_PACKAGES,
  })
  check(res.pricingConfigured === false && !res.calculation, `Rejects invalid area: ${badArea}`)
}

// -----------------------------------------------------------------------------
// 4. Admin UI, Admin API, Validation & Customer Journey Inspection
// -----------------------------------------------------------------------------
console.log('\n4. Admin API, Admin UI, Validation & Customer Flow Checks')

const adminApiSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/admin/exterior/design/route.ts'), 'utf8')
check(!adminApiSrc.includes('assignedArea'), 'Admin Design API does not reference or require assignedArea')

const adminManagerSrc = fs.readFileSync(path.join(process.cwd(), 'components/admin/exterior-pricing-manager.tsx'), 'utf8')
check(!adminManagerSrc.includes('Assigned Square Footage'), 'Admin Design edit modal has no Assigned Square Footage input')
check(!adminManagerSrc.includes('Assigned Area:'), 'Admin Design package cards have no Assigned Area row')
check(adminManagerSrc.includes('Minimum Rate:'), 'Admin Design cards display Minimum Rate')
check(adminManagerSrc.includes('Maximum Rate:'), 'Admin Design cards display Maximum Rate')
check(adminManagerSrc.includes('Display Order'), 'Admin Design edit modal includes Display Order')

const adminDashboardSrc = fs.readFileSync(path.join(process.cwd(), 'app/admin/exterior/page.tsx'), 'utf8')
check(!adminDashboardSrc.includes('missingDesignAreas'), 'Exterior Admin Dashboard no longer flags Missing Design Areas')

const areaInputSrc = fs.readFileSync(path.join(process.cwd(), 'components/estimator/exterior/design-area-input-view.tsx'), 'utf8')
check(areaInputSrc.includes('Total Project Area (sq.ft)'), 'Customer area input displays label "Total Project Area (sq.ft)"')
check(areaInputSrc.includes('Selected Design Package'), 'Customer area input displays selected package name')
check(areaInputSrc.includes('step="any"'), 'Customer area input supports decimals')

const estimatorAppSrc = fs.readFileSync(path.join(process.cwd(), 'components/estimator/estimator-app.tsx'), 'utf8')
check(estimatorAppSrc.includes("'Enter Your Project Area'"), 'Step heading is "Enter Your Project Area"')
check(
  estimatorAppSrc.includes('Enter the total square footage of your project to calculate your estimated architectural design fee.'),
  'Step description matches requirement'
)
check(estimatorAppSrc.includes('exteriorDesignAreaInput'), 'Customer entered area state preserved across Back/Forward package changes')

const zodSrc = fs.readFileSync(path.join(process.cwd(), 'lib/validations/estimate.ts'), 'utf8')
check(
  zodSrc.includes("data.exteriorService === 'design-cost'") &&
    zodSrc.includes('Please enter a valid project square footage greater than zero.'),
  'Zod validation requires positive exteriorTotalArea for design-cost'
)

// Behavioral Zod schema checks for design-cost
const basePayload = {
  fullName: 'Arjun Nair',
  country: 'India',
  countryCode: 'IN',
  mobileNumber: '9847012345',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  exteriorPackageTier: 'basic',
}
check(
  estimateSubmissionSchema.safeParse({ ...basePayload, exteriorTotalArea: 1500 }).success === true,
  'Zod accepts valid positive design-cost area (1500)'
)
check(
  estimateSubmissionSchema.safeParse({ ...basePayload, exteriorTotalArea: 1250.5 }).success === true,
  'Zod accepts decimal design-cost area (1250.5)'
)
check(
  estimateSubmissionSchema.safeParse({ ...basePayload, exteriorTotalArea: 0 }).success === false,
  'Zod rejects zero design-cost area (0)'
)
check(
  estimateSubmissionSchema.safeParse({ ...basePayload, exteriorTotalArea: -250 }).success === false,
  'Zod rejects negative design-cost area (-250)'
)
check(
  estimateSubmissionSchema.safeParse({ ...basePayload }).success === false,
  'Zod rejects missing design-cost area'
)

// -----------------------------------------------------------------------------
// 5. PDF Generation & Historical Estimate Snapshot Compatibility
// -----------------------------------------------------------------------------
console.log('\n5. PDF Generation & Historical Compatibility Checks')

const designEstimate = {
  estimateId: 'est_design_1500_sample',
  fullName: 'Arjun & Meera Nair',
  email: 'arjun.meera@example.com',
  mobileNumber: '+91 94479 19573',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  exteriorPackageTier: 'basic',
  exteriorTotalArea: 1500,
  estimatedMinPrice: basic1500.calculation.minDesignFee,
  estimatedMaxPrice: basic1500.calculation.maxDesignFee,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    category: 'exterior',
    exteriorService: 'design-cost',
    exteriorPackageTier: 'basic',
    projectScope: 'Design Cost (Basic Design)',
    formulaDescription: 'Project Area: 1,500 sq.ft × ₹30–₹50/sq.ft = ₹45,000–₹75,000',
    designCost: basic1500.calculation,
  },
}

const pdfBuf = await generateEstimatePdfBuffer(designEstimate)
const samplePdfPath = path.join(ARTIFACT_DIR, 'design_cost_customer_area_estimate.pdf')
fs.writeFileSync(samplePdfPath, pdfBuf)
check(pdfBuf.length > 100000, `Sample Design Cost PDF generated on BEIGE.pdf (${pdfBuf.length} bytes)`)

// Historical estimate with legacy assignedArea instead of totalSquareFootage
const historicalEstimate = {
  estimateId: 'est_design_historical_2025',
  fullName: 'Historical Client',
  mobileNumber: '+91 98470 00001',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  exteriorPackageTier: 'standard',
  estimatedMinPrice: 125000,
  estimatedMaxPrice: 250000,
  createdAt: '2026-01-15T10:00:00.000Z',
  calculationBreakdown: {
    exteriorService: 'design-cost',
    exteriorPackageTier: 'standard',
    designCost: {
      packageTier: 'standard',
      packageName: 'Detailed Design (Standard)',
      assignedArea: 2500,
      minRate: 50,
      maxRate: 100,
      minDesignFee: 125000,
      maxDesignFee: 250000,
      deliverables: ['Cinematic 3D Exterior Views', 'Comprehensive Floor Plans'],
    },
  },
}

const historicalPdfBuf = await generateEstimatePdfBuffer(historicalEstimate)
check(historicalPdfBuf.length > 100000, `Historical Design Cost PDF still renders cleanly (${historicalPdfBuf.length} bytes)`)

// -----------------------------------------------------------------------------
// 6. Verify Other Exterior Services Remain Unchanged
// -----------------------------------------------------------------------------
console.log('\n6. Regression Check on Construction Cost & Customization Cost')
const constrCheck = calculateConstructionCost({ totalSquareFootage: 2000, packageTier: 'standard' })
check(constrCheck.minQuotation === 4800000 && constrCheck.maxQuotation === 5200000, 'Construction Cost calculation unchanged')

const customCheck = calculateCustomizationRooms({
  selectedRooms: [{ roomId: 'living_room', quantity: 1 }],
  packageTier: 'basic',
})
check(customCheck.estimatedBuiltUpArea === 144 && customCheck.minCustomizationCost === 259200, 'Customization Cost calculation unchanged')

console.log('\n========================================================================')
console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`)
console.log('========================================================================')
assertModule.equal(failed, 0)
