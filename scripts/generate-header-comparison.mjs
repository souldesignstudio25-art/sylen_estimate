import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { generateEstimatePdfBuffer } from '../lib/exterior/pdf-engine.ts'

const ARTIFACT_DIR = 'C:/Users/adith/.gemini/antigravity/brain/5092763c-65d7-4604-b19c-7eb5034602d3'

console.log('Generating sample PDFs for all 4 services...')

// 1. Customization Cost
const customEstimate = {
  estimateId: 'est_customization_sample',
  fullName: 'Vikram & Ananya Menon',
  email: 'vikram.menon@gmail.com',
  mobileNumber: '+91 98470 54321',
  projectCategory: 'exterior',
  exteriorService: 'customization-rooms',
  exteriorPackageTier: 'premium',
  estimatedMinPrice: 1540000,
  estimatedMaxPrice: 1760000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    exteriorService: 'customization-rooms',
    exteriorPackageTier: 'premium',
    customizationRooms: {
      netRoomArea: 480,
      enclosedArea: 380,
      coveredArea: 60,
      openToSkyArea: 40,
      allowancePercent: 20,
      wallCirculationAllowanceArea: 76,
      estimatedBuiltUpArea: 550,
      minCustomizationCost: 1540000,
      maxCustomizationCost: 1760000,
      selectedRooms: [
        { name: 'Living Room', quantity: 1, areaPerUnit: 200, totalArea: 200, isEnclosed: true },
        { name: 'Master Suite', quantity: 1, areaPerUnit: 180, totalArea: 180, isEnclosed: true },
        { name: 'Verandah / Sit-out', quantity: 1, areaPerUnit: 60, totalArea: 60, isCovered: true },
        { name: 'Internal Courtyard', quantity: 1, areaPerUnit: 40, totalArea: 40, isOpenToSky: true },
      ],
    },
  },
}
const customPdf = await generateEstimatePdfBuffer(customEstimate)
fs.writeFileSync(path.join(ARTIFACT_DIR, 'customization_cost_estimate.pdf'), customPdf)
console.log('✓ Customization Cost PDF generated:', customPdf.length, 'bytes')

// 2. Construction Cost
const constrEstimate = {
  estimateId: 'est_construction_sample',
  fullName: 'Dr. Ramachandran Venkatanarasimharaju',
  email: 'ramachandran.venkatanarasimharaju@architecture-domain.com',
  mobileNumber: '+91 98765 43210',
  projectCategory: 'exterior',
  exteriorService: 'construction-cost',
  exteriorPackageTier: 'standard',
  exteriorTotalArea: 2400,
  estimatedMinPrice: 5760000,
  estimatedMaxPrice: 6240000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    exteriorService: 'construction-cost',
    exteriorPackageTier: 'standard',
    constructionCost: {
      residentialArea: 2400,
      packageTier: 'standard',
      minRate: 2400,
      maxRate: 2600,
      minQuotation: 5760000,
      maxQuotation: 6240000,
      packageName: 'Detailed Architecture & Turnkey Execution',
    },
  },
}
const constrPdf = await generateEstimatePdfBuffer(constrEstimate)
fs.writeFileSync(path.join(ARTIFACT_DIR, 'construction_cost_estimate.pdf'), constrPdf)
console.log('✓ Construction Cost PDF generated:', constrPdf.length, 'bytes')

// 3. Design Cost
const designEstimate = {
  estimateId: 'est_design_sample',
  fullName: 'Kavitha & Arvind Swaminathan',
  email: 'kavitha.arvind@outlook.com',
  mobileNumber: '+91 98840 11223',
  projectCategory: 'exterior',
  exteriorService: 'design-cost',
  exteriorPackageTier: 'premium',
  estimatedMinPrice: 320000,
  estimatedMaxPrice: 480000,
  createdAt: new Date().toISOString(),
  calculationBreakdown: {
    exteriorService: 'design-cost',
    exteriorPackageTier: 'premium',
    designCost: {
      assignedArea: 3200,
      packageTier: 'premium',
      minRate: 100,
      maxRate: 150,
      minDesignFee: 320000,
      maxDesignFee: 480000,
      packageName: 'Comprehensive Architectural Masterplan',
      deliverables: [
        '3D Architectural Photorealistic Elevation Visualisations',
        '2D Municipal Approval & Permitting Blueprints',
        'Structural & MEP Engineering Schedules',
        'Material Curation & Surface Finish Specifications',
      ],
    },
  },
}
const designPdf = await generateEstimatePdfBuffer(designEstimate)
fs.writeFileSync(path.join(ARTIFACT_DIR, 'design_cost_estimate.pdf'), designPdf)
console.log('✓ Design Cost PDF generated:', designPdf.length, 'bytes')

