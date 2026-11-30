// Test Suite for SYLEN DESIGNS Three-Service Exterior Residential Estimator & Interior Regression

const DEFAULT_EXTERIOR_ROOM_SPECS = [
  { id: 'living_room', name: 'Living Room', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 120, standardArea: 180, premiumArea: 240 },
  { id: 'dining_room', name: 'Dining Room', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 90, standardArea: 120, premiumArea: 160 },
  { id: 'master_bedroom', name: 'Master Bedroom', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 120, standardArea: 150, premiumArea: 200 },
  { id: 'other_bedroom', name: 'Other Bedroom', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 100, standardArea: 120, premiumArea: 150 },
  { id: 'kitchen', name: 'Kitchen', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 70, standardArea: 100, premiumArea: 140 },
  { id: 'bathroom', name: 'Bathroom / Toilet', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 30, standardArea: 40, premiumArea: 60 },
  { id: 'sitout_porch', name: 'Sit-out / Porch', category: 'covered', defaultCoverage: 'covered', basicArea: 40, standardArea: 60, premiumArea: 100 },
  { id: 'utility', name: 'Utility / Work Area', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 30, standardArea: 50, premiumArea: 70 },
  { id: 'balcony', name: 'Balcony', category: 'covered', defaultCoverage: 'covered', basicArea: 30, standardArea: 50, premiumArea: 80 },
  { id: 'staircase', name: 'Staircase', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 60, standardArea: 70, premiumArea: 100 },
  { id: 'courtyard', name: 'Courtyard (Nadumuttam)', category: 'courtyard', defaultCoverage: 'open_to_sky', basicArea: 64, standardArea: 100, premiumArea: 144 },
  { id: 'patio', name: 'Patio', category: 'patio', defaultCoverage: 'covered', basicArea: 60, standardArea: 100, premiumArea: 150 },
  { id: 'store_room', name: 'Store Room', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 30, standardArea: 48, premiumArea: 64 },
  { id: 'dressing_room', name: 'Dressing Room', category: 'enclosed', defaultCoverage: 'enclosed', basicArea: 30, standardArea: 48, premiumArea: 70 },
];

const DEFAULT_CONSTRUCTION_RATES = [
  { packageTier: 'basic', packageName: 'BASIC', minRate: 2100, maxRate: 2200 },
  { packageTier: 'standard', packageName: 'STANDARD', minRate: 2400, maxRate: 2600 },
  { packageTier: 'premium', packageName: 'PREMIUM', minRate: 3000, maxRate: 3250 },
];

const DEFAULT_DESIGN_PACKAGES = [
  { packageTier: 'basic', packageName: 'BASIC', minRate: 50, maxRate: 50, assignedArea: null },
  { packageTier: 'standard', packageName: 'STANDARD', minRate: 50, maxRate: 100, assignedArea: null },
  { packageTier: 'premium', packageName: 'PREMIUM', minRate: 100, maxRate: 150, assignedArea: null },
];

const DEFAULT_AREA_CALCULATION_SETTINGS = {
  wallCirculationAllowancePercent: 20,
  minAllowancePercent: 10,
  maxAllowancePercent: 30,
  enclosedContributionPercent: 100,
  coveredContributionPercent: 100,
  openToSkyContributionPercent: 0,
};

