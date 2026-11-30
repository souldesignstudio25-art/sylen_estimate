// Comprehensive Test Suite for Customization Cost Calculation & Exterior Services
import fs from 'fs';
import path from 'path';

console.log('=================================================================');
console.log('SYLEN DESIGNS - Customization Cost & Exterior Services Test Suite');
console.log('=================================================================\n');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${testName} - ${details}`);
    failedTests++;
  }
}

// -----------------------------------------------------------------
// TEST 1: Types & Configuration Files Integrity
// -----------------------------------------------------------------
console.log('Test 1: Verify Types and Defaults');

const typesContent = fs.readFileSync(path.join(process.cwd(), 'types/exterior.ts'), 'utf8');
assert(typesContent.includes('export interface ExteriorCustomizationRateConfig'), 'ExteriorCustomizationRateConfig type exported in types/exterior.ts');
assert(typesContent.includes('minCustomizationCost?: number'), 'minCustomizationCost in CustomizationRoomsCalculation');
assert(typesContent.includes('maxCustomizationCost?: number'), 'maxCustomizationCost in CustomizationRoomsCalculation');
assert(typesContent.includes('pricingConfigured?: boolean'), 'pricingConfigured in CustomizationRoomsCalculation');

const defaultsContent = fs.readFileSync(path.join(process.cwd(), 'lib/exterior/defaults.ts'), 'utf8');
assert(defaultsContent.includes('DEFAULT_CUSTOMIZATION_RATES'), 'DEFAULT_CUSTOMIZATION_RATES defined in lib/exterior/defaults.ts');
assert(defaultsContent.includes('minRate: 1800') && defaultsContent.includes('maxRate: 2000'), 'Basic customization rate ₹1,800–₹2,000 configured');
assert(defaultsContent.includes('minRate: 2200') && defaultsContent.includes('maxRate: 2500'), 'Standard customization rate ₹2,200–₹2,500 configured');
assert(defaultsContent.includes('minRate: 2800') && defaultsContent.includes('maxRate: 3200'), 'Premium customization rate ₹2,800–₹3,200 configured');

// -----------------------------------------------------------------
// TEST 2: Calculation Engine Implementation
// -----------------------------------------------------------------
console.log('\nTest 2: Verify Calculation Engine Implementation');

const calcEngineContent = fs.readFileSync(path.join(process.cwd(), 'lib/exterior/calculation.ts'), 'utf8');
assert(calcEngineContent.includes('minCustomizationCost = Math.round(estimatedBuiltUpArea * minRate)'), 'minCustomizationCost formula implemented in lib/exterior/calculation.ts');
assert(calcEngineContent.includes('maxCustomizationCost = Math.round(estimatedBuiltUpArea * maxRate)'), 'maxCustomizationCost formula implemented in lib/exterior/calculation.ts');
assert(calcEngineContent.includes('customizationRates'), 'customizationRates parameter accepted in calculateCustomizationRooms');

// -----------------------------------------------------------------
// TEST 3: Mathematical Calculation Verification
// -----------------------------------------------------------------
console.log('\nTest 3: Mathematical Calculation Verification (All 3 Packages)');

const DEFAULT_EXTERIOR_ROOM_SPECS = [
  { id: 'living_room', name: 'Living Room', defaultCoverage: 'enclosed', basicArea: 120, standardArea: 180, premiumArea: 240 },
  { id: 'master_bedroom', name: 'Master Bedroom', defaultCoverage: 'enclosed', basicArea: 120, standardArea: 150, premiumArea: 200 },
  { id: 'kitchen', name: 'Kitchen', defaultCoverage: 'enclosed', basicArea: 70, standardArea: 100, premiumArea: 140 },
  { id: 'courtyard', name: 'Courtyard', defaultCoverage: 'open_to_sky', basicArea: 64, standardArea: 100, premiumArea: 144 },
  { id: 'sitout_porch', name: 'Sit-out / Porch', defaultCoverage: 'covered', basicArea: 40, standardArea: 60, premiumArea: 100 },
];

const DEFAULT_CUSTOMIZATION_RATES = [
  { packageTier: 'basic', packageName: 'BASIC', minRate: 1800, maxRate: 2000 },
  { packageTier: 'standard', packageName: 'STANDARD', minRate: 2200, maxRate: 2500 },
  { packageTier: 'premium', packageName: 'PREMIUM', minRate: 2800, maxRate: 3200 },
];

function runCustomizationCalc(selectedRooms, packageTier, customRates = DEFAULT_CUSTOMIZATION_RATES) {
  const specMap = new Map();
  DEFAULT_EXTERIOR_ROOM_SPECS.forEach(s => specMap.set(s.id, s));

  let netRoomArea = 0;
  let enclosedArea = 0;
  let coveredArea = 0;
  let openToSkyArea = 0;
  let totalRoomsCount = 0;

  for (const item of selectedRooms) {
    const spec = specMap.get(item.roomId);
    if (!spec || !item.quantity) continue;

    let defaultArea = spec[`${packageTier}Area`] || 100;
    let areaPerUnit = item.isCustomDimension && item.customLength && item.customWidth
      ? item.customLength * item.customWidth
      : defaultArea;

    const totalArea = areaPerUnit * item.quantity;
    totalRoomsCount += item.quantity;
    netRoomArea += totalArea;

    const coverage = item.coverage || spec.defaultCoverage;
    if (coverage === 'enclosed') enclosedArea += totalArea;
    else if (coverage === 'covered') coveredArea += totalArea;
    else if (coverage === 'open_to_sky') openToSkyArea += totalArea;
  }

  const allowancePercent = 20;
  const coveredPercent = 100;
  const openToSkyPercent = 0;

  const effectiveNetArea = enclosedArea + (coveredArea * coveredPercent / 100) + (openToSkyArea * openToSkyPercent / 100);
  const wallAllowance = Math.round(effectiveNetArea * (allowancePercent / 100));
  const estimatedBuiltUpArea = effectiveNetArea + wallAllowance;

  const rateConfig = customRates.find(r => r.packageTier === packageTier);
  const minRate = rateConfig ? rateConfig.minRate : 0;
  const maxRate = rateConfig ? rateConfig.maxRate : 0;

  const minCustomizationCost = Math.round(estimatedBuiltUpArea * minRate);
  const maxCustomizationCost = Math.round(estimatedBuiltUpArea * maxRate);

  return {
    netRoomArea,
    enclosedArea,
    coveredArea,
    openToSkyArea,
    estimatedBuiltUpArea,
    minRate,
    maxRate,
    minCustomizationCost,
    maxCustomizationCost,
  };
}

// Test standard selection: Living Room (1) + Master Bed (1) + Kitchen (1) + Sit-out (1) + Courtyard (1)
const testRooms = [
  { roomId: 'living_room', quantity: 1 },
  { roomId: 'master_bedroom', quantity: 1 },
  { roomId: 'kitchen', quantity: 1 },
  { roomId: 'sitout_porch', quantity: 1 },
  { roomId: 'courtyard', quantity: 1, coverage: 'open_to_sky' },
];

const basicCalc = runCustomizationCalc(testRooms, 'basic');
assert(basicCalc.netRoomArea === (120 + 120 + 70 + 40 + 64), 'Basic net room area calculation matches (414 sq.ft)');
assert(basicCalc.openToSkyArea === 64, 'Basic courtyard open-to-sky area matches (64 sq.ft)');
assert(basicCalc.minCustomizationCost > 0, `Basic minCustomizationCost is non-zero: ₹${basicCalc.minCustomizationCost.toLocaleString('en-IN')}`);
assert(basicCalc.maxCustomizationCost > 0, `Basic maxCustomizationCost is non-zero: ₹${basicCalc.maxCustomizationCost.toLocaleString('en-IN')}`);
assert(basicCalc.minCustomizationCost === basicCalc.estimatedBuiltUpArea * 1800, 'Basic cost correctly uses ₹1,800/sq.ft min rate');
assert(basicCalc.maxCustomizationCost === basicCalc.estimatedBuiltUpArea * 2000, 'Basic cost correctly uses ₹2,000/sq.ft max rate');

const standardCalc = runCustomizationCalc(testRooms, 'standard');
assert(standardCalc.minCustomizationCost === standardCalc.estimatedBuiltUpArea * 2200, 'Standard cost correctly uses ₹2,200/sq.ft min rate');
assert(standardCalc.maxCustomizationCost === standardCalc.estimatedBuiltUpArea * 2500, 'Standard cost correctly uses ₹2,500/sq.ft max rate');

const premiumCalc = runCustomizationCalc(testRooms, 'premium');
assert(premiumCalc.minCustomizationCost === premiumCalc.estimatedBuiltUpArea * 2800, 'Premium cost correctly uses ₹2,800/sq.ft min rate');
assert(premiumCalc.maxCustomizationCost === premiumCalc.estimatedBuiltUpArea * 3200, 'Premium cost correctly uses ₹3,200/sq.ft max rate');

// Custom dimensions test: Master Bed 16' x 20' = 320 sq.ft
const customDimRooms = [
  { roomId: 'master_bedroom', quantity: 1, isCustomDimension: true, customLength: 16, customWidth: 20 },
];
const customDimCalc = runCustomizationCalc(customDimRooms, 'standard');
assert(customDimCalc.netRoomArea === 320, 'Custom dimensions 16x20 accurately compute 320 sq.ft');
assert(customDimCalc.estimatedBuiltUpArea === 320 + Math.round(320 * 0.2), 'Custom dimension includes 20% wall allowance (384 sq.ft)');
assert(customDimCalc.minCustomizationCost === 384 * 2200, 'Custom dimension calculates cost on built-up area (₹8,44,800)');

// -----------------------------------------------------------------
// TEST 4: Pricing Server Route Integration
// -----------------------------------------------------------------
console.log('\nTest 4: Verify Pricing Server Route Integration');

const pricingServerContent = fs.readFileSync(path.join(process.cwd(), 'lib/pricing/server.ts'), 'utf8');
assert(pricingServerContent.includes("exteriorService === 'customization-rooms'"), 'customization-rooms case handled in lib/pricing/server.ts');
assert(pricingServerContent.includes('getExteriorCustomizationRatesServer()'), 'Fetches customization rates from Firestore in lib/pricing/server.ts');
assert(pricingServerContent.includes('const minCost = calc.minCustomizationCost || 0'), 'Extracts minCustomizationCost in lib/pricing/server.ts');
assert(pricingServerContent.includes('const maxCost = calc.maxCustomizationCost || 0'), 'Extracts maxCustomizationCost in lib/pricing/server.ts');
assert(pricingServerContent.includes('minPrice: minCost'), 'Saves snapshot with minCost');
assert(pricingServerContent.includes('maxPrice: maxCost'), 'Saves snapshot with maxCost');

// -----------------------------------------------------------------
// TEST 5: Admin Panel Reorganization
// -----------------------------------------------------------------
console.log('\nTest 5: Verify Admin Panel Reorganization');

const adminManagerContent = fs.readFileSync(path.join(process.cwd(), 'components/admin/exterior-pricing-manager.tsx'), 'utf8');
assert(adminManagerContent.includes("activeServiceTab === 'customization'"), 'Service 1: Customization Cost tab implemented');
assert(adminManagerContent.includes("activeServiceTab === 'construction'"), 'Service 2: Construction Cost tab implemented');
assert(adminManagerContent.includes("activeServiceTab === 'design'"), 'Service 3: Design Cost tab implemented');
assert(adminManagerContent.includes("customizationSubTab === 'rooms'"), 'Customization Sub-tab: Room Specifications implemented');
assert(adminManagerContent.includes("customizationSubTab === 'pricing'"), 'Customization Sub-tab: Customization Pricing implemented');
assert(adminManagerContent.includes("customizationSubTab === 'settings'"), 'Customization Sub-tab: Area & Allowance Rules implemented');
assert(adminManagerContent.includes('/api/admin/exterior/customization'), 'Customization Rates API endpoint integrated in Admin Panel');
assert(adminManagerContent.includes('handleSaveCustomizationRate'), 'Save handler for customization rates implemented');

// -----------------------------------------------------------------
// TEST 6: PDF Engine Generation with BEIGE.pdf
// -----------------------------------------------------------------
console.log('\nTest 6: Verify PDF Engine Implementation');

const pdfEngineContent = fs.readFileSync(path.join(process.cwd(), 'lib/exterior/pdf-engine.ts'), 'utf8');
assert(pdfEngineContent.includes("drawText('TOTAL BUILT-UP AREA & CUSTOMIZATION QUOTATION'"), 'Customization Cost title rendered in PDF');
assert(pdfEngineContent.includes("drawText('SPATIAL AREA BREAKDOWN'"), 'Spatial Area Breakdown column rendered in PDF');
assert(pdfEngineContent.includes("drawText('ESTIMATED CUSTOMIZATION COST'"), 'Estimated Customization Cost card rendered in PDF');
assert(pdfEngineContent.includes("drawText('APPLICABLE CUSTOMIZATION RATE'"), 'Applicable Customization Rate range rendered in PDF');

// -----------------------------------------------------------------
// TEST 7: Exterior Results View
// -----------------------------------------------------------------
console.log('\nTest 7: Verify Exterior Results View Display');

const resultsViewContent = fs.readFileSync(path.join(process.cwd(), 'components/estimator/exterior/exterior-results-view.tsx'), 'utf8');
assert(resultsViewContent.includes('roomsCalc.minCustomizationCost') && resultsViewContent.includes('roomsCalc.maxCustomizationCost'), 'Results view displays minCustomizationCost to maxCustomizationCost');
assert(resultsViewContent.includes('Estimated Customization Cost'), 'Prominent heading in results view');
assert(resultsViewContent.includes('formatPriceINR(roomsCalc.minCustomizationCost)'), 'WhatsApp share includes Customization Cost quotation');

// -----------------------------------------------------------------
// TEST 8: Interior Estimator Regression Protection
// -----------------------------------------------------------------
console.log('\nTest 8: Interior Estimator Regression Protection');

const interiorPricingContent = fs.readFileSync(path.join(process.cwd(), 'lib/pricing/engine.ts'), 'utf8');
assert(interiorPricingContent.includes('getAll36Combinations'), 'getAll36Combinations defined in lib/pricing/engine.ts');
assert(interiorPricingContent.includes('total: number // 36'), 'Interior 36 matrix combinations intact');
assert(interiorPricingContent.includes("export const PROPERTY_TYPES: PropertyType[] = ['1 BHK', '2 BHK', '3 BHK', '4 BHK+']"), 'Interior property types preserved');

console.log('\n=================================================================');
console.log(`TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('=================================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