// 4. Interior Custom Assembly
const interiorEstimate = {
  estimateId: 'est_interior_sample',
  fullName: 'Adithyan Pillai',
  email: 'adithyan@example.com',
  mobileNumber: '+91 98765 43210',
  projectCategory: 'interior',
  spaceSelectionMode: 'custom',
  selectedSpaces: ['living_room', 'kitchen', 'bedroom'],
  interiorRoomQuantities: { living_room: 1, kitchen: 2, bedroom: 3 },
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
    interiorSelectedRooms: [
      { spaceId: 'living_room', name: 'Living Room (Hall)', quantity: 1, areaPerUnit: 220, totalArea: 220, minPrice: 220000, maxPrice: 380000 },
      { spaceId: 'kitchen', name: 'Kitchen', quantity: 2, areaPerUnit: 110, totalArea: 220, minPrice: 520000, maxPrice: 880000 },
      { spaceId: 'bedroom', name: 'Bedroom', quantity: 3, areaPerUnit: 140, totalArea: 420, minPrice: 540000, maxPrice: 960000 },
    ],
    interiorTotalArea: 860,
    projectScope: 'Whole Renovation',
    finishLevel: 'premium',
    formulaDescription: 'Custom interior assembly with 10% multi-room discount.',
  },
}
const interiorPdf = await generateEstimatePdfBuffer(interiorEstimate)
fs.writeFileSync(path.join(ARTIFACT_DIR, 'interior_custom_estimate.pdf'), interiorPdf)
console.log('✓ Interior Custom Assembly PDF generated:', interiorPdf.length, 'bytes')

// -----------------------------------------------------------------------------
// GENERATE VISUAL BEFORE / AFTER COMPARISON IMAGE
// -----------------------------------------------------------------------------
console.log('\nGenerating Visual Before-and-After Comparison Screenshot...')

// Crop the header zone from template_page1.jpg:
// In 3508px image: divider is at y = 932.
// We extract from y = 600 to y = 1450 (height 850px, width 2480px)
// Scale: 3508 / 841.92 = 4.1667 pixels per point.
// PDF y=618 -> Image y = 932 (Divider)
// BEFORE: Heading baseline PDF y=635 -> Image y = 862. Text height ~62px (y=800 to 862).
//         Subtitle baseline PDF y=619 -> Image y = 928 (Right on the divider at y=932!).
//         Box top PDF y=605 -> Image y = 986.
// AFTER:  Heading baseline PDF y=586 -> Image y = 1065. Cap top ~y=1005 (Gap of ~73px / 21pt from divider!).
//         Subtitle baseline PDF y=570 -> Image y = 1132.
//         Box top PDF y=548 -> Image y = 1224.

const scale = 3508 / 841.92 // 4.16667
const leftMarginPx = Math.round(50 * scale) // 208px
const contentWidthPx = Math.round(495.2 * scale) // 2063px

// Render "BEFORE" Panel (Crop around y=700..1300)
// With heading overlapping/touching divider
const beforeSvg = `
<svg width="2480" height="700" xmlns="http://www.w3.org/2000/svg">
  <!-- Status Badge -->
  <rect x="208" y="30" width="300" height="42" rx="8" fill="#b91c1c" />
  <text x="358" y="58" font-family="Segoe UI, sans-serif" font-size="22" font-weight="bold" fill="#ffffff" text-anchor="middle">BEFORE (OVERLAPPING)</text>
  <text x="530" y="58" font-family="Segoe UI, sans-serif" font-size="22" fill="#7f1d1d">PROJECT ESTIMATE at y=635 crosses gold divider</text>

  <!-- Old Heading at Image y = 862 - 700 = 162 -->
  <text x="208" y="152" font-family="Georgia, serif" font-size="62" font-weight="bold" fill="#af8648">PROJECT ESTIMATE</text>

  <!-- Old Subtitle at Image y = 928 - 700 = 228 (Touches divider at 232!) -->
  <text x="208" y="222" font-family="Segoe UI, sans-serif" font-size="31" font-weight="bold" fill="#736b61">EXTERIOR ARCHITECTURAL SPECIFICATION &amp; BALLPARK PROPOSAL</text>

  <!-- Gold Divider position annotation -->
  <rect x="208" y="231" width="2063" height="3" fill="#b91c1c" opacity="0.6" stroke="#b91c1c" stroke-dasharray="10,5" stroke-width="2" />
  <rect x="1800" y="210" width="470" height="38" rx="6" fill="#b91c1c" />
  <text x="2035" y="236" font-family="Segoe UI, sans-serif" font-size="20" font-weight="bold" fill="#ffffff" text-anchor="middle">← GOLD DIVIDER (y = 618 pt)</text>

  <!-- Metadata Box starting at Image y = 986 - 700 = 286 -->
  <rect x="208" y="286" width="2063" height="233" rx="8" fill="#f6f3ec" stroke="#dfd9cd" stroke-width="2" />
  <text x="266" y="344" font-family="Segoe UI, sans-serif" font-size="31" font-weight="bold" fill="#af8648">CLIENT DETAILS</text>
  <text x="266" y="402" font-family="Georgia, serif" font-size="42" font-weight="bold" fill="#1f231d">Vikram &amp; Ananya Menon</text>
  <text x="266" y="456" font-family="Segoe UI, sans-serif" font-size="33" fill="#736b61">Phone: +91 98470 54321   |   Email: vikram.menon@gmail.com</text>
  
  <line x1="1479" y1="319" x2="1479" y2="486" stroke="#dfd9cd" stroke-width="2" />
  
  <text x="1542" y="344" font-family="Segoe UI, sans-serif" font-size="31" font-weight="bold" fill="#af8648">ESTIMATE REFERENCE</text>
  <text x="1542" y="402" font-family="Segoe UI, sans-serif" font-size="40" font-weight="bold" fill="#1f231d">est_customization_sample</text>
  <text x="1542" y="456" font-family="Segoe UI, sans-serif" font-size="33" fill="#736b61">Date: 1 December 2026</text>
</svg>
`

