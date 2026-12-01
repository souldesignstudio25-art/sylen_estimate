import fs from 'fs'
import path from 'path'
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type PDFEmbeddedPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import type { EstimateRecord } from '@/types'

// Theme Colors matching SYLEN DESIGNS branding & BEIGE.pdf
const COLOR_GOLD = rgb(0.686, 0.525, 0.282) // #af8648 / #b58d4a
const COLOR_GOLD_LIGHT = rgb(0.85, 0.75, 0.58) // Soft gold divider
const COLOR_DARK = rgb(0.12, 0.14, 0.11) // #1f231d Dark charcoal body
const COLOR_MUTED = rgb(0.45, 0.42, 0.38) // #736b61 Muted brown/gray
const COLOR_BOX_BG = rgb(0.965, 0.953, 0.925) // Warm light beige box background
const COLOR_BOX_BORDER = rgb(0.88, 0.85, 0.79) // Border for cards and tables
const COLOR_HIGHLIGHT = rgb(0.55, 0.38, 0.15) // Deep amber/gold for numbers

const MARGIN_LEFT = 50
const PAGE_WIDTH = 595.2
const PAGE_HEIGHT = 841.92
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT * 2 // 495.2
const CONTENT_TOP = 586 // Calibrated vertical start: exactly 21pt below the BEIGE.pdf horizontal gold divider (divider at y=618)
const CONTENT_BOTTOM = 65 // Stops comfortably above footer contact details (footer is around y=35)

function formatINR(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) return '₹0'
  return '₹' + Math.round(amount).toLocaleString('en-IN')
}

interface LoadedFonts {
  sansRegular: PDFFont
  sansBold: PDFFont
  serifRegular: PDFFont
  serifBold: PDFFont
}

async function loadFonts(doc: PDFDocument): Promise<LoadedFonts> {
  doc.registerFontkit(fontkit)

  let sansRegular: PDFFont
  let sansBold: PDFFont
  let serifRegular: PDFFont
  let serifBold: PDFFont

  try {
    const segoePath = path.join(process.cwd(), 'public/fonts/segoeui.ttf')
    const segoeBoldPath = path.join(process.cwd(), 'public/fonts/segoeuib.ttf')
    const georgiaPath = path.join(process.cwd(), 'public/fonts/georgia.ttf')
    const georgiaBoldPath = path.join(process.cwd(), 'public/fonts/georgiab.ttf')

    if (fs.existsSync(segoePath) && fs.existsSync(segoeBoldPath)) {
      sansRegular = await doc.embedFont(fs.readFileSync(segoePath), { subset: true })
      sansBold = await doc.embedFont(fs.readFileSync(segoeBoldPath), { subset: true })
    } else {
      sansRegular = await doc.embedFont(StandardFonts.Helvetica)
      sansBold = await doc.embedFont(StandardFonts.HelveticaBold)
    }

    if (fs.existsSync(georgiaPath) && fs.existsSync(georgiaBoldPath)) {
      serifRegular = await doc.embedFont(fs.readFileSync(georgiaPath), { subset: true })
      serifBold = await doc.embedFont(fs.readFileSync(georgiaBoldPath), { subset: true })
    } else {
      serifRegular = await doc.embedFont(StandardFonts.TimesRoman)
      serifBold = await doc.embedFont(StandardFonts.TimesRomanBold)
    }
  } catch (err) {
    console.warn('Font loading fallback to standard fonts:', err)
    sansRegular = await doc.embedFont(StandardFonts.Helvetica)
    sansBold = await doc.embedFont(StandardFonts.HelveticaBold)
    serifRegular = await doc.embedFont(StandardFonts.TimesRoman)
    serifBold = await doc.embedFont(StandardFonts.TimesRomanBold)
  }

  return { sansRegular, sansBold, serifRegular, serifBold }
}

/**
 * Robust word-wrapping helper using actual embedded font metrics.
 * Splits text into lines that do not exceed maxWidth.
 */
function wrapText(
  text: string,
  maxWidth: number,
  fontSize: number,
  font: PDFFont
): string[] {
  if (!text) return []
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let currentLine = ''

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word
    const testWidth = font.widthOfTextAtSize(testLine, fontSize)

    if (testWidth <= maxWidth) {
      currentLine = testLine
    } else {
      if (currentLine) {
        lines.push(currentLine)
      }
      currentLine = word
    }
  }

  if (currentLine) {
    lines.push(currentLine)
  }

  return lines
}

