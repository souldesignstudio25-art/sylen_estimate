import fs from 'fs'
import path from 'path'
import { generateEstimatePdfBuffer } from '../lib/exterior/pdf-engine.ts'

async function runGenerateSamples() {
  const outputDir = path.join(process.cwd(), 'sample_pdfs')
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }

  // 1. Customization Rooms Sample
  const customEstimate = {
    estimateId: 'SYLEN-EXT-CUST-881',
    createdAt: new Date().toISOString(),
    projectCategory: 'exterior',
    exteriorService: 'customization-rooms',
    packageTier: 'standard',
    fullName: 'Maya Menon',
    mobileNumber: '+91 98470 12345',
    email: 'maya.menon@example.com',
    minPrice: 0,
    maxPrice: 0,
    calculationBreakdown: {
      customizationRooms: {
        packageTier: 'standard',
        selectedRooms: [
          { name: 'Living Room', quantity: 1, areaPerUnit: 180, totalArea: 180, isEnclosed: true },
          { name: 'Dining Room', quantity: 1, areaPerUnit: 120, totalArea: 120, isEnclosed: true },
          { name: 'Master Bedroom', quantity: 1, areaPerUnit: 150, totalArea: 150, isEnclosed: true },
          { name: 'Kitchen', quantity: 1, areaPerUnit: 100, totalArea: 100, isEnclosed: true },
          { name: 'Sit-out / Porch', quantity: 1, areaPerUnit: 60, totalArea: 60, isCovered: true },
          { name: 'Courtyard (Nadumuttam)', quantity: 1, areaPerUnit: 100, totalArea: 100, isOpenToSky: true },
          { name: 'Outdoor Deck', quantity: 1, isCustomDimension: true, customLength: 15, customWidth: 10, areaPerUnit: 150, totalArea: 150, isCovered: true }
        ],
        netRoomArea: 860,
        enclosedArea: 550,
        coveredArea: 210,
        openToSkyArea: 100,
        wallAllowancePercent: 20,
        wallAllowanceArea: 152,
        estimatedBuiltUpArea: 912
      }
    }
  }

  const pdf1 = await generateEstimatePdfBuffer(customEstimate)
  fs.writeFileSync(path.join(outputDir, 'sample_customization_rooms.pdf'), pdf1)
  console.log('✓ Generated sample_customization_rooms.pdf (bytes: ' + pdf1.length + ')')

  // 2. Construction Cost Sample
  const constrEstimate = {
    estimateId: 'SYLEN-EXT-CONST-902',
    createdAt: new Date().toISOString(),
    projectCategory: 'exterior',
    exteriorService: 'construction-cost',
    packageTier: 'premium',
    fullName: 'Rajesh Nambiar',
    mobileNumber: '+91 94471 22334',
    email: 'rajesh.nambiar@estate.in',
    minPrice: 9000000,
    maxPrice: 9750000,
    totalSquareFootage: 3000,
    calculationBreakdown: {
      constructionCost: {
        totalSquareFootage: 3000,
        packageTier: 'premium',
        minRate: 3000,
        maxRate: 3250,
        minQuotation: 9000000,
        maxQuotation: 9750000
      }
    }
  }

  const pdf2 = await generateEstimatePdfBuffer(constrEstimate)
  fs.writeFileSync(path.join(outputDir, 'sample_construction_cost.pdf'), pdf2)
  console.log('✓ Generated sample_construction_cost.pdf (bytes: ' + pdf2.length + ')')

  // 3. Design Cost Sample
  const designEstimate = {
    estimateId: 'SYLEN-EXT-DES-773',
    createdAt: new Date().toISOString(),
    projectCategory: 'exterior',
    exteriorService: 'design-cost',
    packageTier: 'standard',
    fullName: 'Dr. Anand Varma',
    mobileNumber: '+91 98950 55667',
    email: 'dr.anand@healthcare.org',
    minPrice: 125000,
    maxPrice: 250000,
    calculationBreakdown: {
      designCost: {
        packageTier: 'standard',
        assignedArea: 2500,
        minRate: 50,
        maxRate: 100,
        minFee: 125000,
        maxFee: 250000,
        deliverables: [
          'Cinematic 3D Exterior Views & Day/Dusk Lighting',
          'Comprehensive Floor Plans & Spatial Zonings',
          'Detailed Electrical, Plumbing & Conduiting Blueprints',
          'Facade Cladding & Material Specification Schedules',
          'Site Visits & Foundation Alignment Review'
        ]
      }
    }
  }

  const pdf3 = await generateEstimatePdfBuffer(designEstimate)
  fs.writeFileSync(path.join(outputDir, 'sample_design_cost.pdf'), pdf3)
  console.log('✓ Generated sample_design_cost.pdf (bytes: ' + pdf3.length + ')')
}

runGenerateSamples().catch(err => {
  console.error('Error generating sample PDFs:', err)
  process.exit(1)
})
