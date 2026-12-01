import {
  DEFAULT_AREA_CALCULATION_SETTINGS,
  DEFAULT_CONSTRUCTION_RATES,
  DEFAULT_CUSTOMIZATION_RATES,
  DEFAULT_DESIGN_PACKAGES,
  DEFAULT_EXTERIOR_ROOM_SPECS,
} from './defaults'
import type {
  AreaCalculationSettings,
  ConstructionCostCalculation,
  CustomizationRoomsCalculation,
  DesignCostCalculation,
  ExteriorConstructionRateConfig,
  ExteriorCustomizationRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorEstimateCalculationResult,
  ExteriorPackageTier,
  ExteriorRoomSpec,
  SelectedRoomItem,
  SpaceCoverageClassification,
} from '@/types/exterior'

/**
 * Service 1: Calculate Customization Rooms Built-up Area
 */
export function calculateCustomizationRooms(params: {
  selectedRooms: Array<{
    roomId: string
    quantity: number
    coverage?: SpaceCoverageClassification
    isCustomDimension?: boolean
    customLength?: number
    customWidth?: number
  }>
  packageTier: ExteriorPackageTier
  roomSpecs?: ExteriorRoomSpec[]
  areaSettings?: AreaCalculationSettings
  customizationRates?: ExteriorCustomizationRateConfig[]
}): CustomizationRoomsCalculation {
  const { selectedRooms, packageTier } = params
  const specs = params.roomSpecs && params.roomSpecs.length > 0 ? params.roomSpecs : DEFAULT_EXTERIOR_ROOM_SPECS
  const settings = params.areaSettings || DEFAULT_AREA_CALCULATION_SETTINGS

  const specMap = new Map<string, ExteriorRoomSpec>()
  specs.forEach((s) => specMap.set(s.id, s))

  const processedRooms: SelectedRoomItem[] = []
  let netRoomArea = 0
  let enclosedArea = 0
  let coveredArea = 0
  let openToSkyArea = 0
  let totalRoomsCount = 0

  for (const item of selectedRooms) {
    if (!item.quantity || item.quantity <= 0) continue

    const spec = specMap.get(item.roomId)
    const name = spec?.name || item.roomId

    // Determine default area for the selected package
    let defaultArea = 100
    if (spec) {
      if (packageTier === 'basic') defaultArea = spec.basicArea
      else if (packageTier === 'standard') defaultArea = spec.standardArea
      else if (packageTier === 'premium') defaultArea = spec.premiumArea
    }

    // Determine actual area per unit
    let areaPerUnit = defaultArea
    const isCustom = Boolean(
      item.isCustomDimension &&
      item.customLength &&
      item.customLength > 0 &&
      item.customWidth &&
      item.customWidth > 0
    )

    if (isCustom && item.customLength && item.customWidth) {
      areaPerUnit = Math.round(item.customLength * item.customWidth * 100) / 100
    }

    const totalArea = Math.round(areaPerUnit * item.quantity * 100) / 100
    totalRoomsCount += item.quantity
    netRoomArea += totalArea

    // Determine coverage classification
    const effectiveCoverage: SpaceCoverageClassification =
      item.coverage || spec?.defaultCoverage || 'enclosed'

    const isEnclosed = effectiveCoverage === 'enclosed'
    const isCovered = effectiveCoverage === 'covered' || effectiveCoverage === 'partially_covered'
    const isOpenToSky = effectiveCoverage === 'open_to_sky'

    if (isEnclosed) {
      enclosedArea += totalArea
    } else if (effectiveCoverage === 'covered') {
      coveredArea += totalArea
    } else if (effectiveCoverage === 'partially_covered') {
      coveredArea += totalArea
    } else if (isOpenToSky) {
      openToSkyArea += totalArea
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
    })
  }

  // Allowance calculation
  // Allowance is applied to enclosed and covered/partially-covered areas, not open-to-sky
  const enclosedFactor = (settings.enclosedContributionPercent ?? 100) / 100
  const coveredFactor = (settings.coveredContributionPercent ?? 100) / 100
  const openToSkyFactor = (settings.openToSkyContributionPercent ?? 0) / 100

  // Chargeable area contributing to structural construction
  const chargeableAreaBeforeAllowance =
    enclosedArea * enclosedFactor +
    coveredArea * coveredFactor +
    openToSkyArea * openToSkyFactor

  const allowancePercent = Math.min(
    30,
    Math.max(10, settings.wallCirculationAllowancePercent ?? 20)
  )

  const wallCirculationAllowanceArea =
    Math.round(chargeableAreaBeforeAllowance * (allowancePercent / 100) * 100) / 100

  const estimatedBuiltUpArea = Math.round(
    (chargeableAreaBeforeAllowance + wallCirculationAllowanceArea) * 100
  ) / 100

  // Customization Cost pricing calculation
  const rates =
    params.customizationRates && params.customizationRates.length > 0
      ? params.customizationRates
      : DEFAULT_CUSTOMIZATION_RATES

  const rateConfig = rates.find((r) => r.packageTier === packageTier && r.isActive !== false)

  let minRate = 0
  let maxRate = 0
  let minCustomizationCost = 0
  let maxCustomizationCost = 0
  let pricingConfigured = false
  let message: string | undefined = undefined

  if (!rateConfig || !rateConfig.minRate || !rateConfig.maxRate) {
    pricingConfigured = false
    message = `Customization Cost pricing for ${packageTier.toUpperCase()} package is not yet configured by the administrator.`
  } else {
    pricingConfigured = true
    minRate = rateConfig.minRate
    maxRate = rateConfig.maxRate
    minCustomizationCost = Math.round(estimatedBuiltUpArea * minRate)
    maxCustomizationCost = Math.round(estimatedBuiltUpArea * maxRate)
  }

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
    minRate,
    maxRate,
    minCustomizationCost,
    maxCustomizationCost,
    pricingConfigured,
    message,
  }
}

