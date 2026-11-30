import { spawn } from 'child_process';
import http from 'http';

const PORT = 3005;
const BASE_URL = `http://localhost:${PORT}`;

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/exterior/config`);
      if (res.status === 200) {
        return true;
      }
    } catch {
      // wait a bit
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function runTests() {
  console.log('=== SYLEN DESIGNS: E2E BROWSER & API VERIFICATION SUITE ===\n');

  // ========================================================
  // 1. PUBLIC CONFIGURATION & CONFIDENTIALITY AUDIT
  // ========================================================
  console.log('--- 1. Public Configuration API & Confidentiality ---');
  const configRes = await fetch(`${BASE_URL}/api/exterior/config`);
  assert(configRes.status === 200, `GET /api/exterior/config returns status 200`);
  const configJson = await configRes.json();
  assert(configJson.success === true, `Config response success is true`);
  assert(Array.isArray(configJson.data?.roomSpecs), `Room specs array returned`);
  assert(configJson.data.roomSpecs.length === 14, `Exactly 14 default room specifications present`);
  assert(Array.isArray(configJson.data?.constructionRates), `Construction rates returned`);
  assert(configJson.data.constructionRates.length === 3, `3 construction package tiers present`);

  // Verify rates match handwritten notes
  const basicRate = configJson.data.constructionRates.find(r => r.packageTier === 'basic');
  const stdRate = configJson.data.constructionRates.find(r => r.packageTier === 'standard');
  const premRate = configJson.data.constructionRates.find(r => r.packageTier === 'premium');
  assert(basicRate?.minRate === 2100 && basicRate?.maxRate === 2200, `Basic construction rates: ₹2,100 - ₹2,200/sq.ft`);
  assert(stdRate?.minRate === 2400 && stdRate?.maxRate === 2600, `Standard construction rates: ₹2,400 - ₹2,600/sq.ft`);
  assert(premRate?.minRate === 3000 && premRate?.maxRate === 3250, `Premium construction rates: ₹3,000 - ₹3,250/sq.ft`);

  // Verify area settings default
  const areaSettings = configJson.data?.areaSettings;
  assert(areaSettings?.wallCirculationAllowancePercent === 20, `Default wall & circulation allowance is 20%`);

  // Confidentiality scan on public config
  const configStr = JSON.stringify(configJson).toLowerCase();
  assert(!configStr.includes('profit'), `Public config contains ZERO 'profit' references`);
  assert(!configStr.includes('margin'), `Public config contains ZERO 'margin' references`);
  assert(!configStr.includes('markup'), `Public config contains ZERO 'markup' references`);

  // ========================================================
  // 2. SECURITY & AUTHORIZATION: ADMIN ENDPOINTS
  // ========================================================
  console.log('\n--- 2. Security & Authorization Gate Audit ---');
  const adminEndpoints = [
    '/api/admin/exterior/rooms',
    '/api/admin/exterior/construction',
    '/api/admin/exterior/design',
    '/api/admin/exterior/settings'
  ];

  for (const endpoint of adminEndpoints) {
    const unauthRes = await fetch(`${BASE_URL}${endpoint}`);
    assert(unauthRes.status === 401, `Unauthenticated GET ${endpoint} strictly blocked with 401 Unauthorized`);
    const unauthPut = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ test: 'blocked' })
    });
    assert(unauthPut.status === 401, `Unauthenticated PUT ${endpoint} strictly blocked with 401 Unauthorized`);
  }

  // ========================================================
  // 3. SERVICE 1: CUSTOMIZATION ROOMS CUSTOMER JOURNEY
  // ========================================================
  console.log('\n--- 3. Customer Journey: Customization Rooms ---');
  const customizationRoomsPayload = {
    fullName: 'Aditya Sharma',
    country: 'India',
    countryCode: 'IN',
    mobileNumber: '9876543210',
    projectCategory: 'exterior',
    exteriorService: 'customization-rooms',
    exteriorPackageTier: 'standard',
    exteriorSelectedRooms: [
      { roomId: 'living_room', quantity: 1, isCustomDimension: true, customLength: 20, customWidth: 15, coverage: 'enclosed' }, // 300 sqft
      { roomId: 'master_bedroom', quantity: 2, coverage: 'enclosed' }, // 150 each = 300 sqft
      { roomId: 'kitchen', quantity: 1, coverage: 'enclosed' }, // 100 sqft
      { roomId: 'courtyard', quantity: 1, coverage: 'open_to_sky' }, // 100 sqft
      { roomId: 'patio', quantity: 1, coverage: 'covered' }, // 100 sqft
    ]
  };

  const resCust = await fetch(`${BASE_URL}/api/estimates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(customizationRoomsPayload)
  });

  assert(resCust.status === 200, `POST /api/estimates for Customization Rooms returns 200`);
  const dataCust = await resCust.json();
  assert(dataCust.success === true, `Customization Rooms enquiry created successfully`);
  const estIdCust = dataCust.data?.estimateId;
  assert(Boolean(estIdCust), `Received estimateId: ${estIdCust}`);

  const breakdownCust = dataCust.data?.breakdown?.customizationRooms;
  // Net area: 300 (living) + 300 (2 bed) + 100 (kitchen) + 100 (courtyard) + 100 (patio) = 900
  // Open-to-sky: 100
  // Covered: 100
  // Enclosed: 700
  // Chargeable: 700 + 100 = 800
  // Allowance (20% of 800): 160
  // Total built-up: 800 + 160 = 960 sq.ft
  assert(breakdownCust?.netRoomArea === 900, `Net room area calculated as 900 sq.ft (got ${breakdownCust?.netRoomArea})`);
  assert(breakdownCust?.openToSkyArea === 100, `Courtyard open-to-sky area is 100 sq.ft`);
  assert(breakdownCust?.coveredArea === 100, `Patio covered area is 100 sq.ft`);
  assert(breakdownCust?.enclosedArea === 700, `Enclosed room area is 700 sq.ft`);
  assert(breakdownCust?.wallCirculationAllowanceArea === 160, `20% Wall allowance is 160 sq.ft`);
  assert(breakdownCust?.estimatedBuiltUpArea === 960, `Total estimated built-up area is 960 sq.ft`);
  assert(dataCust.data?.minPrice === 0 && dataCust.data?.maxPrice === 0, `Customization Rooms returns 0 price (planning area only, not quotation)`);

  // Inspect generated PDF for Customization Rooms
  const pdfResCust = await fetch(`${BASE_URL}/api/estimates/${estIdCust}/pdf`);
  assert(pdfResCust.status === 200, `GET /api/estimates/${estIdCust}/pdf returns 200`);
  const pdfHtmlCust = await pdfResCust.text();
  assert(pdfHtmlCust.includes('SYLEN DESIGNS'), `PDF has SYLEN DESIGNS branding`);
  assert(pdfHtmlCust.includes('Aditya Sharma'), `PDF contains customer name`);
  assert(pdfHtmlCust.includes('960'), `PDF displays calculated built-up area 960 sq.ft`);
  assert(pdfHtmlCust.includes('Courtyard'), `PDF includes courtyard with coverage classification`);
  assert(pdfHtmlCust.includes('Architectural Notice'), `PDF contains statutory architectural notice`);

  // ========================================================
  // 4. SERVICE 2: CONSTRUCTION COST CUSTOMER JOURNEY
  // ========================================================
  console.log('\n--- 4. Customer Journey: Construction Cost ---');
  // Submit enquiry with SAME phone number
  const constructionPayload = {
    fullName: 'Deepa Nair',
    country: 'India',
    countryCode: 'IN',
    mobileNumber: '9876543210', // Same phone number!
    projectCategory: 'exterior',
    exteriorService: 'construction-cost',
    exteriorPackageTier: 'standard',
    exteriorTotalArea: 2500, // 2,500 sq.ft * ₹2,400 to ₹2,600 = ₹60,00,000 to ₹65,00,000
  };

  const resConst = await fetch(`${BASE_URL}/api/estimates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(constructionPayload)
  });

  assert(resConst.status === 200, `POST /api/estimates for Construction Cost returns 200`);
  const dataConst = await resConst.json();
  assert(dataConst.success === true, `Construction Cost enquiry created`);
  const estIdConst = dataConst.data?.estimateId;
  assert(estIdConst !== estIdCust, `Unique estimate ID generated for repeat customer: ${estIdConst}`);
  assert(dataConst.data?.minPrice === 6000000, `Min construction quotation: ₹60,00,000`);
  assert(dataConst.data?.maxPrice === 6500000, `Max construction quotation: ₹65,00,000`);

  // STRICT CONFIDENTIALITY AUDIT ON RESPONSE
  const constStr = JSON.stringify(dataConst).toLowerCase();
  assert(!constStr.includes('profit'), `Construction response contains ZERO 'profit' references`);
  assert(!constStr.includes('margin'), `Construction response contains ZERO 'margin' references`);
  assert(!constStr.includes('markup'), `Construction response contains ZERO 'markup' references`);

  // Inspect generated PDF for Construction Cost
  const pdfResConst = await fetch(`${BASE_URL}/api/estimates/${estIdConst}/pdf`);
  assert(pdfResConst.status === 200, `GET /api/estimates/${estIdConst}/pdf returns 200`);
  const pdfHtmlConst = await pdfResConst.text();
  assert(pdfHtmlConst.includes('Deepa Nair'), `PDF contains customer name`);
  assert(pdfHtmlConst.includes('Turnkey Construction Quotation Range'), `PDF displays quotation header`);
  assert(pdfHtmlConst.includes('60,00,000'), `PDF displays ₹60,00,000 min`);
  assert(pdfHtmlConst.includes('65,00,000'), `PDF displays ₹65,00,000 max`);

  // STRICT CONFIDENTIALITY AUDIT ON PDF CONTENT (strip HTML tags and CSS)
  const pdfVisibleText = pdfHtmlConst
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  assert(!pdfVisibleText.includes('profit'), `Construction PDF visible text contains ZERO 'profit' references`);
  assert(!pdfVisibleText.includes('margin'), `Construction PDF visible text contains ZERO 'margin' references`);
  assert(!pdfVisibleText.includes('markup'), `Construction PDF visible text contains ZERO 'markup' references`);

  // ========================================================
  // 5. SERVICE 3: DESIGN COST CUSTOMER JOURNEY
  // ========================================================
  console.log('\n--- 5. Customer Journey: Design Cost ---');
  // First test unconfigured assigned area
  const designUnconfiguredPayload = {
    fullName: 'Rahul Menon',
    country: 'India',
    countryCode: 'IN',
    mobileNumber: '9876543210', // Third enquiry with same phone!
    projectCategory: 'exterior',
    exteriorService: 'design-cost',
    exteriorPackageTier: 'premium',
  };

  const resDesign = await fetch(`${BASE_URL}/api/estimates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(designUnconfiguredPayload)
  });

  assert(resDesign.status === 200, `POST /api/estimates for Design Cost returns 200`);
  const dataDesign = await resDesign.json();
  assert(dataDesign.success === true, `Enquiry processed`);
  const estIdDesign = dataDesign.data?.estimateId;
  assert(estIdDesign !== estIdCust && estIdDesign !== estIdConst, `Third unique estimate ID for repeat customer: ${estIdDesign}`);
  assert(dataDesign.data?.pricingConfigured === false, `pricingConfigured is FALSE when assigned area is not set`);
  assert(Boolean(dataDesign.data?.message), `Descriptive administrator configuration notice returned`);

  // Inspect generated PDF for Design Cost
  const pdfResDesign = await fetch(`${BASE_URL}/api/estimates/${estIdDesign}/pdf`);
  assert(pdfResDesign.status === 200, `GET /api/estimates/${estIdDesign}/pdf returns 200`);
  const pdfHtmlDesign = await pdfResDesign.text();
  assert(pdfHtmlDesign.includes('Rahul Menon'), `PDF contains customer name`);
  assert(pdfHtmlDesign.includes('SYLEN DESIGNS'), `PDF has SYLEN DESIGNS header`);

  // ========================================================
  // 6. INTERIOR REGRESSION VERIFICATION
  // ========================================================
  console.log('\n--- 6. Interior Estimator Regression Audit ---');
  const interiorPayload = {
    fullName: 'Priya Varma',
    country: 'India',
    countryCode: 'IN',
    mobileNumber: '9876543211',
    projectCategory: 'interior',
    spaceSelectionMode: 'standard',
    propertyType: '3 BHK',
    projectType: 'new-space',
    finishLevel: 'premium',
    selectedSpaces: ['living_room', 'master_bedroom', 'kitchen', 'dining']
  };

  const resInterior = await fetch(`${BASE_URL}/api/estimates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(interiorPayload)
  });

  assert(resInterior.status === 200, `POST /api/estimates for Interior returns 200`);
  const dataInterior = await resInterior.json();
  assert(dataInterior.success === true, `Interior enquiry generated successfully`);
  assert(dataInterior.data?.projectCategory === 'interior', `Category confirmed as 'interior'`);
  assert(dataInterior.data?.minPrice > 0, `Interior min price calculated: ₹${dataInterior.data?.minPrice.toLocaleString('en-IN')}`);
  assert(dataInterior.data?.maxPrice >= dataInterior.data?.minPrice, `Interior max price >= min price`);
  assert(dataInterior.data?.breakdown?.category === 'interior', `Breakdown category is 'interior'`);

  console.log(`\n========================================`);
  console.log(`QA Results: ${passed} passed, ${failed} failed`);
  console.log(`========================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

async function main() {
  console.log(`Starting Next.js production server on port ${PORT}...`);
  const server = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', PORT.toString()], {
    stdio: 'inherit',
    shell: true,
  });

  server.on('error', (err) => {
    console.error('Failed to spawn Next.js server:', err);
    process.exit(1);
  });

  try {
    await waitForServer(BASE_URL);
    console.log(`Next.js server is up and listening on ${BASE_URL}.\n`);
    await runTests();
  } catch (err) {
    console.error('Test execution failed:', err);
    process.exit(1);
  } finally {
    console.log('\nShutting down test Next.js server...');
    server.kill();
    // On windows force tree kill if needed
    try {
      spawn('taskkill', ['/pid', server.pid.toString(), '/T', '/F']);
    } catch {
      // ignore
    }
  }
}

main();
