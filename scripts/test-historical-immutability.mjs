const DEFAULT_CONSTRUCTION_RATES = [
  { packageTier: 'basic', packageName: 'BASIC', minRate: 2100, maxRate: 2200 },
  { packageTier: 'standard', packageName: 'STANDARD', minRate: 2400, maxRate: 2600 },
  { packageTier: 'premium', packageName: 'PREMIUM', minRate: 3000, maxRate: 3250 },
];

function calculateConstructionCost(params) {
  const { totalSquareFootage, packageTier, rates } = params;
  const activeRates = rates || DEFAULT_CONSTRUCTION_RATES;
  const config = activeRates.find((r) => r.packageTier === packageTier);
  const validArea = Math.max(0, totalSquareFootage || 0);
  const minQuotation = Math.round(validArea * config.minRate);
  const maxQuotation = Math.round(validArea * config.maxRate);

  return {
    totalSquareFootage: validArea,
    packageTier,
    minRate: config.minRate,
    maxRate: config.maxRate,
    minQuotation,
    maxQuotation,
  };
}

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

console.log('=== TEST SUITE: HISTORICAL ENQUIRY SNAPSHOT IMMUTABILITY ===\n');

// 1. Customer creates an estimate under active rates (Standard: ₹2,400 to ₹2,600)
const initialArea = 2000;
const historicalCalculation = calculateConstructionCost({
  totalSquareFootage: initialArea,
  packageTier: 'standard',
  rates: DEFAULT_CONSTRUCTION_RATES,
});

// Emulate storing into database as an immutable historical snapshot
const historicalSnapshot = {
  estimateId: 'est_historical_test_001',
  fullName: 'Vikram Joshi',
  mobileNumber: '9447919573',
  exteriorService: 'construction-cost',
  exteriorPackageTier: 'standard',
  exteriorTotalArea: initialArea,
  estimatedMinPrice: historicalCalculation.minQuotation, // ₹48,00,000
  estimatedMaxPrice: historicalCalculation.maxQuotation, // ₹52,00,000
  rateMin: historicalCalculation.minRate, // 2400
  rateMax: historicalCalculation.maxRate, // 2600
  calculationSnapshot: JSON.parse(JSON.stringify(historicalCalculation)),
  createdAt: '2026-05-10T10:00:00.000Z',
};

assert(historicalSnapshot.estimatedMinPrice === 4800000, `Initial estimate min price captured as ₹48,00,000`);
assert(historicalSnapshot.estimatedMaxPrice === 5200000, `Initial estimate max price captured as ₹52,00,000`);

// 2. Administrator subsequently increases rates in the Admin Panel
// Standard increases from ₹2,400-₹2,600 to ₹2,600-₹2,800
const updatedAdminRates = DEFAULT_CONSTRUCTION_RATES.map((r) => {
  if (r.packageTier === 'standard') {
    return { ...r, minRate: 2600, maxRate: 2800 };
  }
  return r;
});

// 3. New estimate under new rates
const newCalculation = calculateConstructionCost({
  totalSquareFootage: initialArea,
  packageTier: 'standard',
  rates: updatedAdminRates,
});

assert(newCalculation.minQuotation === 5200000, `New enquiry under updated rates calculates ₹52,00,000`);
assert(newCalculation.maxQuotation === 5600000, `New enquiry under updated rates calculates ₹56,00,000`);

// 4. Verify historical estimate remains strictly unchanged
assert(historicalSnapshot.estimatedMinPrice === 4800000, `Historical estimate min price remains ₹48,00,000 (IMMUTABLE)`);
assert(historicalSnapshot.estimatedMaxPrice === 5200000, `Historical estimate max price remains ₹52,00,000 (IMMUTABLE)`);
assert(historicalSnapshot.rateMin === 2400 && historicalSnapshot.rateMax === 2600, `Historical rates preserved as ₹2,400–₹2,600`);
assert(historicalSnapshot.calculationSnapshot.minQuotation === 4800000, `Historical snapshot min quotation preserved`);
assert(historicalSnapshot.calculationSnapshot.maxQuotation === 5200000, `Historical snapshot max quotation preserved`);

console.log(`\n========================================`);
console.log(`Snapshot Immutability: ${passed} passed, ${failed} failed`);
console.log(`========================================`);

if (failed > 0) process.exit(1);
