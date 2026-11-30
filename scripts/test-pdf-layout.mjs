import fs from 'fs'
import path from 'path'
import { PDFDocument } from 'pdf-lib'
import { generateEstimatePdfBuffer } from '../lib/exterior/pdf-engine.ts'

async function run() {
  console.log('=== TESTING PDF ESTIMATE GENERATION FOR ALL 3 SERVICES ===\n')

  const outDir = path.join(process.cwd(), 'scripts/output-pdfs')
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true })
  }

  // 1. Test Construction Cost with long name & email
  console.log('--- 1. Generating Construction Cost PDF ---')
  const constructionEstimate = {
    estimateId: 'est_1796067838595_edhpz2',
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
        totalSquareFootage: 2400,
        packageTier: 'standard',
        minRate: 2400,
        maxRate: 2600,
        minQuotation: 5760000,
        maxQuotation: 6240000,
      },
    },
  }

  const constrPdfBytes = await generateEstimatePdfBuffer(constructionEstimate)
  const constrPdfPath = path.join(outDir, 'construction_cost_estimate.pdf')
  fs.writeFileSync(constrPdfPath, constrPdfBytes)
  console.log(`✓ Construction Cost PDF generated: ${constrPdfBytes.length} bytes`)

  const constrDoc = await PDFDocument.load(constrPdfBytes)
  console.log(`✓ Pages in Construction Cost PDF: ${constrDoc.getPageCount()}`)

  // 2. Test Design Cost
  console.log('\n--- 2. Generating Design Cost PDF ---')
  const designEstimate = {
    estimateId: 'est_design_test_9921',
    fullName: 'Ananya & Vikramaditya Sharma',
    email: 'sharma.vikram@luxuryestates.in',
    mobileNumber: '+91 91234 56789',
    projectCategory: 'exterior',
    exteriorService: 'design-cost',
    exteriorPackageTier: 'premium',
    estimatedMinPrice: 350000,
    estimatedMaxPrice: 525000,
    createdAt: new Date().toISOString(),
    calculationBreakdown: {
      exteriorService: 'design-cost',
      exteriorPackageTier: 'premium',
      designCost: {
        assignedArea: 3500,
        packageTier: 'premium',
        minRate: 100,
        maxRate: 150,
        minDesignFee: 350000,
        maxDesignFee: 525000,
        deliverables: [
          'Photorealistic 3D CGI Exterior Day & Dusk Renders',
          'Complete Municipal Permitting & Working Architectural Set',
          'Structural Engineering & Foundation Load Blueprints',
          'Detailed Electrical, Plumbing & HVAC Schematics',
        ],
      },
    },
  }

  const designPdfBytes = await generateEstimatePdfBuffer(designEstimate)
  const designPdfPath = path.join(outDir, 'design_cost_estimate.pdf')
  fs.writeFileSync(designPdfPath, designPdfBytes)
  console.log(`✓ Design Cost PDF generated: ${designPdfBytes.length} bytes`)

  const designDoc = await PDFDocument.load(designPdfBytes)
  console.log(`✓ Pages in Design Cost PDF: ${designDoc.getPageCount()}`)

  // 3. Test Customization Rooms (Multi-room schedule)
  console.log('\n--- 3. Generating Customization Rooms PDF ---')
  const roomsEstimate = {
    estimateId: 'est_rooms_test_8842',
    fullName: 'Siddharth Rao',
    email: 'siddharth.rao@techventures.co',
    mobileNumber: '+91 99887 76655',
    projectCategory: 'exterior',
    exteriorService: 'customization-rooms',
    exteriorPackageTier: 'standard',
    estimatedMinPrice: 3564000,
    estimatedMaxPrice: 4050000,
    createdAt: new Date().toISOString(),
    calculationBreakdown: {
      exteriorService: 'customization-rooms',
      exteriorPackageTier: 'standard',
      customizationRooms: {
        netRoomArea: 1450,
        enclosedArea: 1100,
        coveredArea: 250,
        openToSkyArea: 100,
        chargeableRoomArea: 1350,
        allowancePercent: 20,
        wallCirculationAllowanceArea: 270,
        estimatedBuiltUpArea: 1620,
        minRate: 2200,
        maxRate: 2500,
        minCustomizationCost: 3564000,
        maxCustomizationCost: 4050000,
        pricingConfigured: true,
        selectedRooms: [
          { name: 'Living Room', quantity: 1, areaPerUnit: 180, totalArea: 180, isEnclosed: true, isCovered: false, isOpenToSky: false },
          { name: 'Dining Room', quantity: 1, areaPerUnit: 120, totalArea: 120, isEnclosed: true, isCovered: false, isOpenToSky: false },
          { name: 'Master Bedroom', quantity: 1, areaPerUnit: 220, totalArea: 220, isEnclosed: true, isCovered: false, isOpenToSky: false },
          { name: 'Kitchen', quantity: 1, areaPerUnit: 120, totalArea: 120, isEnclosed: true, isCovered: false, isOpenToSky: false },
          { name: 'Courtyard', quantity: 1, areaPerUnit: 100, totalArea: 100, isEnclosed: false, isCovered: false, isOpenToSky: true },
          { name: 'Covered Verandah', quantity: 1, areaPerUnit: 150, totalArea: 150, isEnclosed: false, isCovered: true, isOpenToSky: false },
          { name: 'Home Office (Custom)', quantity: 1, areaPerUnit: 200, totalArea: 200, isCustomDimension: true, customLength: 20, customWidth: 10, isEnclosed: true, isCovered: false, isOpenToSky: false },
        ],
      },
    },
  }

  const roomsPdfBytes = await generateEstimatePdfBuffer(roomsEstimate)
  const roomsPdfPath = path.join(outDir, 'customization_rooms_estimate.pdf')
  fs.writeFileSync(roomsPdfPath, roomsPdfBytes)
  console.log(`✓ Customization Rooms PDF generated: ${roomsPdfBytes.length} bytes`)

  const roomsDoc = await PDFDocument.load(roomsPdfBytes)
  console.log(`✓ Pages in Customization Rooms PDF: ${roomsDoc.getPageCount()}`)

  console.log('\nAll 3 sample PDFs generated successfully in scripts/output-pdfs/!')
}

run().catch((err) => {
  console.error('Test failed:', err)
  process.exit(1)
})