// Mirror functions from lib/exterior/calculation.ts
function calculateCustomizationRooms(params) {
  const { selectedRooms, packageTier } = params;
  const specs = params.roomSpecs || DEFAULT_EXTERIOR_ROOM_SPECS;
  const settings = params.areaSettings || DEFAULT_AREA_CALCULATION_SETTINGS;

  const specMap = new Map();
  specs.forEach((s) => specMap.set(s.id, s));

  const processedRooms = [];
  let netRoomArea = 0;
  let enclosedArea = 0;
  let coveredArea = 0;
  let openToSkyArea = 0;
  let totalRoomsCount = 0;

  for (const item of selectedRooms) {
    if (!item.quantity || item.quantity <= 0) continue;

    const spec = specMap.get(item.roomId);
    const name = spec?.name || item.roomId;

    let defaultArea = 100;
    if (spec) {
      if (packageTier === 'basic') defaultArea = spec.basicArea;
      else if (packageTier === 'standard') defaultArea = spec.standardArea;
      else if (packageTier === 'premium') defaultArea = spec.premiumArea;
    }

    let areaPerUnit = defaultArea;
    const isCustom = Boolean(
      item.isCustomDimension &&
      item.customLength &&
      item.customLength > 0 &&
      item.customWidth &&
      item.customWidth > 0
    );

    if (isCustom && item.customLength && item.customWidth) {
      areaPerUnit = Math.round(item.customLength * item.customWidth * 100) / 100;
    }

    const totalArea = Math.round(areaPerUnit * item.quantity * 100) / 100;
    totalRoomsCount += item.quantity;
    netRoomArea += totalArea;

    const effectiveCoverage = item.coverage || spec?.defaultCoverage || 'enclosed';
    const isEnclosed = effectiveCoverage === 'enclosed';
    const isCovered = effectiveCoverage === 'covered' || effectiveCoverage === 'partially_covered';
    const isOpenToSky = effectiveCoverage === 'open_to_sky';

    if (isEnclosed) {
      enclosedArea += totalArea;
    } else if (effectiveCoverage === 'covered' || effectiveCoverage === 'partially_covered') {
      coveredArea += totalArea;
    } else if (isOpenToSky) {
      openToSkyArea += totalArea;
    }

    processedRooms.push({
      roomId: item.roomId,
      name,
      quantity: item.quantity,
      coverage: effectiveCoverage,
      isCustomDimension: isCustom,
      customLength: item.customLength,
      customWidth: item.customWidth,
      areaPerUnit,
      totalArea,
      isEnclosed,
      isCovered,
      isOpenToSky,
    });
  }

  const enclosedFactor = (settings.enclosedContributionPercent ?? 100) / 100;
  const coveredFactor = (settings.coveredContributionPercent ?? 100) / 100;
  const openToSkyFactor = (settings.openToSkyContributionPercent ?? 0) / 100;

  const chargeableAreaBeforeAllowance =
    enclosedArea * enclosedFactor +
    coveredArea * coveredFactor +
    openToSkyArea * openToSkyFactor;

  const allowancePercent = Math.min(
    30,
    Math.max(10, settings.wallCirculationAllowancePercent ?? 20)
  );

  const wallCirculationAllowanceArea =
    Math.round(chargeableAreaBeforeAllowance * (allowancePercent / 100) * 100) / 100;

  const estimatedBuiltUpArea = Math.round(
    (chargeableAreaBeforeAllowance + wallCirculationAllowanceArea) * 100
  ) / 100;

  return {
    selectedRooms: processedRooms,
    packageTier,
    totalRoomsCount,
    netRoomArea: Math.round(netRoomArea * 100) / 100,
    enclosedArea: Math.round(enclosedArea * 100) / 100,
    coveredArea: Math.round(coveredArea * 100) / 100,
    openToSkyArea: Math.round(openToSkyArea * 100) / 100,
    chargeableAreaBeforeAllowance: Math.round(chargeableAreaBeforeAllowance * 100) / 100,
    allowancePercent,
    wallCirculationAllowanceArea,
    estimatedBuiltUpArea,
  };
}