/**
 * Service 2: Calculate Construction Cost Quotation Range
 * STRICT CONFIDENTIALITY:
 * Never exposes or computes internal profit, company margins, or internal cost markups.
 */
export function calculateConstructionCost(params: {
  totalSquareFootage: number
  packageTier: ExteriorPackageTier
  rates?: ExteriorConstructionRateConfig[]
}): ConstructionCostCalculation {
  const { totalSquareFootage, packageTier } = params
  const rates = params.rates && params.rates.length > 0 ? params.rates : DEFAULT_CONSTRUCTION_RATES

  const config = rates.find((r) => r.packageTier === packageTier) || {
    packageTier,
    packageName: packageTier.toUpperCase(),
    minRate: packageTier === 'basic' ? 2100 : packageTier === 'standard' ? 2400 : 3000,
    maxRate: packageTier === 'basic' ? 2200 : packageTier === 'standard' ? 2600 : 3250,
    isActive: true,
  }

  const validArea = Math.max(0, totalSquareFootage || 0)
  const minQuotation = Math.round(validArea * config.minRate)
  const maxQuotation = Math.round(validArea * config.maxRate)

  return {
    totalSquareFootage: validArea,
    packageTier,
    minRate: config.minRate,
    maxRate: config.maxRate,
    minQuotation,
    maxQuotation,
  }
}

/**
 * Service 3: Calculate Design Cost Fee using Customer-Entered Project Sq.Ft
 */
export function calculateDesignCost(params: {
  totalSquareFootage: number
  packageTier: ExteriorPackageTier
  packages?: ExteriorDesignPackageConfig[]
}): {
  calculation?: DesignCostCalculation
  pricingConfigured: boolean
  message?: string
} {
  const { totalSquareFootage, packageTier } = params
  const packages = params.packages && params.packages.length > 0 ? params.packages : DEFAULT_DESIGN_PACKAGES
  const pkg = packages.find((p) => p.packageTier === packageTier)

  if (!pkg) {
    return {
      pricingConfigured: false,
      message: `Design package for tier ${packageTier.toUpperCase()} is not available.`,
    }
  }

  if (pkg.isActive === false) {
    return {
      pricingConfigured: false,
      message: `The ${pkg.packageName} package is currently inactive.`,
    }
  }

  const rawArea = Number(totalSquareFootage)
  if (!Number.isFinite(rawArea) || rawArea <= 0) {
    return {
      pricingConfigured: false,
      message: 'Please enter a valid positive project square footage greater than zero.',
    }
  }

  if (!pkg.minRate || !pkg.maxRate || pkg.minRate <= 0 || pkg.maxRate < pkg.minRate) {
    return {
      pricingConfigured: false,
      message: `Design rates for the ${pkg.packageName} package are not validly configured.`,
    }
  }

  const validArea = Math.round(rawArea * 100) / 100
  const minDesignFee = Math.round(validArea * pkg.minRate)
  const maxDesignFee = Math.round(validArea * pkg.maxRate)

  return {
    pricingConfigured: true,
    calculation: {
      packageTier,
      packageName: pkg.packageName,
      totalSquareFootage: validArea,
      minRate: pkg.minRate,
      maxRate: pkg.maxRate,
      minDesignFee,
      maxDesignFee,
      deliverables: pkg.deliverables,
    },
  }
}