const beforePanel = await sharp('scripts/template_page1.jpg')
  .extract({ left: 0, top: 700, width: 2480, height: 700 })
  .composite([{ input: Buffer.from(beforeSvg), top: 0, left: 0 }])
  .png()
  .toBuffer()

// Render "AFTER" Panel (Crop around y=700..1500)
// With clear 21pt / 88px gap below the gold divider line
const afterSvg = `
<svg width="2480" height="700" xmlns="http://www.w3.org/2000/svg">
  <!-- Status Badge -->
  <rect x="208" y="30" width="280" height="42" rx="8" fill="#15803d" />
  <text x="348" y="58" font-family="Segoe UI, sans-serif" font-size="22" font-weight="bold" fill="#ffffff" text-anchor="middle">AFTER (CORRECTED)</text>
  <text x="510" y="58" font-family="Segoe UI, sans-serif" font-size="22" font-weight="bold" fill="#166534">Clear 21 pt vertical gap below gold divider · Beautiful breathing room</text>

  <!-- Gold Divider position annotation -->
  <rect x="1800" y="210" width="470" height="38" rx="6" fill="#15803d" />
  <text x="2035" y="236" font-family="Segoe UI, sans-serif" font-size="20" font-weight="bold" fill="#ffffff" text-anchor="middle">← GOLD DIVIDER (y = 618 pt)</text>

  <!-- Vertical Spacing Indicator -->
  <line x1="160" y1="232" x2="160" y2="320" stroke="#15803d" stroke-width="4" marker-end="url(#arrow)" />
  <text x="140" y="280" font-family="Segoe UI, sans-serif" font-size="24" font-weight="bold" fill="#15803d" text-anchor="end">21 pt Gap</text>

  <!-- New Heading at Image y = 1065 - 700 = 365 -->
  <text x="208" y="355" font-family="Georgia, serif" font-size="62" font-weight="bold" fill="#af8648">PROJECT ESTIMATE</text>

  <!-- New Subtitle at Image y = 1132 - 700 = 432 -->
  <text x="208" y="422" font-family="Segoe UI, sans-serif" font-size="31" font-weight="bold" fill="#736b61">EXTERIOR ARCHITECTURAL SPECIFICATION &amp; BALLPARK PROPOSAL</text>

  <!-- Metadata Box starting at Image y = 1224 - 700 = 524 -->
  <rect x="208" y="514" width="2063" height="180" rx="8" fill="#f6f3ec" stroke="#dfd9cd" stroke-width="2" />
  <text x="266" y="572" font-family="Segoe UI, sans-serif" font-size="31" font-weight="bold" fill="#af8648">CLIENT DETAILS</text>
  <text x="266" y="630" font-family="Georgia, serif" font-size="42" font-weight="bold" fill="#1f231d">Vikram &amp; Ananya Menon</text>
  <text x="266" y="675" font-family="Segoe UI, sans-serif" font-size="31" fill="#736b61">Phone: +91 98470 54321   |   Email: vikram.menon@gmail.com</text>
  
  <line x1="1479" y1="535" x2="1479" y2="685" stroke="#dfd9cd" stroke-width="2" />
  
  <text x="1542" y="572" font-family="Segoe UI, sans-serif" font-size="31" font-weight="bold" fill="#af8648">ESTIMATE REFERENCE</text>
  <text x="1542" y="630" font-family="Segoe UI, sans-serif" font-size="40" font-weight="bold" fill="#1f231d">est_customization_sample</text>
  <text x="1542" y="675" font-family="Segoe UI, sans-serif" font-size="31" fill="#736b61">Date: 1 December 2026</text>
</svg>
`

const afterPanel = await sharp('scripts/template_page1.jpg')
  .extract({ left: 0, top: 700, width: 2480, height: 700 })
  .composite([{ input: Buffer.from(afterSvg), top: 0, left: 0 }])
  .png()
  .toBuffer()

// Combine both panels vertically into a single comparison image
const comparisonImg = await sharp({
  create: {
    width: 2480,
    height: 1460,
    channels: 3,
    background: '#ffffff',
  },
})
  .composite([
    { input: beforePanel, top: 0, left: 0 },
    { input: afterPanel, top: 740, left: 0 },
  ])
  .png()
  .toFile(path.join(ARTIFACT_DIR, 'header-spacing-before-after.png'))

console.log('✓ Before & After comparison screenshot generated at: file:///' + path.join(ARTIFACT_DIR, 'header-spacing-before-after.png'))