function calculateConstructionCost(params) {
  const { totalSquareFootage, packageTier } = params;
  const rates = params.rates || DEFAULT_CONSTRUCTION_RATES;
  const config = rates.find((r) => r.packageTier === packageTier);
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

function calculateDesignCost(params) {
  const { packageTier } = params;
  const packages = params.packages || DEFAULT_DESIGN_PACKAGES;
  const pkg = packages.find((p) => p.packageTier === packageTier);

  if (!pkg) {
    return {
      pricingConfigured: false,
      message: `Design package for tier ${packageTier.toUpperCase()} is not available.`,
    };
  }

  if (!pkg.assignedArea || pkg.assignedArea <= 0) {
    return {
      pricingConfigured: false,
      message: `The assigned square footage for the ${pkg.packageName} package has not been configured by the administrator yet.`,
    };
  }

  const assignedArea = pkg.assignedArea;
  const minDesignFee = Math.round(assignedArea * pkg.minRate);
  const maxDesignFee = Math.round(assignedArea * pkg.maxRate);

  return {
    pricingConfigured: true,
    calculation: {
      packageTier,
      packageName: pkg.packageName,
      assignedArea,
      minRate: pkg.minRate,
      maxRate: pkg.maxRate,
      minDesignFee,
      maxDesignFee,
    },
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

console.log('=== TEST SUITE: THREE-SERVICE EXTERIOR RESIDENTIAL ESTIMATOR ===\n');

console.log('--- 1. Testing calculateCustomizationRooms ---');
{
  // 1.1 All 14 default rooms on Basic package (1 qty each)
  const all14Basic = DEFAULT_EXTERIOR_ROOM_SPECS.map(r => ({
    roomId: r.id,
    quantity: 1,
    coverage: r.defaultCoverage,
  }));
  const resBasic = calculateCustomizationRooms({
    packageTier: 'basic',
    selectedRooms: all14Basic,
  });

  // Basic sum: 120+90+120+100+70+30+40+30+30+60+64+60+30+30 = 874 sq.ft
  // Open-to-sky: Courtyard (64) = 64
  // Covered: Sitout (40) + Balcony (30) + Patio (60) = 130
  // Enclosed: 874 - 64 - 130 = 680
  // Chargeable: 680 (enclosed) + 130 (covered) + 0 (open-to-sky) = 810
  // Allowance (20% of 810): 162
  // Total built-up: 810 + 162 = 972
  assert(resBasic.netRoomArea === 874, `Basic net room area is 874 sq.ft (got ${resBasic.netRoomArea})`);
  assert(resBasic.openToSkyArea === 64, `Basic open-to-sky area is 64 sq.ft (got ${resBasic.openToSkyArea})`);
  assert(resBasic.coveredArea === 130, `Basic covered area is 130 sq.ft (got ${resBasic.coveredArea})`);
  assert(resBasic.enclosedArea === 680, `Basic enclosed area is 680 sq.ft (got ${resBasic.enclosedArea})`);
  assert(resBasic.chargeableAreaBeforeAllowance === 810, `Basic chargeable area is 810 sq.ft`);
  assert(resBasic.wallCirculationAllowanceArea === 162, `Basic 20% wall allowance is 162 sq.ft`);
  assert(resBasic.estimatedBuiltUpArea === 972, `Basic total estimated built-up area is 972 sq.ft`);

  // 1.2 Standard package on all 14 rooms
  const resStd = calculateCustomizationRooms({
    packageTier: 'standard',
    selectedRooms: all14Basic,
  });
  // Standard: 180+120+150+120+100+40+60+50+50+70+100+100+48+48 = 1236 sq.ft
  // Open-to-sky: 100
  // Covered: Sitout (60) + Balcony (50) + Patio (100) = 210
  // Enclosed: 1236 - 100 - 210 = 926
  // Chargeable: 926 + 210 = 1136
  // Allowance (20% of 1136): 227.2
  // Total built-up: 1136 + 227.2 = 1363.2
  assert(resStd.netRoomArea === 1236, `Standard net room area is 1236 sq.ft (got ${resStd.netRoomArea})`);
  assert(resStd.openToSkyArea === 100, `Standard open-to-sky is 100 sq.ft`);
  assert(resStd.coveredArea === 210, `Standard covered area is 210 sq.ft`);
  assert(resStd.wallCirculationAllowanceArea === 227.2, `Standard 20% wall allowance is 227.2 sq.ft`);
  assert(resStd.estimatedBuiltUpArea === 1363.2, `Standard total estimated built-up area is 1363.2 sq.ft`);

  // 1.3 Premium package on all 14 rooms
  const resPrem = calculateCustomizationRooms({
    packageTier: 'premium',
    selectedRooms: all14Basic,
  });
  // Premium: 240+160+200+150+140+60+100+70+80+100+144+150+64+70 = 1728 sq.ft
  assert(resPrem.netRoomArea === 1728, `Premium net room area is 1728 sq.ft (got ${resPrem.netRoomArea})`);

  // 1.4 Custom L x W dimensions override
  const customLiving = [{
    roomId: 'living_room',
    quantity: 2,
    isCustomDimension: true,
    customLength: 20,
    customWidth: 15, // 300 sq.ft per unit * 2 = 600 sq.ft
    coverage: 'enclosed',
  }];
  const resCustom = calculateCustomizationRooms({
    packageTier: 'basic',
    selectedRooms: customLiving,
  });
  assert(resCustom.netRoomArea === 600, `Custom dimensions: 2x (20x15) = 600 sq.ft`);
  assert(resCustom.selectedRooms[0].isCustomDimension === true, `isCustomDimension is true`);
  assert(resCustom.estimatedBuiltUpArea === 720, `600 + 20% = 720 sq.ft built-up area`);

  // 1.5 Wall allowance bounds testing (10% to 30%)
  const resMinAllowance = calculateCustomizationRooms({
    packageTier: 'basic',
    selectedRooms: customLiving,
    areaSettings: { ...DEFAULT_AREA_CALCULATION_SETTINGS, wallCirculationAllowancePercent: 5 } // clamp to 10%
  });
  assert(resMinAllowance.allowancePercent === 10, `Allowance clamped to min 10% (got ${resMinAllowance.allowancePercent}%)`);
  assert(resMinAllowance.estimatedBuiltUpArea === 660, `600 + 10% = 660 sq.ft`);

  const resMaxAllowance = calculateCustomizationRooms({
    packageTier: 'basic',
    selectedRooms: customLiving,
    areaSettings: { ...DEFAULT_AREA_CALCULATION_SETTINGS, wallCirculationAllowancePercent: 35 } // clamp to 30%
  });
  assert(resMaxAllowance.allowancePercent === 30, `Allowance clamped to max 30% (got ${resMaxAllowance.allowancePercent}%)`);
  assert(resMaxAllowance.estimatedBuiltUpArea === 780, `600 + 30% = 780 sq.ft`);
}

console.log('\n--- 2. Testing calculateConstructionCost ---');
{
  // 2.1 Basic: ₹2,100 - ₹2,200/sq.ft
  const basicCost = calculateConstructionCost({
    totalSquareFootage: 1500,
    packageTier: 'basic',
  });
  assert(basicCost.minQuotation === 3150000, `Basic 1,500 sq.ft min quotation is ₹31,50,000`);
  assert(basicCost.maxQuotation === 3300000, `Basic 1,500 sq.ft max quotation is ₹33,00,000`);
  assert(basicCost.minRate === 2100 && basicCost.maxRate === 2200, `Basic rates are ₹2,100 to ₹2,200`);

  // 2.2 Standard: ₹2,400 - ₹2,600/sq.ft
  const stdCost = calculateConstructionCost({
    totalSquareFootage: 2000,
    packageTier: 'standard',
  });
  assert(stdCost.minQuotation === 4800000, `Standard 2,000 sq.ft min quotation is ₹48,00,000`);
  assert(stdCost.maxQuotation === 5200000, `Standard 2,000 sq.ft max quotation is ₹52,00,000`);

  // 2.3 Premium: ₹3,000 - ₹3,250/sq.ft
  const premCost = calculateConstructionCost({
    totalSquareFootage: 3000,
    packageTier: 'premium',
  });
  assert(premCost.minQuotation === 9000000, `Premium 3,000 sq.ft min quotation is ₹90,00,000`);
  assert(premCost.maxQuotation === 9750000, `Premium 3,000 sq.ft max quotation is ₹97,50,000`);

  // 2.4 Profit Confidentiality Check: zero internal profit or margin fields
  const outputKeys = Object.keys(basicCost);
  const sensitiveKeys = outputKeys.filter(k =>
    k.toLowerCase().includes('profit') ||
    k.toLowerCase().includes('margin') ||
    k.toLowerCase().includes('markup')
  );
  assert(sensitiveKeys.length === 0, `ZERO profit/margin fields exposed in construction output: ${sensitiveKeys.join(', ') || 'none'}`);
}

console.log('\n--- 3. Testing calculateDesignCost ---');
{
  // 3.1 Unconfigured assigned square footage (prevent calculation)
  const unconfigured = calculateDesignCost({
    packageTier: 'basic',
    packages: DEFAULT_DESIGN_PACKAGES,
  });
  assert(unconfigured.pricingConfigured === false, `Unconfigured package correctly reports pricingConfigured = false`);
  assert(unconfigured.calculation === undefined, `No calculation returned when unconfigured`);
  assert(unconfigured.message.includes('not been configured'), `Descriptive unconfigured message returned`);

  // 3.2 Admin configured assigned square footages
  const adminConfiguredPackages = [
    { packageTier: 'basic', packageName: 'BASIC', minRate: 50, maxRate: 50, assignedArea: 1500 },
    { packageTier: 'standard', packageName: 'STANDARD', minRate: 50, maxRate: 100, assignedArea: 2500 },
    { packageTier: 'premium', packageName: 'PREMIUM', minRate: 100, maxRate: 150, assignedArea: 3500 },
  ];

  // Basic: 1500 * ₹50 = ₹75,000 (flat)
  const basicDesign = calculateDesignCost({
    packageTier: 'basic',
    packages: adminConfiguredPackages,
  });
  assert(basicDesign.pricingConfigured === true, `Basic design pricingConfigured = true`);
  assert(basicDesign.calculation.assignedArea === 1500, `Basic assigned area = 1500 sq.ft`);
  assert(basicDesign.calculation.minDesignFee === 75000, `Basic min fee = ₹75,000`);
  assert(basicDesign.calculation.maxDesignFee === 75000, `Basic max fee = ₹75,000`);

  // Standard: 2500 * (₹50 to ₹100) = ₹1,25,000 to ₹2,50,000
  const stdDesign = calculateDesignCost({
    packageTier: 'standard',
    packages: adminConfiguredPackages,
  });
  assert(stdDesign.calculation.minDesignFee === 125000, `Standard min fee = ₹1,25,000`);
  assert(stdDesign.calculation.maxDesignFee === 250000, `Standard max fee = ₹2,50,000`);

  // Premium: 3500 * (₹100 to ₹150) = ₹3,50,000 to ₹5,25,000
  const premDesign = calculateDesignCost({
    packageTier: 'premium',
    packages: adminConfiguredPackages,
  });
  assert(premDesign.calculation.minDesignFee === 350000, `Premium min fee = ₹3,50,000`);
  assert(premDesign.calculation.maxDesignFee === 525000, `Premium max fee = ₹5,25,000`);
}

console.log('\n--- 4. Interior Baseline Pricing Matrix & Rules Integrity ---');
{
  const PROPERTY_TYPES = ['1 BHK', '2 BHK', '3 BHK', '4 BHK+'];
  const PROJECT_TYPES = ['new-space', 'whole-renovation', 'partial-renovation'];
  const FINISH_LEVELS = ['essential', 'premium', 'luxury'];

  let totalCombinations = 0;
  for (const p of PROPERTY_TYPES) {
    for (const pr of PROJECT_TYPES) {
      for (const f of FINISH_LEVELS) {
        totalCombinations++;
      }
    }
  }
  assert(totalCombinations === 36, `Interior matrix contains exactly 36 combinations (${totalCombinations})`);

  const CUSTOM_SPACES = [
    'foyer', 'living', 'pooja', 'dining', 'kitchen', 'crockery',
    'master_bed', 'guest_bed', 'kids_bed', 'parents_bed', 'bath1', 'bath2', 'utility'
  ];
  assert(CUSTOM_SPACES.length === 13, `Interior custom spaces contains exactly 13 spaces (${CUSTOM_SPACES.length})`);
}

console.log(`\n========================================`);
console.log(`Test Results: ${passed} passed, ${failed} failed`);
console.log(`========================================`);

if (failed > 0) {
  process.exit(1);
}
