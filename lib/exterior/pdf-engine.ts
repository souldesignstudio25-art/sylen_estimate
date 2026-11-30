import fs from 'fs'
import path from 'path'
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib'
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
const CONTENT_TOP = 635 // Starts cleanly below the gold horizontal divider (divider is around y=665)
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

export async function generateEstimatePdfBuffer(estimate: EstimateRecord): Promise<Uint8Array> {
  // 1. Load the exact BEIGE.pdf template
  const templatePath = path.join(process.cwd(), 'public/templates/BEIGE.pdf')
  if (!fs.existsSync(templatePath)) {
    throw new Error('Official template BEIGE.pdf not found in public/templates/')
  }

  const templateBytes = fs.readFileSync(templatePath)
  const templateDoc = await PDFDocument.load(templateBytes)

  // 2. Create the output document
  const outDoc = await PDFDocument.create()
  const fonts = await loadFonts(outDoc)

  // Copy template pages into output document
  // The template contains 2 pages with identical letterhead.
  const [templatePage1, templatePage2] = await outDoc.copyPages(templateDoc, [0, 1])

  // Start with page 1
  let currentPage: PDFPage = outDoc.addPage(templatePage1)
  let currentY = CONTENT_TOP
  let pageNumber = 1

  function ensureSpace(neededHeight: number): PDFPage {
    if (currentY - neededHeight < CONTENT_BOTTOM) {
      // Add page 2 (or a fresh copy of page 2 if needing 3+ pages)
      pageNumber++
      const newPage = outDoc.addPage(templatePage2)
      currentPage = newPage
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
    borderColor = COLOR_BOX_BORDER
  ) {
    currentPage.drawRectangle({
      x,
      y,
      width,
      height,
      color: bgColor,
      borderColor,
      borderWidth: 0.5,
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

  // Title: ESTIMATE OF RESIDENTIAL ARCHITECTURE
  drawText('PROJECT ESTIMATE', MARGIN_LEFT, currentY, 15, fonts.serifBold, COLOR_GOLD)
  currentY -= 6

  // Subtitle / Eyebrow
  drawText(
    'EXTERIOR ARCHITECTURAL SPECIFICATION & BALLPARK PROPOSAL',
    MARGIN_LEFT,
    currentY - 10,
    7.5,
    fonts.sansBold,
    COLOR_MUTED
  )
  currentY -= 24

  // Customer & Estimate Metadata Card
  const metaBoxHeight = 52
  drawBox(MARGIN_LEFT, currentY - metaBoxHeight, CONTENT_WIDTH, metaBoxHeight)

  // Left Column: Client Details
  drawText('CLIENT DETAILS', MARGIN_LEFT + 12, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)
  drawText(estimate.fullName || 'Valued Client', MARGIN_LEFT + 12, currentY - 28, 10, fonts.serifBold, COLOR_DARK)
  drawText(`Contact: ${estimate.mobileNumber || 'N/A'}${estimate.email ? '  |  ' + estimate.email : ''}`, MARGIN_LEFT + 12, currentY - 42, 8, fonts.sansRegular, COLOR_MUTED)

  // Right Column: Reference & Date
  drawText('ESTIMATE REFERENCE', MARGIN_LEFT + 320, currentY - 14, 7.5, fonts.sansBold, COLOR_GOLD)
  drawText(estimate.estimateId, MARGIN_LEFT + 320, currentY - 28, 9.5, fonts.sansBold, COLOR_DARK)
  drawText(`Date: ${formattedDate}`, MARGIN_LEFT + 320, currentY - 42, 8, fonts.sansRegular, COLOR_MUTED)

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
    'standard'
  ).toUpperCase()

  const serviceBannerHeight = 36
  drawBox(MARGIN_LEFT, currentY - serviceBannerHeight, CONTENT_WIDTH, serviceBannerHeight, rgb(0.98, 0.97, 0.95), COLOR_GOLD)

  drawText(serviceNameMap[serviceType] || 'EXTERIOR SERVICE', MARGIN_LEFT + 12, currentY - 14, 8.5, fonts.sansBold, COLOR_DARK)
  drawText(serviceSubtitleMap[serviceType] || '', MARGIN_LEFT + 12, currentY - 26, 7.5, fonts.sansRegular, COLOR_MUTED)

  // Package Badge on the right
  const tierBadgeWidth = 95
  const tierBadgeX = MARGIN_LEFT + CONTENT_WIDTH - tierBadgeWidth - 8
  drawBox(tierBadgeX, currentY - 28, tierBadgeWidth, 20, COLOR_DARK, COLOR_DARK)
  drawText(`${packageTier} PACKAGE`, tierBadgeX + 10, currentY - 21, 7.5, fonts.sansBold, rgb(1, 1, 1))

  currentY -= serviceBannerHeight + 16

  // ========================================================
  // 3. SERVICE-SPECIFIC CONTENT BREAKDOWN
  // ========================================================
  const breakdown = estimate.calculationBreakdown

  if (serviceType === 'customization-rooms') {
    const calc = breakdown?.customizationRooms
    const items = calc?.selectedRooms || []

    ensureSpace(120)
    drawText('ROOM SPECIFICATION & AREA SCHEDULE', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // Table Header
    const colX = [MARGIN_LEFT, MARGIN_LEFT + 155, MARGIN_LEFT + 205, MARGIN_LEFT + 305, MARGIN_LEFT + 430]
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

    // Area Calculation Summary Card
    ensureSpace(110)
    drawText('TOTAL BUILT-UP AREA CALCULATION', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 14

    const summaryBoxHeight = 85
    drawBox(MARGIN_LEFT, currentY - summaryBoxHeight, CONTENT_WIDTH, summaryBoxHeight)

    // Left side items
    drawText(`Net Room Area:`, MARGIN_LEFT + 12, currentY - 16, 8, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.netRoomArea || 0} sq.ft`, MARGIN_LEFT + 150, currentY - 16, 8.5, fonts.sansBold, COLOR_DARK)

    drawText(`Enclosed Structural Area:`, MARGIN_LEFT + 12, currentY - 32, 8, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.enclosedArea || 0} sq.ft`, MARGIN_LEFT + 150, currentY - 32, 8, fonts.sansRegular, COLOR_DARK)

    drawText(`Covered Verandah / Porch:`, MARGIN_LEFT + 12, currentY - 48, 8, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.coveredArea || 0} sq.ft`, MARGIN_LEFT + 150, currentY - 48, 8, fonts.sansRegular, COLOR_DARK)

    drawText(`Open to Sky (Courtyard/Patio):`, MARGIN_LEFT + 12, currentY - 64, 8, fonts.sansRegular, COLOR_MUTED)
    drawText(`${calc?.openToSkyArea || 0} sq.ft`, MARGIN_LEFT + 150, currentY - 64, 8, fonts.sansRegular, COLOR_DARK)

    // Right side highlights
    drawLine(MARGIN_LEFT + 250, currentY - 8, MARGIN_LEFT + 250, currentY - summaryBoxHeight + 8, 0.5, COLOR_BOX_BORDER)

    drawText(`Wall & Circulation Allowance:`, MARGIN_LEFT + 265, currentY - 20, 8, fonts.sansRegular, COLOR_MUTED)
    drawText(`+${calc?.wallCirculationAllowanceArea || 0} sq.ft (${calc?.allowancePercent || 20}%)`, MARGIN_LEFT + 265, currentY - 34, 9, fonts.sansBold, COLOR_DARK)

    drawText(`TOTAL ESTIMATED BUILT-UP AREA:`, MARGIN_LEFT + 265, currentY - 54, 8, fonts.sansBold, COLOR_GOLD)
    drawText(`${calc?.estimatedBuiltUpArea || 0} sq.ft`, MARGIN_LEFT + 265, currentY - 72, 14, fonts.serifBold, COLOR_HIGHLIGHT)

    currentY -= summaryBoxHeight + 16
  } else if (serviceType === 'construction-cost') {
    const calc = breakdown?.constructionCost
    ensureSpace(180)

    drawText('CONSTRUCTION QUOTATION & PACKAGE BREAKDOWN', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // Construction Summary Card
    const cardHeight = 110
    drawBox(MARGIN_LEFT, currentY - cardHeight, CONTENT_WIDTH, cardHeight)

    drawText('TOTAL RESIDENTIAL AREA', MARGIN_LEFT + 16, currentY - 18, 8, fonts.sansBold, COLOR_GOLD)
    const constrSqFt = calc?.totalSquareFootage || estimate.exteriorTotalArea || 0
    drawText(`${constrSqFt.toLocaleString('en-IN')} sq.ft`, MARGIN_LEFT + 16, currentY - 36, 15, fonts.serifBold, COLOR_DARK)

    drawText('APPLICABLE CONSTRUCTION RATE RANGE', MARGIN_LEFT + 16, currentY - 60, 8, fonts.sansBold, COLOR_GOLD)
    drawText(`${formatINR(calc?.minRate || 0)} – ${formatINR(calc?.maxRate || 0)} per sq.ft`, MARGIN_LEFT + 16, currentY - 78, 12, fonts.sansBold, COLOR_DARK)
    drawText(`Includes full structural works, material specifications, and finishes according to ${packageTier} tier.`, MARGIN_LEFT + 16, currentY - 94, 7.5, fonts.sansRegular, COLOR_MUTED)

    // Quotation Card (Right side)
    const quoteBoxX = MARGIN_LEFT + 270
    const quoteBoxWidth = CONTENT_WIDTH - 270 - 12
    drawBox(quoteBoxX, currentY - cardHeight + 10, quoteBoxWidth, cardHeight - 20, rgb(0.98, 0.97, 0.94), COLOR_GOLD)
    drawText('ESTIMATED TOTAL QUOTATION', quoteBoxX + 12, currentY - 28, 8, fonts.sansBold, COLOR_GOLD)
    const minQuote = calc?.minQuotation || estimate.estimatedMinPrice || 0
    const maxQuote = calc?.maxQuotation || estimate.estimatedMaxPrice || 0
    drawText(
      `${formatINR(minQuote)} – ${formatINR(maxQuote)}`,
      quoteBoxX + 12,
      currentY - 50,
      13,
      fonts.serifBold,
      COLOR_HIGHLIGHT
    )
    drawText('Full Architectural Design Included', quoteBoxX + 12, currentY - 70, 7.5, fonts.sansBold, rgb(0.2, 0.5, 0.2))
    drawText('No separate architectural design fee charged.', quoteBoxX + 12, currentY - 82, 7, fonts.sansRegular, COLOR_MUTED)

    currentY -= cardHeight + 18

    // Inclusions List
    ensureSpace(80)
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
    ensureSpace(180)

    drawText('ARCHITECTURAL DESIGN SERVICES SPECIFICATION', MARGIN_LEFT, currentY, 9.5, fonts.serifBold, COLOR_GOLD)
    drawLine(MARGIN_LEFT, currentY - 4, MARGIN_LEFT + CONTENT_WIDTH, currentY - 4, 0.5, COLOR_GOLD_LIGHT)
    currentY -= 16

    // Design Fee Summary Card
    const cardHeight = 110
    drawBox(MARGIN_LEFT, currentY - cardHeight, CONTENT_WIDTH, cardHeight)

    drawText('ASSIGNED RESIDENTIAL AREA', MARGIN_LEFT + 16, currentY - 18, 8, fonts.sansBold, COLOR_GOLD)
    drawText(
      calc?.assignedArea ? `${calc.assignedArea.toLocaleString('en-IN')} sq.ft` : 'Administrator Assigned Area',
      MARGIN_LEFT + 16,
      currentY - 36,
      14,
      fonts.serifBold,
      COLOR_DARK
    )

    drawText('APPLICABLE DESIGN CONSULTANCY RATE', MARGIN_LEFT + 16, currentY - 60, 8, fonts.sansBold, COLOR_GOLD)
    const rateText = calc?.minRate === calc?.maxRate
      ? `${formatINR(calc?.minRate || 50)} / sq.ft`
      : `${formatINR(calc?.minRate || 50)} – ${formatINR(calc?.maxRate || 100)} / sq.ft`
    drawText(rateText, MARGIN_LEFT + 16, currentY - 78, 12, fonts.sansBold, COLOR_DARK)
    drawText('Pure design services consultancy with complete drawings and renders.', MARGIN_LEFT + 16, currentY - 94, 7.5, fonts.sansRegular, COLOR_MUTED)

    // Quotation Card (Right side)
    const quoteBoxX = MARGIN_LEFT + 270
    const quoteBoxWidth = CONTENT_WIDTH - 270 - 12
    drawBox(quoteBoxX, currentY - cardHeight + 10, quoteBoxWidth, cardHeight - 20, rgb(0.98, 0.97, 0.94), COLOR_GOLD)
    drawText('ESTIMATED DESIGN FEE', quoteBoxX + 12, currentY - 28, 8, fonts.sansBold, COLOR_GOLD)
    const minFee = calc?.minDesignFee || estimate.estimatedMinPrice || 0
    const maxFee = calc?.maxDesignFee || estimate.estimatedMaxPrice || 0
    const feeText = minFee === maxFee
      ? formatINR(minFee)
      : `${formatINR(minFee)} – ${formatINR(maxFee)}`
    drawText(feeText, quoteBoxX + 12, currentY - 50, 14, fonts.serifBold, COLOR_HIGHLIGHT)
    drawText(`Tier: ${packageTier} Design`, quoteBoxX + 12, currentY - 70, 7.5, fonts.sansBold, COLOR_MUTED)
    drawText('Consultancy fee based on assigned sq.ft.', quoteBoxX + 12, currentY - 82, 7, fonts.sansRegular, COLOR_MUTED)

    currentY -= cardHeight + 18

    // Deliverables List
    ensureSpace(90)
    drawText('PACKAGE DELIVERABLES', MARGIN_LEFT, currentY, 8.5, fonts.sansBold, COLOR_GOLD)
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
  // 4. CLOSING DISCLAIMER NOTE (Mandatory)
  // ========================================================
  ensureSpace(48)
  const disclaimerHeight = 36
  drawBox(MARGIN_LEFT, currentY - disclaimerHeight, CONTENT_WIDTH, disclaimerHeight, rgb(0.985, 0.98, 0.96), COLOR_GOLD_LIGHT)

  drawText('IMPORTANT NOTE & ESTIMATE DISCLAIMER', MARGIN_LEFT + 10, currentY - 12, 7, fonts.sansBold, COLOR_GOLD)
  const disclaimerText =
    'This is an indicative architectural estimate. The final quotation may vary based on site conditions, detailed requirements, material selections and final project specifications.'
  drawText(disclaimerText, MARGIN_LEFT + 10, currentY - 24, 7.5, fonts.serifRegular, COLOR_MUTED)

  // Serialize and return the modified PDF
  return await outDoc.save()
}