export async function generateEstimatePdfBuffer(estimate: EstimateRecord): Promise<Uint8Array> {
  // 1. Load the exact BEIGE.pdf template
  const templatePath = path.join(process.cwd(), 'public/templates/BEIGE.pdf')
  if (!fs.existsSync(templatePath)) {
    throw new Error('Official template BEIGE.pdf not found in public/templates/')
  }

  const templateBytes = fs.readFileSync(templatePath)

  // 2. Create the output document and embed template background
  const outDoc = await PDFDocument.create()
  const fonts = await loadFonts(outDoc)

  // Embed the BEIGE.pdf page so every page gets the exact official letterhead
  const [bgPage]: PDFEmbeddedPage[] = await outDoc.embedPdf(templateBytes, [0])

  // Helper to add a new page with the exact letterhead
  function createPage(): PDFPage {
    const page = outDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    page.drawPage(bgPage, {
      x: 0,
      y: 0,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
    })
    return page
  }

  // Start with page 1
  let currentPage: PDFPage = createPage()
  let currentY = CONTENT_TOP

  function ensureSpace(neededHeight: number): PDFPage {
    if (currentY - neededHeight < CONTENT_BOTTOM) {
      currentPage = createPage()
      currentY = CONTENT_TOP
    }
    return currentPage
  }

  // Helper drawing functions
  function drawText(
    text: string,
    x: number,
    y: number,
    size: number,
    font: PDFFont,
    color = COLOR_DARK
  ) {
    currentPage.drawText(text, { x, y, size, font, color })
  }

  function drawWrappedText(
    text: string,
    x: number,
    startY: number,
    maxWidth: number,
    lineHeight: number,
    fontSize: number,
    font: PDFFont,
    color = COLOR_DARK
  ): number {
    const lines = wrapText(text, maxWidth, fontSize, font)
    let y = startY
    for (const line of lines) {
      currentPage.drawText(line, { x, y, size: fontSize, font, color })
      y -= lineHeight
    }
    return lines.length * lineHeight
  }

  function drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness = 0.5,
    color = COLOR_GOLD_LIGHT
  ) {
    currentPage.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness,
      color,
    })
  }

  function drawBox(
    x: number,
    y: number,
    width: number,
    height: number,
    bgColor = COLOR_BOX_BG,
    borderColor = COLOR_BOX_BORDER,
    borderWidth = 0.5
  ) {
    currentPage.drawRectangle({
      x,
      y,
      width,
      height,
      color: bgColor,
      borderColor,
      borderWidth,
    })
  }

  // ========================================================
  // 1. ESTIMATE HEADER: TITLE, REF, METADATA BOX
  // ========================================================
  const formattedDate = new Date(estimate.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const isInterior =
    estimate.projectCategory === 'interior' ||
    (!estimate.exteriorService && !estimate.calculationBreakdown?.exteriorService)

  // Title: ESTIMATE OF ARCHITECTURE / INTERIOR
  // Positioned with calibrated 21pt clear vertical gap below the horizontal gold divider
  drawText('PROJECT ESTIMATE', MARGIN_LEFT, currentY, 15, fonts.serifBold, COLOR_GOLD)
  currentY -= 16 // 7pt clear gap between heading baseline and subtitle

  // Subtitle / Eyebrow
  drawText(
    isInterior
      ? 'INTERIOR ARCHITECTURAL SPECIFICATION & BALLPARK PROPOSAL'
      : 'EXTERIOR ARCHITECTURAL SPECIFICATION & BALLPARK PROPOSAL',
    MARGIN_LEFT,
    currentY,
    7.5,
    fonts.sansBold,
    COLOR_MUTED
  )
  currentY -= 22 // 20.5pt clear gap between subtitle and Client Details card

  // Customer & Estimate Metadata Card (Two distinct columns with wrap protection)
  const metaBoxHeight = 56
  drawBox(MARGIN_LEFT, currentY - metaBoxHeight, CONTENT_WIDTH, metaBoxHeight)

  // Left Column: Client Details (max width 280pt)
  drawText('CLIENT DETAILS', MARGIN_LEFT + 14, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)
  const clientName = estimate.fullName || 'Valued Client'
  drawText(clientName, MARGIN_LEFT + 14, currentY - 28, 10, fonts.serifBold, COLOR_DARK)

  const contactLine = `Phone: ${estimate.mobileNumber || 'N/A'}${estimate.email ? '   |   Email: ' + estimate.email : ''}`
  // If contact line is too long, wrap it cleanly
  const contactLines = wrapText(contactLine, 280, 8, fonts.sansRegular)
  if (contactLines.length > 1) {
    drawText(contactLines[0]!, MARGIN_LEFT + 14, currentY - 40, 7.5, fonts.sansRegular, COLOR_MUTED)
    drawText(contactLines[1]!, MARGIN_LEFT + 14, currentY - 49, 7.5, fonts.sansRegular, COLOR_MUTED)
  } else {
    drawText(contactLine, MARGIN_LEFT + 14, currentY - 42, 8, fonts.sansRegular, COLOR_MUTED)
  }

  // Vertical separator between Client Details and Estimate Reference
  drawLine(MARGIN_LEFT + 305, currentY - 8, MARGIN_LEFT + 305, currentY - metaBoxHeight + 8, 0.5, COLOR_BOX_BORDER)

  // Right Column: Reference & Date
  const refColX = MARGIN_LEFT + 320
  drawText('ESTIMATE REFERENCE', refColX, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)
  drawText(estimate.estimateId, refColX, currentY - 28, 9.5, fonts.sansBold, COLOR_DARK)
  drawText(`Date: ${formattedDate}`, refColX, currentY - 42, 8, fonts.sansRegular, COLOR_MUTED)

  currentY -= metaBoxHeight + 16

  // ========================================================
  // 2. SERVICE IDENTIFIER & SELECTED PACKAGE SUMMARY
  // ========================================================
  const serviceType = estimate.exteriorService || 'customization-rooms'
  const serviceNameMap: Record<string, string> = {
    'customization-rooms': 'CUSTOMIZATION ROOMS — SPATIAL AREA CALCULATION',
    'construction-cost': 'CONSTRUCTION COST — WITH ARCHITECTURAL DESIGN',
    'design-cost': 'DESIGN COST — PURE ARCHITECTURAL SERVICES',
  }
  const serviceSubtitleMap: Record<string, string> = {
    'customization-rooms': 'Independent residential room configuration and built-up area calculation.',
    'construction-cost': 'Turnkey residential construction quotation including full architectural design.',
    'design-cost': 'Pure architectural planning, 3D renders, working blueprints, and consultancy.',
  }

  const packageTier = (
    estimate.exteriorPackageTier ||
    estimate.calculationBreakdown?.exteriorPackageTier ||
    estimate.finishLevel ||
    'standard'
  ).toUpperCase()

  let bannerTitle = serviceNameMap[serviceType] || 'EXTERIOR SERVICE'
  let bannerSubtitle = serviceSubtitleMap[serviceType] || ''
  let bannerBadgeText = `${packageTier} PACKAGE`

  if (isInterior) {
    if (estimate.spaceSelectionMode === 'custom') {
      bannerTitle = 'INTERIOR DESIGN — CUSTOM SPATIAL ASSEMBLY'
      bannerSubtitle = 'Bespoke room configuration, quantities, and multi-room consolidation.'
      bannerBadgeText = `${packageTier} FINISH`
    } else {
      bannerTitle = 'INTERIOR DESIGN — RESIDENTIAL PROPERTY SPECIFICATION'
      bannerSubtitle = `${estimate.propertyType || 'Standard Residence'} · ${(estimate.projectType || 'whole-renovation').replace(/-/g, ' ').toUpperCase()}`
      bannerBadgeText = `${packageTier} FINISH`
    }
  }

  const serviceBannerHeight = 36
  drawBox(MARGIN_LEFT, currentY - serviceBannerHeight, CONTENT_WIDTH, serviceBannerHeight, rgb(0.98, 0.97, 0.95), COLOR_GOLD)

  drawText(bannerTitle, MARGIN_LEFT + 12, currentY - 14, 8.5, fonts.sansBold, COLOR_DARK)
  drawText(bannerSubtitle, MARGIN_LEFT + 12, currentY - 26, 7.5, fonts.sansRegular, COLOR_MUTED)

  // Package Badge on the right
  const tierBadgeWidth = Math.max(100, fonts.sansBold.widthOfTextAtSize(bannerBadgeText, 7.5) + 20)
  const tierBadgeX = MARGIN_LEFT + CONTENT_WIDTH - tierBadgeWidth - 8
  drawBox(tierBadgeX, currentY - 28, tierBadgeWidth, 20, COLOR_DARK, COLOR_DARK)
  drawText(bannerBadgeText, tierBadgeX + 10, currentY - 21, 7.5, fonts.sansBold, rgb(1, 1, 1))

  currentY -= serviceBannerHeight + 16

  // ========================================================
  // 3. SERVICE-SPECIFIC CONTENT BREAKDOWN
  // ========================================================
  const breakdown = estimate.calculationBreakdown

  if (isInterior) {
    if (estimate.spaceSelectionMode === 'custom') {
      let selectedRooms = breakdown?.interiorSelectedRooms || estimate.interiorSelectedRooms

      if (!selectedRooms || selectedRooms.length === 0) {
        const defaultAreas: Record<string, { name: string; area: number }> = {
          living_room: { name: 'Living Room (Hall)', area: 220 },
          bedroom: { name: 'Bedroom', area: 140 },
          master_bedroom: { name: 'Master Bedroom', area: 200 },
          bathroom: { name: 'Bathroom', area: 50 },
          dressing_room: { name: 'Dressing Room', area: 65 },
          dining: { name: 'Dining', area: 130 },
          open_kitchen: { name: 'Open Kitchen', area: 145 },
          kitchen: { name: 'Kitchen', area: 110 },
          utility: { name: 'Utility', area: 45 },
          prayer_room: { name: 'Prayer Room', area: 40 },
          stair: { name: 'Stair', area: 75 },
          courtyard: { name: 'Courtyard', area: 100 },
          vanity: { name: 'Vanity', area: 25 },
        }
        const fallbackRooms = (estimate.selectedSpaces || []).map((id) => {
          const info = defaultAreas[id] || { name: id, area: 100 }
          const qty = estimate.interiorRoomQuantities?.[id] || 1
          return {
            spaceId: id as any,
            name: info.name,
            quantity: qty,
            areaPerUnit: info.area,
            totalArea: info.area * qty,
            instances: [],
            minPrice: 0,
            maxPrice: 0,
          }
        })
        selectedRooms = fallbackRooms
      }

      ensureSpace(120)
      drawText('ROOM SPECIFICATION & AREA SCHEDULE', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
      drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
      currentY -= 16

      // Table Header: Room Description (170pt), Qty (35pt), Unit Area (85pt), Total Area (85pt), Estimated Range (120pt)
      const colX = [MARGIN_LEFT, MARGIN_LEFT + 170, MARGIN_LEFT + 210, MARGIN_LEFT + 295, MARGIN_LEFT + 380]
      drawBox(MARGIN_LEFT, currentY - 18, CONTENT_WIDTH, 18, rgb(0.94, 0.92, 0.88), COLOR_BOX_BORDER)
      drawText('ROOM DESCRIPTION', colX[0] + 8, currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
      drawText('QTY', colX[1], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
      drawText('UNIT AREA', colX[2], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
      drawText('TOTAL AREA', colX[3], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
      drawText('ESTIMATED RANGE', colX[4], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
      currentY -= 18

      // Table Rows
      const rowHeight = 18
      let totalSqFt = 0
      let totalQty = 0

      selectedRooms.forEach((item, idx) => {
        ensureSpace(rowHeight + 10)
        const isEven = idx % 2 === 0
        if (isEven) {
          drawBox(MARGIN_LEFT, currentY - rowHeight, CONTENT_WIDTH, rowHeight, rgb(0.99, 0.985, 0.97), rgb(0.92, 0.90, 0.86))
        } else {
          drawLine(MARGIN_LEFT, currentY - rowHeight, MARGIN_LEFT + CONTENT_WIDTH, currentY - rowHeight, 0.3, rgb(0.9, 0.88, 0.84))
        }

        drawText(item.name, colX[0] + 8, currentY - 12, 8, fonts.sansBold, COLOR_DARK)
        drawText(String(item.quantity), colX[1] + 4, currentY - 12, 8, fonts.sansRegular, COLOR_DARK)
        drawText(`${item.areaPerUnit} sq.ft/unit`, colX[2], currentY - 12, 7.5, fonts.sansRegular, COLOR_MUTED)
        drawText(`${item.totalArea} sq.ft`, colX[3], currentY - 12, 8, fonts.sansBold, COLOR_DARK)

        const priceText = item.minPrice && item.maxPrice
          ? `${formatINR(item.minPrice)} – ${formatINR(item.maxPrice)}`
          : '—'
        drawText(priceText, colX[4], currentY - 12, 7.5, fonts.sansRegular, COLOR_MUTED)

        totalSqFt += item.totalArea
        totalQty += item.quantity
        currentY -= rowHeight
      })

      currentY -= 12

      // Two Independent Columns: Left (Spatial Summary), Right (Ballpark Quotation)
      const columnGap = 14
      const col1Width = 246
      const col2Width = CONTENT_WIDTH - col1Width - columnGap
      const col1X = MARGIN_LEFT
      const col2X = MARGIN_LEFT + col1Width + columnGap

      const minCost = estimate.estimatedMinPrice || 0
      const maxCost = estimate.estimatedMaxPrice || 0
      const costText = minCost === maxCost ? formatINR(minCost) : `${formatINR(minCost)} – ${formatINR(maxCost)}`
      const cardHeight = 125

      ensureSpace(cardHeight + 40)
      drawText('TOTAL AREA & INTERIOR ESTIMATE', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
      drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
      currentY -= 16

      // Left Column Card (Spatial Summary)
      drawBox(col1X, currentY - cardHeight, col1Width, cardHeight)
      drawText('SPATIAL & SCOPE SUMMARY', col1X + 12, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)

      drawText('Total Configured Rooms:', col1X + 12, currentY - 28, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(`${totalQty} Rooms`, col1X + col1Width - 65, currentY - 28, 7.5, fonts.sansBold, COLOR_DARK)

      drawText('Total Interior Area:', col1X + 12, currentY - 42, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(`${totalSqFt} sq.ft`, col1X + col1Width - 65, currentY - 42, 7.5, fonts.sansBold, COLOR_DARK)

      drawText('Project Scope:', col1X + 12, currentY - 56, 7.5, fonts.sansRegular, COLOR_MUTED)
      const scopeLabel = estimate.projectType ? estimate.projectType.replace(/-/g, ' ') : 'Whole Renovation'
      drawText(scopeLabel.toUpperCase(), col1X + col1Width - 110, currentY - 56, 7, fonts.sansBold, COLOR_DARK)

      drawText('Finish Level Tier:', col1X + 12, currentY - 70, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(`${(estimate.finishLevel || 'standard').toUpperCase()} Finish`, col1X + col1Width - 95, currentY - 70, 7.5, fonts.sansBold, COLOR_DARK)

      const discount = breakdown?.combinationDiscountPercent || 0
      drawText('Consolidation Efficiency:', col1X + 12, currentY - 84, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(discount > 0 ? `${discount}% applied` : 'Standard rates', col1X + col1Width - 85, currentY - 84, 7.5, fonts.sansBold, COLOR_DARK)

      // Right Column Card (Ballpark Quotation)
      drawBox(col2X, currentY - cardHeight, col2Width, cardHeight, rgb(0.985, 0.975, 0.94), COLOR_GOLD, 0.75)
      drawText('BALLPARK INTERIOR QUOTATION', col2X + 14, currentY - 18, 7.5, fonts.sansBold, COLOR_GOLD)
      drawText(costText, col2X + 14, currentY - 38, 13.5, fonts.serifBold, COLOR_HIGHLIGHT)

      drawLine(col2X + 14, currentY - 52, col2X + col2Width - 14, currentY - 52, 0.5, COLOR_GOLD_LIGHT)

      drawBox(col2X + 14, currentY - 76, col2Width - 28, 18, rgb(0.94, 0.97, 0.94), rgb(0.7, 0.85, 0.7), 0.5)
      drawText('✓ Full Interior Design & Joinery Included', col2X + 18, currentY - 70, 7, fonts.sansBold, rgb(0.15, 0.45, 0.15))

      drawText('Bespoke modular joinery, false ceiling & hardware.', col2X + 14, currentY - 92, 7, fonts.sansRegular, COLOR_MUTED)
      drawText('End-to-end design supervision & vendor management.', col2X + 14, currentY - 103, 6.8, fonts.sansRegular, COLOR_MUTED)

      currentY -= cardHeight + 18
    } else {
      // Standard property type (1-4 BHK)
      const columnGap = 14
      const col1Width = 246
      const col2Width = CONTENT_WIDTH - col1Width - columnGap
      const col1X = MARGIN_LEFT
      const col2X = MARGIN_LEFT + col1Width + columnGap

      const minCost = estimate.estimatedMinPrice || 0
      const maxCost = estimate.estimatedMaxPrice || 0
      const costText = minCost === maxCost ? formatINR(minCost) : `${formatINR(minCost)} – ${formatINR(maxCost)}`
      const cardHeight = 125

      ensureSpace(cardHeight + 40)
      drawText('RESIDENTIAL SPECIFICATION & ESTIMATE', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
      drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
      currentY -= 16

      // Left Column Card (Property Specs)
      drawBox(col1X, currentY - cardHeight, col1Width, cardHeight)
      drawText('PROPERTY SPECIFICATIONS', col1X + 12, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)

      drawText('Property Configuration:', col1X + 12, currentY - 32, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(estimate.propertyType || 'Residential Apartment', col1X + 12, currentY - 46, 11, fonts.serifBold, COLOR_DARK)

      drawText('Project Scope:', col1X + 12, currentY - 64, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(estimate.projectType ? estimate.projectType.replace(/-/g, ' ').toUpperCase() : 'WHOLE RENOVATION', col1X + 12, currentY - 76, 8.5, fonts.sansBold, COLOR_DARK)

      drawText('Finish Specification:', col1X + 12, currentY - 92, 7.5, fonts.sansRegular, COLOR_MUTED)
      drawText(`${(estimate.finishLevel || 'standard').toUpperCase()} FINISH TIER`, col1X + 12, currentY - 104, 8.5, fonts.sansBold, COLOR_DARK)

      // Right Column Card (Ballpark Quotation)
      drawBox(col2X, currentY - cardHeight, col2Width, cardHeight, rgb(0.985, 0.975, 0.94), COLOR_GOLD, 0.75)
      drawText('BALLPARK INTERIOR QUOTATION', col2X + 14, currentY - 18, 7.5, fonts.sansBold, COLOR_GOLD)
      drawText(costText, col2X + 14, currentY - 38, 13.5, fonts.serifBold, COLOR_HIGHLIGHT)

      drawLine(col2X + 14, currentY - 52, col2X + col2Width - 14, currentY - 52, 0.5, COLOR_GOLD_LIGHT)

      drawBox(col2X + 14, currentY - 76, col2Width - 28, 18, rgb(0.94, 0.97, 0.94), rgb(0.7, 0.85, 0.7), 0.5)
      drawText('✓ Full Interior Design & Joinery Included', col2X + 18, currentY - 70, 7, fonts.sansBold, rgb(0.15, 0.45, 0.15))

      drawText('Bespoke modular joinery, false ceiling & hardware.', col2X + 14, currentY - 92, 7, fonts.sansRegular, COLOR_MUTED)
      drawText('End-to-end design supervision & vendor management.', col2X + 14, currentY - 103, 6.8, fonts.sansRegular, COLOR_MUTED)

      currentY -= cardHeight + 18
    }

    // Interior Inclusions List
    ensureSpace(95)
    drawText('INTERIOR SCOPE & SPECIFICATION INCLUSIONS', MARGIN_LEFT, currentY, 8.5, fonts.sansBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 14

    const interiorInclusions = [
      'Comprehensive 2D spatial layouts, false ceiling cove plans, and lighting elevations',
      'Bespoke modular woodwork: master wardrobes, modular kitchen cabinetry, and TV consoles',
      'Premium hardware, soft-close Blum/Hettich fittings, and certified architectural veneers/laminates',
      'Integrated electrical conduit coordination, sanitary fit-out alignments, and surface finishes',
      'Dedicated project architect supervision, artisan site coordination, and quality sign-offs',
    ]

    interiorInclusions.forEach((inc) => {
      ensureSpace(14)
      drawText('•', MARGIN_LEFT + 10, currentY - 10, 9, fonts.serifBold, COLOR_GOLD)
      drawText(inc, MARGIN_LEFT + 22, currentY - 10, 8, fonts.sansRegular, COLOR_DARK)
      currentY -= 14
    })

    currentY -= 12
  } else if (serviceType === 'customization-rooms') {
    const calc = breakdown?.customizationRooms
    const items = calc?.selectedRooms || []

    ensureSpace(120)
    drawText('ROOM SPECIFICATION & AREA SCHEDULE', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // Table Header
    const colX = [MARGIN_LEFT, MARGIN_LEFT + 155, MARGIN_LEFT + 205, MARGIN_LEFT + 305, MARGIN_LEFT + 420]
    drawBox(MARGIN_LEFT, currentY - 18, CONTENT_WIDTH, 18, rgb(0.94, 0.92, 0.88), COLOR_BOX_BORDER)
    drawText('ROOM DESCRIPTION', colX[0] + 8, currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
    drawText('QTY', colX[1], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
    drawText('DIMENSIONS / UNIT', colX[2], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
    drawText('CLASSIFICATION', colX[3], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
    drawText('TOTAL AREA', colX[4], currentY - 12, 7.5, fonts.sansBold, COLOR_DARK)
    currentY -= 18

    // Table Rows
    const rowHeight = 18
    items.forEach((item, idx) => {
      ensureSpace(rowHeight + 10)
      const isEven = idx % 2 === 0
      if (isEven) {
        drawBox(MARGIN_LEFT, currentY - rowHeight, CONTENT_WIDTH, rowHeight, rgb(0.99, 0.985, 0.97), rgb(0.92, 0.90, 0.86))
      } else {
        drawLine(MARGIN_LEFT, currentY - rowHeight, MARGIN_LEFT + CONTENT_WIDTH, currentY - rowHeight, 0.3, rgb(0.9, 0.88, 0.84))
      }

      drawText(item.name, colX[0] + 8, currentY - 12, 8, fonts.sansBold, COLOR_DARK)
      drawText(String(item.quantity), colX[1] + 4, currentY - 12, 8, fonts.sansRegular, COLOR_DARK)

      const dimText = item.isCustomDimension && item.customLength && item.customWidth
        ? `${item.customLength}' × ${item.customWidth}' (${item.areaPerUnit} sq.ft)`
        : `${item.areaPerUnit} sq.ft/unit`
      drawText(dimText, colX[2], currentY - 12, 7.5, fonts.sansRegular, COLOR_MUTED)

      const classText = item.isOpenToSky
        ? 'Open to Sky'
        : item.isCovered
        ? 'Covered Verandah'
        : 'Enclosed (100%)'
      drawText(classText, colX[3], currentY - 12, 7.5, fonts.sansRegular, COLOR_MUTED)

      drawText(`${item.totalArea} sq.ft`, colX[4], currentY - 12, 8, fonts.sansBold, COLOR_DARK)
      currentY -= rowHeight
    })

    currentY -= 12

    // =========================================================================
    // TWO INDEPENDENT COLUMNS: LEFT (SPATIAL AREA BREAKDOWN), RIGHT (CUSTOMIZATION COST BOX)
    // =========================================================================
    const columnGap = 14
    const col1Width = 246
    const col2Width = CONTENT_WIDTH - col1Width - columnGap // 235.2
    const col1X = MARGIN_LEFT
    const col2X = MARGIN_LEFT + col1Width + columnGap

    const builtUpSqFt = calc?.estimatedBuiltUpArea || estimate.exteriorTotalArea || 0
    const minCost = calc?.minCustomizationCost || estimate.estimatedMinPrice || 0
    const maxCost = calc?.maxCustomizationCost || estimate.estimatedMaxPrice || 0

    const cardHeight = 125

    ensureSpace(cardHeight + 40)
    drawText('TOTAL BUILT-UP AREA & CUSTOMIZATION QUOTATION', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // Left Column Card (Spatial Area Breakdown)
    drawBox(col1X, currentY - cardHeight, col1Width, cardHeight)
    drawText('SPATIAL AREA BREAKDOWN', col1X + 12, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)

    drawText('Net Room Area:', col1X + 12, currentY - 28, 7.5, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.netRoomArea || 0} sq.ft`, col1X + col1Width - 65, currentY - 28, 7.5, fonts.sansBold, COLOR_DARK)

    drawText('Enclosed Structural Area:', col1X + 12, currentY - 42, 7.5, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.enclosedArea || 0} sq.ft`, col1X + col1Width - 65, currentY - 42, 7.5, fonts.sansBold, COLOR_DARK)

    drawText('Covered Verandah / Porch:', col1X + 12, currentY - 56, 7.5, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.coveredArea || 0} sq.ft`, col1X + col1Width - 65, currentY - 56, 7.5, fonts.sansBold, COLOR_DARK)

    drawText('Open to Sky (Courtyard):', col1X + 12, currentY - 70, 7.5, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.openToSkyArea || 0} sq.ft`, col1X + col1Width - 65, currentY - 70, 7.5, fonts.sansBold, COLOR_DARK)

    drawText(`Wall Allowance (+${calc?.allowancePercent || 20}%):`, col1X + 12, currentY - 84, 7.5, fonts.sansRegular, COLOR_MUTED)
    drawText(`+${calc?.wallCirculationAllowanceArea || 0} sq.ft`, col1X + col1Width - 65, currentY - 84, 7.5, fonts.sansBold, COLOR_DARK)

    drawLine(col1X + 12, currentY - 94, col1X + col1Width - 12, currentY - 94, 0.5, COLOR_BOX_BORDER)

    drawText('ESTIMATED BUILT-UP AREA', col1X + 12, currentY - 106, 7, fonts.sansBold, COLOR_GOLD)
    drawText(`${builtUpSqFt.toLocaleString('en-IN')} sq.ft`, col1X + 12, currentY - 118, 12, fonts.serifBold, COLOR_DARK)

    // Right Column Card (Estimated Customization Cost)
    drawBox(col2X, currentY - cardHeight, col2Width, cardHeight, rgb(0.985, 0.975, 0.94), COLOR_GOLD, 0.75)
    drawText('ESTIMATED CUSTOMIZATION COST', col2X + 14, currentY - 16, 7.5, fonts.sansBold, COLOR_GOLD)

    if (minCost > 0 && maxCost > 0) {
      drawText(
        `${formatINR(minCost)} – ${formatINR(maxCost)}`,
        col2X + 14,
        currentY - 36,
        13,
        fonts.serifBold,
        COLOR_HIGHLIGHT
      )

      // Divider line
      drawLine(col2X + 14, currentY - 48, col2X + col2Width - 14, currentY - 48, 0.5, COLOR_GOLD_LIGHT)

      drawText('APPLICABLE CUSTOMIZATION RATE', col2X + 14, currentY - 60, 7, fonts.sansBold, COLOR_GOLD)
      const rateStr = calc?.minRate && calc?.maxRate
        ? `${formatINR(calc.minRate)} – ${formatINR(calc.maxRate)} / sq.ft`
        : 'Configured Tier Rates'
      drawText(rateStr, col2X + 14, currentY - 74, 9.5, fonts.sansBold, COLOR_DARK)

      drawText(`Package Tier: ${packageTier} Specification`, col2X + 14, currentY - 90, 7.5, fonts.sansBold, COLOR_DARK)
      drawText('Computed on total built-up area of residential spaces.', col2X + 14, currentY - 103, 6.8, fonts.sansRegular, COLOR_MUTED)
      drawText('Includes detailed space planning & allowance sizing.', col2X + 14, currentY - 114, 6.8, fonts.sansRegular, COLOR_MUTED)
    } else {
      drawText('Area Calculated Successfully', col2X + 14, currentY - 36, 11, fonts.serifBold, COLOR_DARK)
      drawText('Quotation range pending configuration.', col2X + 14, currentY - 56, 7.5, fonts.sansRegular, COLOR_MUTED)
    }

    currentY -= cardHeight + 16
  } else if (serviceType === 'construction-cost') {
    const calc = breakdown?.constructionCost
    ensureSpace(200)

    drawText('CONSTRUCTION QUOTATION & PACKAGE BREAKDOWN', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // =========================================================================
    // TWO INDEPENDENT COLUMNS: LEFT (SCOPE & RATES), RIGHT (QUOTATION BOX)
    // Both columns have distinct boundaries, zero overlap, and dynamic wrapping
    // =========================================================================
    const columnGap = 14
    const col1Width = 246
    const col2Width = CONTENT_WIDTH - col1Width - columnGap // 235.2
    const col1X = MARGIN_LEFT
    const col2X = MARGIN_LEFT + col1Width + columnGap

    const constrSqFt = calc?.totalSquareFootage || estimate.exteriorTotalArea || 0
    const minQuote = calc?.minQuotation || estimate.estimatedMinPrice || 0
    const maxQuote = calc?.maxQuotation || estimate.estimatedMaxPrice || 0

    // Description text for Left Column
    const inclusionDesc = `Includes full structural works, material specifications, and architectural finishes according to ${packageTier} tier standards.`
    const descLines = wrapText(inclusionDesc, col1Width - 28, 7.2, fonts.sansRegular)
    const descHeight = descLines.length * 9.5

    // Height of both cards synchronized
    const cardHeight = Math.max(120, 95 + descHeight)

    // Draw Left Column Card (Scope & Rates)
    drawBox(col1X, currentY - cardHeight, col1Width, cardHeight)
    drawText('TOTAL RESIDENTIAL AREA', col1X + 14, currentY - 16, 7.5, fonts.sansBold, COLOR_GOLD)
    drawText(`${constrSqFt.toLocaleString('en-IN')} sq.ft`, col1X + 14, currentY - 34, 14, fonts.serifBold, COLOR_DARK)

    drawText('APPLICABLE CONSTRUCTION RATE', col1X + 14, currentY - 54, 7.5, fonts.sansBold, COLOR_GOLD)
    drawText(`${formatINR(calc?.minRate || 0)} – ${formatINR(calc?.maxRate || 0)} / sq.ft`, col1X + 14, currentY - 70, 11, fonts.sansBold, COLOR_DARK)

    // Render wrapped description cleanly inside Left Column
    let descY = currentY - 86
    for (const line of descLines) {
      drawText(line, col1X + 14, descY, 7.2, fonts.sansRegular, COLOR_MUTED)
      descY -= 9.5
    }

    // Draw Right Column Card (Estimated Total Quotation)
    drawBox(col2X, currentY - cardHeight, col2Width, cardHeight, rgb(0.985, 0.975, 0.94), COLOR_GOLD, 0.75)
    drawText('ESTIMATED TOTAL QUOTATION', col2X + 14, currentY - 18, 7.5, fonts.sansBold, COLOR_GOLD)
    drawText(
      `${formatINR(minQuote)} – ${formatINR(maxQuote)}`,
      col2X + 14,
      currentY - 38,
      13,
      fonts.serifBold,
      COLOR_HIGHLIGHT
    )

    // Divider line inside quotation box
    drawLine(col2X + 14, currentY - 52, col2X + col2Width - 14, currentY - 52, 0.5, COLOR_GOLD_LIGHT)

    // Highlight: Full Architectural Design Included
    drawBox(col2X + 14, currentY - 76, col2Width - 28, 18, rgb(0.94, 0.97, 0.94), rgb(0.7, 0.85, 0.7), 0.5)
    drawText('✓ Full Architectural Design Included', col2X + 20, currentY - 70, 7.5, fonts.sansBold, rgb(0.15, 0.45, 0.15))

    drawText('No separate architectural consultancy fee charged.', col2X + 14, currentY - 92, 7, fonts.sansRegular, COLOR_MUTED)
    drawText('Complete end-to-end turnkey project execution.', col2X + 14, currentY - 103, 6.8, fonts.sansRegular, COLOR_MUTED)

    currentY -= cardHeight + 18

    // Inclusions List
    ensureSpace(95)
    drawText('SCOPE & PACKAGE INCLUSIONS', MARGIN_LEFT, currentY, 8.5, fonts.sansBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 14

    const inclusions = [
      'Comprehensive architectural blueprinting and structural engineering layout',
      'Foundation, columns, slab RCC framing as per certified structural standards',
      'Premium brickwork/blockwork, plastering, and weather-proof exterior masonry',
      'Electrical, plumbing conduits, and internal pipeline terminations',
      'Complete turnkey project supervision and site management',
    ]

    inclusions.forEach((inc) => {
      ensureSpace(14)
      drawText('•', MARGIN_LEFT + 10, currentY - 10, 9, fonts.serifBold, COLOR_GOLD)
      drawText(inc, MARGIN_LEFT + 22, currentY - 10, 8, fonts.sansRegular, COLOR_DARK)
      currentY -= 14
    })

    currentY -= 12
  } else if (serviceType === 'design-cost') {
    const calc = breakdown?.designCost
    ensureSpace(200)

    drawText('ARCHITECTURAL DESIGN SERVICES SPECIFICATION', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // =========================================================================
    // TWO INDEPENDENT COLUMNS: LEFT (SCOPE & RATES), RIGHT (DESIGN FEE BOX)
    // =========================================================================
    const columnGap = 14
    const col1Width = 246
    const col2Width = CONTENT_WIDTH - col1Width - columnGap // 235.2
    const col1X = MARGIN_LEFT
    const col2X = MARGIN_LEFT + col1Width + columnGap

    const minFee = calc?.minDesignFee || estimate.estimatedMinPrice || 0
    const maxFee = calc?.maxDesignFee || estimate.estimatedMaxPrice || 0
    const feeText = minFee === maxFee
      ? formatINR(minFee)
      : `${formatINR(minFee)} – ${formatINR(maxFee)}`

    const rateText = calc?.minRate === calc?.maxRate
      ? `${formatINR(calc?.minRate || 50)} / sq.ft`
      : `${formatINR(calc?.minRate || 50)} – ${formatINR(calc?.maxRate || 100)} / sq.ft`

    // Description text for Left Column
    const designDesc = `Pure design consultancy covering 3D visualisations, elevation studies, and municipal submission drawings.`
    const descLines = wrapText(designDesc, col1Width - 28, 7.2, fonts.sansRegular)
    const descHeight = descLines.length * 9.5

    const cardHeight = Math.max(120, 95 + descHeight)

    const projectArea = calc?.totalSquareFootage || calc?.assignedArea || estimate.exteriorTotalArea || 0
    const selectedPackageLabel = calc?.packageName || `${packageTier} Design`

    // Left Column Card (Customer Project Area & Rate)
    drawBox(col1X, currentY - cardHeight, col1Width, cardHeight)
    drawText('PROJECT RESIDENTIAL AREA', col1X + 14, currentY - 16, 7.5, fonts.sansBold, COLOR_GOLD)
    drawText(
      projectArea > 0 ? `${projectArea.toLocaleString('en-IN')} sq.ft` : 'Project Area',
      col1X + 14,
      currentY - 34,
      14,
      fonts.serifBold,
      COLOR_DARK
    )

    drawText('APPLICABLE DESIGN CONSULTANCY RATE', col1X + 14, currentY - 54, 7.5, fonts.sansBold, COLOR_GOLD)
    drawText(rateText, col1X + 14, currentY - 70, 11, fonts.sansBold, COLOR_DARK)

    let descY = currentY - 86
    for (const line of descLines) {
      drawText(line, col1X + 14, descY, 7.2, fonts.sansRegular, COLOR_MUTED)
      descY -= 9.5
    }

    // Right Column Card (Design Fee)
    drawBox(col2X, currentY - cardHeight, col2Width, cardHeight, rgb(0.985, 0.975, 0.94), COLOR_GOLD, 0.75)
    drawText('ESTIMATED DESIGN FEE', col2X + 14, currentY - 18, 7.5, fonts.sansBold, COLOR_GOLD)
    drawText(feeText, col2X + 14, currentY - 38, 14, fonts.serifBold, COLOR_HIGHLIGHT)

    // Divider line inside quotation box
    drawLine(col2X + 14, currentY - 52, col2X + col2Width - 14, currentY - 52, 0.5, COLOR_GOLD_LIGHT)

    drawText(`Package: ${selectedPackageLabel}`, col2X + 14, currentY - 70, 7.5, fonts.sansBold, COLOR_DARK)
    drawText('Consultancy fee computed on entered project square footage.', col2X + 14, currentY - 84, 7, fonts.sansRegular, COLOR_MUTED)
    drawText('Comprehensive architectural and MEP documentation.', col2X + 14, currentY - 95, 6.8, fonts.sansRegular, COLOR_MUTED)

    currentY -= cardHeight + 18

    // Deliverables List
    ensureSpace(95)
    drawText('PACKAGE DELIVERABLES & DRAWINGS', MARGIN_LEFT, currentY, 8.5, fonts.sansBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 14

    const deliverables = calc?.deliverables && calc.deliverables.length > 0
      ? calc.deliverables
      : [
          '3D Architectural Renders & Elevation Visualisations',
          '2D Architectural Working & Permitting Plans',
          'Detailed Plumbing & Electrical Schematic Layouts',
          'Structural Concept & Material Specification Schedules',
        ]

    deliverables.forEach((item) => {
      ensureSpace(14)
      drawText('•', MARGIN_LEFT + 10, currentY - 10, 9, fonts.serifBold, COLOR_GOLD)
      drawText(item, MARGIN_LEFT + 22, currentY - 10, 8, fonts.sansRegular, COLOR_DARK)
      currentY -= 14
    })

    currentY -= 12
  }

  // ========================================================
  // 4. CLOSING DISCLAIMER NOTE (Properly Wrapped & Bounded)
  // ========================================================
  const disclaimerText =
    'This is an indicative architectural estimate. The final quotation may vary based on site conditions, detailed requirements, material selections and final project specifications.'

  // Available text width inside disclaimer box (box width minus 24pt horizontal padding)
  const disclaimerTextWidth = CONTENT_WIDTH - 24
  const disclaimerLines = wrapText(disclaimerText, disclaimerTextWidth, 7.5, fonts.sansRegular)

  const disclaimerLineHeight = 10.5
  const disclaimerBoxHeight = Math.max(46, 22 + disclaimerLines.length * disclaimerLineHeight)

  ensureSpace(disclaimerBoxHeight + 10)
  drawBox(MARGIN_LEFT, currentY - disclaimerBoxHeight, CONTENT_WIDTH, disclaimerBoxHeight, rgb(0.985, 0.98, 0.96), COLOR_GOLD_LIGHT, 0.5)

  drawText('IMPORTANT NOTE & ESTIMATE DISCLAIMER', MARGIN_LEFT + 12, currentY - 13, 7, fonts.sansBold, COLOR_GOLD)

  let textY = currentY - 26
  for (const line of disclaimerLines) {
    drawText(line, MARGIN_LEFT + 12, textY, 7.5, fonts.sansRegular, COLOR_MUTED)
    textY -= disclaimerLineHeight
  }

  // Serialize and return the modified PDF
  return await outDoc.save()
}
