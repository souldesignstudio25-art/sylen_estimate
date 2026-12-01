import type { EstimateRecord, SelectedRoomItem } from '@/types'

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '₹0'
  return '₹' + amount.toLocaleString('en-IN')
}

export function generateEstimatePdfHtml(estimate: EstimateRecord): string {
  const isCustomization = estimate.exteriorService === 'customization-rooms'
  const isConstruction = estimate.exteriorService === 'construction-cost'
  const isDesign = estimate.exteriorService === 'design-cost'

  const breakdown = estimate.calculationBreakdown
  const roomsCalc = breakdown?.customizationRooms
  const constructionCalc = breakdown?.constructionCost
  const designCalc = breakdown?.designCost

  const formattedDate = new Date(estimate.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>SYLEN DESIGNS - Estimate ${estimate.estimateId}</title>
  <style>
    @page {
      size: A4;
      margin: 15mm 15mm 20mm 15mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1a1a1a;
      background: #ffffff;
      font-size: 11pt;
      line-height: 1.5;
      padding: 20px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #736046;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .logo-box h1 {
      font-size: 20pt;
      font-weight: 800;
      letter-spacing: 0.15em;
      color: #1a1a1a;
      text-transform: uppercase;
    }
    .logo-box h1 span {
      font-weight: 300;
      color: #736046;
    }
    .logo-box p {
      font-size: 8.5pt;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      margin-top: 4px;
    }
    .meta-box {
      text-align: right;
      font-size: 9pt;
      color: #444;
    }
    .meta-box .ref-id {
      font-family: monospace;
      font-weight: 700;
      color: #736046;
      font-size: 10pt;
      margin-bottom: 4px;
    }
    .client-card {
      background: #fbfaf8;
      border: 1px solid #ebe6df;
      border-radius: 8px;
      padding: 16px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
    }
    .client-info h3 {
      font-size: 10pt;
      color: #736046;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 6px;
    }
    .client-info p {
      font-size: 10.5pt;
      color: #222;
      font-weight: 500;
    }
    .service-badge {
      text-align: right;
    }
    .badge-pill {
      display: inline-block;
      background: #736046;
      color: #ffffff;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .package-tag {
      font-size: 9pt;
      color: #666;
      margin-top: 4px;
      font-weight: 600;
    }
    .section-title {
      font-size: 11pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #222;
      margin-bottom: 12px;
      border-left: 3px solid #736046;
      padding-left: 8px;
    }
    .hero-summary {
      background: #1f231d;
      color: #ffffff;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .hero-summary .label {
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #d1b894;
    }
    .hero-summary .value {
      font-size: 22pt;
      font-weight: 300;
      margin-top: 4px;
      color: #ffffff;
    }
    .hero-summary .sub {
      font-size: 9pt;
      color: #aaa;
      margin-top: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
      font-size: 9.5pt;
    }
    th {
      background: #f4f1ea;
      color: #333;
      text-transform: uppercase;
      font-size: 8pt;
      letter-spacing: 0.05em;
      text-align: left;
      padding: 8px 12px;
      border-bottom: 1px solid #dcd7cb;
    }
    td {
      padding: 8px 12px;
      border-bottom: 1px solid #eee;
      color: #333;
    }
    tr:nth-child(even) td {
      background: #faf9f6;
    }
    .text-right {
      text-align: right;
    }
    .text-center {
      text-align: center;
    }
    .grid-metrics {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 24px;
    }
    .metric-card {
      background: #fbfaf8;
      border: 1px solid #eee;
      border-radius: 6px;
      padding: 12px;
    }
    .metric-card .m-label {
      font-size: 8pt;
      color: #666;
      text-transform: uppercase;
    }
    .metric-card .m-val {
      font-size: 13pt;
      font-weight: 600;
      color: #222;
      margin-top: 2px;
    }
    .deliverables-box {
      background: #fbfaf8;
      border: 1px solid #eee;
      border-radius: 6px;
      padding: 16px;
      margin-bottom: 24px;
    }
    .deliverables-box ul {
      list-style-type: none;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 8px;
    }
    .deliverables-box li {
      font-size: 9pt;
      color: #333;
      position: relative;
      padding-left: 16px;
    }
    .deliverables-box li::before {
      content: "✓";
      color: #736046;
      position: absolute;
      left: 0;
      font-weight: bold;
    }
    .disclaimer {
      font-size: 8pt;
      color: #777;
      line-height: 1.4;
      border-top: 1px solid #eee;
      padding-top: 12px;
      margin-top: 30px;
    }
    .footer {
      margin-top: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8pt;
      color: #888;
    }
    @media print {
      body {
        padding: 0;
      }
      .no-print {
        display: none !important;
      }
    }
    .print-bar {
      background: #1f231d;
      color: #fff;
      padding: 10px 16px;
      border-radius: 6px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .print-btn {
      background: #d1b894;
      color: #1a1a1a;
      border: none;
      padding: 6px 14px;
      font-size: 9pt;
      font-weight: bold;
      border-radius: 4px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="print-bar no-print">
    <span>SYLEN DESIGNS Estimate Document — Ready for Printing or PDF Export</span>
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="header">
    <div class="logo-box">
      <h1>SYLEN<span>DESIGNS</span></h1>
      <p>Architecture & Spatial Practice • Kerala, India</p>
    </div>
    <div class="meta-box">
      <div class="ref-id">${estimate.estimateId}</div>
      <div>Date: ${formattedDate}</div>
      <div>Status: Verified Enquiry</div>
    </div>
  </div>

  <div class="client-card">
    <div class="client-info">
      <h3>Client Information</h3>
      <p>${estimate.fullName}</p>
      <p style="font-size: 9pt; color: #555; font-weight: normal; margin-top: 2px;">
        ${estimate.e164PhoneNumber || estimate.mobileNumber} ${estimate.email ? `• ${estimate.email}` : ''}
      </p>
    </div>
    <div class="service-badge">
      <div class="badge-pill">
        ${
          isCustomization
            ? 'Customization Rooms'
            : isConstruction
            ? 'Construction Cost'
            : isDesign
            ? 'Design Cost'
            : 'Exterior Architecture'
        }
      </div>
      <div class="package-tag">
        Package: ${(estimate.exteriorPackageTier || estimate.finishLevel || 'Standard').toUpperCase()}
      </div>
    </div>
  </div>

  ${
    isCustomization && roomsCalc
      ? `
    <div class="hero-summary">
      <div>
        <div class="label">Estimated Total Built-up Area</div>
        <div class="value">${roomsCalc.estimatedBuiltUpArea} sq.ft</div>
        <div class="sub">${roomsCalc.totalRoomsCount} configured spaces with ${roomsCalc.allowancePercent}% wall & circulation allowance</div>
      </div>
      <div style="text-align: right;">
        <span style="font-size: 11pt; color: #d1b894; font-weight: 500;">Approx. Planning Estimate</span>
      </div>
    </div>

    <div class="grid-metrics">
      <div class="metric-card">
        <div class="m-label">Net Room Area</div>
        <div class="m-val">${roomsCalc.netRoomArea} sq.ft</div>
      </div>
      <div class="metric-card">
        <div class="m-label">Enclosed Area</div>
        <div class="m-val">${roomsCalc.enclosedArea} sq.ft</div>
      </div>
      <div class="metric-card">
        <div class="m-label">Covered / Porch</div>
        <div class="m-val">${roomsCalc.coveredArea} sq.ft</div>
      </div>
      <div class="metric-card">
        <div class="m-label">Open to Sky</div>
        <div class="m-val">${roomsCalc.openToSkyArea} sq.ft</div>
      </div>
    </div>

    <div class="section-title">Configured Room Breakdown</div>
    <table>
      <thead>
        <tr>
          <th>Room Type</th>
          <th class="text-center">Qty</th>
          <th>Dimensions / Spec</th>
          <th>Coverage</th>
          <th class="text-right">Unit Area</th>
          <th class="text-right">Total Area</th>
        </tr>
      </thead>
      <tbody>
        ${roomsCalc.selectedRooms
          .map(
            (r: SelectedRoomItem) => `
          <tr>
            <td><strong>${r.name}</strong></td>
            <td class="text-center">${r.quantity}</td>
            <td>${r.isCustomDimension ? `${r.customLength}ft × ${r.customWidth}ft (Custom)` : 'Package Default'}</td>
            <td style="text-transform: capitalize;">${(r.coverage || 'enclosed').replace(/_/g, ' ')}</td>
            <td class="text-right">${r.areaPerUnit} sq.ft</td>
            <td class="text-right"><strong>${r.totalArea} sq.ft</strong></td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  `
      : ''
  }

  ${
    isConstruction && constructionCalc
      ? `
    <div class="hero-summary">
      <div>
        <div class="label">Turnkey Construction Quotation Range</div>
        <div class="value">${formatPriceINR(constructionCalc.minQuotation)} – ${formatPriceINR(constructionCalc.maxQuotation)}</div>
        <div class="sub">Includes complete structural construction and full architectural design</div>
      </div>
      <div style="text-align: right;">
        <span style="font-size: 11pt; color: #d1b894; font-weight: 500;">Turnkey Execution</span>
      </div>
    </div>

    <div class="grid-metrics" style="grid-template-columns: repeat(3, 1fr);">
      <div class="metric-card">
        <div class="m-label">Built-up Construction Area</div>
        <div class="m-val">${constructionCalc.totalSquareFootage.toLocaleString('en-IN')} sq.ft</div>
      </div>
      <div class="metric-card">
        <div class="m-label">Selected Package Tier</div>
        <div class="m-val" style="text-transform: uppercase;">${constructionCalc.packageTier}</div>
      </div>
      <div class="metric-card">
        <div class="m-label">Quotation Rate Range</div>
        <div class="m-val">₹${constructionCalc.minRate} – ₹${constructionCalc.maxRate} / sq.ft</div>
      </div>
    </div>
  `
      : ''
  }

  ${
    isDesign && designCalc
      ? `
    <div class="hero-summary">
      <div>
        <div class="label">Architectural Design Fee</div>
        <div class="value">${
          designCalc.minDesignFee === designCalc.maxDesignFee
            ? formatPriceINR(designCalc.minDesignFee)
            : `${formatPriceINR(designCalc.minDesignFee)} – ${formatPriceINR(designCalc.maxDesignFee)}`
        }</div>
        <div class="sub">Based on project area of ${(designCalc.totalSquareFootage || designCalc.assignedArea || 0).toLocaleString('en-IN')} sq.ft at ₹${designCalc.minRate}–₹${designCalc.maxRate}/sq.ft</div>
      </div>
      <div style="text-align: right;">
        <span style="font-size: 11pt; color: #d1b894; font-weight: 500;">Pure Design Services</span>
      </div>
    </div>

    <div class="section-title">Included Architectural Deliverables</div>
    <div class="deliverables-box">
      <div style="font-size: 9pt; font-weight: 600; color: #555;">Package: ${designCalc.packageName}</div>
      <ul>
        ${designCalc.deliverables.map((d: string) => `<li>${d}</li>`).join('')}
      </ul>
    </div>
  `
      : ''
  }

  <div class="disclaimer">
    <strong>Architectural Notice & Costing Disclaimer:</strong><br>
    This document presents an indicative architectural estimation prepared by SYLEN DESIGNS based on the customer-provided spatial configuration.
    All square footages, dimensions, and quotations are planning benchmarks subject to site topography, structural engineering validation, soil testing, statutory approvals, and final architectural detailing.
    No contract is formed until formal agreements and working drawings are executed.
  </div>

  <div class="footer">
    <span>SYLEN DESIGNS • www.sylendesign.com • Kerala, India</span>
    <span>Enquiry Reference: ${estimate.estimateId}</span>
  </div>
</body>
</html>`
}
