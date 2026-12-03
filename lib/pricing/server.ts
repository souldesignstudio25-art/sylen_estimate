import { getAdminDb } from '@/lib/firebase/admin'
import { getCustomSpaceById, buildInteriorRoomInstances } from '@/lib/spaces/defaults'
import {
  calculateConstructionCost,
  calculateCustomizationRooms,
  calculateDesignCost,
} from '@/lib/exterior/calculation'
import {
  getExteriorAreaSettingsServer,
  getExteriorConstructionRatesServer,
  getExteriorCustomizationRatesServer,
  getExteriorDesignPackagesServer,
  getExteriorRoomSpecsServer,
} from '@/lib/exterior/service'
import {
  EXTERIOR_FINISH_LABELS,
  EXTERIOR_SCOPE_LABELS,
  EXTERIOR_TYPE_LABELS,
  FINISH_LEVEL_LABELS,
  PROJECT_TYPE_LABELS,
  generateBaselinePricingMatrix,
  type EstimationParameters,
  type PricingCalculationResult,
} from '@/lib/pricing/engine'
import type {
  CalculationBreakdown,
  CustomSpaceId,
  EstimatePricingSnapshot,
  ExteriorPricingConfiguration,
  FinishLevel,
  PricingConfiguration,
  ProjectType,
} from '@/types'

/**
 * Universal Server-Side Dynamic Estimation Engine
 */
export async function calculateEstimateServer(
  params: EstimationParameters
): Promise<PricingCalculationResult> {
  const db = getAdminDb()
  const now = new Date().toISOString()

  if (!db) {
    return {
      pricingConfigured: false,
      minPrice: 0,
      maxPrice: 0,
      currency: 'INR',
      message: 'Database connection is pending configuration. Please contact the administrator.',
    }
  }

  const {
    projectCategory,
    spaceSelectionMode = 'standard',
    propertyType,
    selectedSpaces = [],
    interiorRoomQuantities = {},
    interiorCustomDimensions = {},
    projectType = 'whole-renovation',
    exteriorType,
    exteriorScope,
    finishLevel,
    exteriorService,
    exteriorPackageTier = 'standard',
    exteriorTotalArea,
    exteriorSelectedRooms,
  } = params

  try {
    // ----------------------------------------------------
    // CASE 1: EXTERIOR ARCHITECTURE
    // ----------------------------------------------------
    if (projectCategory === 'exterior') {
      // 1A. NEW THREE-SERVICE EXTERIOR SYSTEM
      if (exteriorService) {
        if (exteriorService === 'customization-rooms') {
          const [roomSpecs, areaSettings, customizationRates] = await Promise.all([
            getExteriorRoomSpecsServer(),
            getExteriorAreaSettingsServer(),
            getExteriorCustomizationRatesServer(),
          ])

          const calc = calculateCustomizationRooms({
            selectedRooms: exteriorSelectedRooms || [],
            packageTier: exteriorPackageTier,
            roomSpecs,
            areaSettings,
            customizationRates,
          })

          const minCost = calc.minCustomizationCost || 0
          const maxCost = calc.maxCustomizationCost || 0

          const breakdown: CalculationBreakdown = {
            category: 'exterior',
            projectScope: `Customization Cost (${exteriorPackageTier.toUpperCase()})`,
            formulaDescription: `Residential Built-up Area: ${calc.estimatedBuiltUpArea} sq.ft × ₹${calc.minRate?.toLocaleString('en-IN')}–₹${calc.maxRate?.toLocaleString('en-IN')}/sq.ft = ₹${minCost.toLocaleString('en-IN')}–₹${maxCost.toLocaleString('en-IN')}`,
            exteriorService: 'customization-rooms',
            exteriorPackageTier,
            customizationRooms: calc,
          }

          const pricingSnapshot: EstimatePricingSnapshot = {
            minPrice: minCost,
            maxPrice: maxCost,
            currency: 'INR',
            calculatedAt: now,
            configId: `ext-customization-${exteriorPackageTier}`,
            combinationKey: `exterior__customization-rooms__${exteriorPackageTier}`,
          }

          return {
            pricingConfigured: calc.pricingConfigured ?? true,
            minPrice: minCost,
            maxPrice: maxCost,
            currency: 'INR',
            configId: `ext-customization-${exteriorPackageTier}`,
            snapshot: pricingSnapshot,
            breakdown,
            message: calc.message,
          }
        }

        if (exteriorService === 'construction-cost') {
          const rates = await getExteriorConstructionRatesServer()
          const calc = calculateConstructionCost({
            totalSquareFootage: exteriorTotalArea || 0,
            packageTier: exteriorPackageTier,
            rates,
          })

          const breakdown: CalculationBreakdown = {
            category: 'exterior',
            projectScope: `Construction Cost (${exteriorPackageTier.toUpperCase()})`,
            formulaDescription: `${calc.totalSquareFootage} sq.ft × ₹${calc.minRate.toLocaleString('en-IN')}–₹${calc.maxRate.toLocaleString('en-IN')}/sq.ft (Includes full architectural design)`,
            exteriorService: 'construction-cost',
            exteriorPackageTier,
            constructionCost: calc,
          }

          const pricingSnapshot: EstimatePricingSnapshot = {
            minPrice: calc.minQuotation,
            maxPrice: calc.maxQuotation,
            currency: 'INR',
            calculatedAt: now,
            configId: `ext-construction-${exteriorPackageTier}`,
            combinationKey: `exterior__construction-cost__${exteriorPackageTier}`,
          }

          return {
            pricingConfigured: true,
            minPrice: calc.minQuotation,
            maxPrice: calc.maxQuotation,
            currency: 'INR',
            configId: `ext-construction-${exteriorPackageTier}`,
            snapshot: pricingSnapshot,
            breakdown,
          }
        }

        if (exteriorService === 'design-cost') {
          const packages = await getExteriorDesignPackagesServer()
          const designRes = calculateDesignCost({
            totalSquareFootage: exteriorTotalArea || 0,
            packageTier: exteriorPackageTier,
            packages,
          })

          if (!designRes.pricingConfigured || !designRes.calculation) {
            return {
              pricingConfigured: false,
              minPrice: 0,
              maxPrice: 0,
              currency: 'INR',
              message:
                designRes.message ||
                'Please enter a valid positive project square footage greater than zero.',
            }
          }

          const calc = designRes.calculation
          const rateDesc =
            calc.minRate === calc.maxRate
              ? `₹${calc.minRate.toLocaleString('en-IN')}/sq.ft`
              : `₹${calc.minRate.toLocaleString('en-IN')}–₹${calc.maxRate.toLocaleString('en-IN')}/sq.ft`

          const breakdown: CalculationBreakdown = {
            category: 'exterior',
            projectScope: `Design Cost (${calc.packageName})`,
            formulaDescription: `Project Area: ${calc.totalSquareFootage.toLocaleString('en-IN')} sq.ft × ${rateDesc} = ₹${calc.minDesignFee.toLocaleString('en-IN')}–₹${calc.maxDesignFee.toLocaleString('en-IN')}`,
            exteriorService: 'design-cost',
            exteriorPackageTier,
            designCost: calc,
          }

          const pricingSnapshot: EstimatePricingSnapshot = {
            minPrice: calc.minDesignFee,
            maxPrice: calc.maxDesignFee,
            currency: 'INR',
            calculatedAt: now,
            configId: `ext-design-${exteriorPackageTier}`,
            combinationKey: `exterior__design-cost__${exteriorPackageTier}`,
          }

          return {
            pricingConfigured: true,
            minPrice: calc.minDesignFee,
            maxPrice: calc.maxDesignFee,
            currency: 'INR',
            configId: `ext-design-${exteriorPackageTier}`,
            snapshot: pricingSnapshot,
            breakdown,
          }
        }
      }

      // 1B. LEGACY EXTERIOR FLOW FALLBACK
      if (!exteriorType || !exteriorScope) {
        return {
          pricingConfigured: false,
          minPrice: 0,
          maxPrice: 0,
          currency: 'INR',
          message: 'Please complete all exterior specifications to receive an accurate ballpark.',
        }
      }

      const snapshot = await db
        .collection('exteriorPricingConfigurations')
        .where('exteriorType', '==', exteriorType)
        .where('exteriorScope', '==', exteriorScope)
        .where('finishLevel', '==', finishLevel)
        .where('isActive', '==', true)
        .limit(1)
        .get()

      if (snapshot.empty) {
        const typeLabel = EXTERIOR_TYPE_LABELS[exteriorType] || exteriorType
        const scopeLabel = EXTERIOR_SCOPE_LABELS[exteriorScope] || exteriorScope
        const finishLabel = (finishLevel && EXTERIOR_FINISH_LABELS[finishLevel]) || finishLevel || 'Standard'
        return {
          pricingConfigured: false,
          minPrice: 0,
          maxPrice: 0,
          currency: 'INR',
          message: `Architecture configuration (${typeLabel} · ${scopeLabel} · ${finishLabel}) is currently pending activation by SYLEN DESIGNS administrators.`,
        }
      }

      const doc = snapshot.docs[0]!
      const data = doc.data() as ExteriorPricingConfiguration

      const breakdown: CalculationBreakdown = {
        category: 'exterior',
        projectScope: EXTERIOR_SCOPE_LABELS[exteriorScope],
        finishLevel,
        formulaDescription: `Architecture ${EXTERIOR_TYPE_LABELS[exteriorType]} with ${EXTERIOR_SCOPE_LABELS[exteriorScope]} in ${finishLevel ? EXTERIOR_FINISH_LABELS[finishLevel] : ''}`,
      }

      const pricingSnapshot: EstimatePricingSnapshot = {
        minPrice: data.minPrice,
        maxPrice: data.maxPrice,
        currency: data.currency || 'INR',
        calculatedAt: now,
        configId: doc.id,
        combinationKey: `${exteriorType}__${exteriorScope}__${finishLevel}`,
      }

      return {
        pricingConfigured: true,
        minPrice: data.minPrice,
        maxPrice: data.maxPrice,
        currency: data.currency || 'INR',
        configId: doc.id,
        snapshot: pricingSnapshot,
        breakdown,
      }
    }

    // ----------------------------------------------------
    // CASE 2: INTERIOR — CUSTOM SPACES (13 Options)
    // ----------------------------------------------------
    if (spaceSelectionMode === 'custom') {
      if (!selectedSpaces || selectedSpaces.length === 0) {
        return {
          pricingConfigured: false,
          minPrice: 0,
          maxPrice: 0,
          currency: 'INR',
          message: 'Please select at least one architectural space to customize.',
        }
      }

      const projectMultipliers: Record<ProjectType, number> = {
        'new-space': 1.1,
        'whole-renovation': 1.0,
        'partial-renovation': 0.65,
      }

      const finishMultipliers: Record<FinishLevel, number> = {
        essential: 0.75,
        premium: 1.0,
        luxury: 1.55,
      }

      const scopeFactor = (projectType && projectMultipliers[projectType]) || 1.0
      const finishFactor = (finishLevel && finishMultipliers[finishLevel]) || 1.0

      const spacesSnap = await db.collection('customSpaces').get()
      const spacesMap = new Map<string, { baseMin: number; baseMax: number; name: string }>()

      if (!spacesSnap.empty) {
        spacesSnap.forEach((doc) => {
          const d = doc.data()
          spacesMap.set(doc.id, {
            baseMin: d.baseMinPrice || 150_000,
            baseMax: d.baseMaxPrice || 280_000,
            name: d.name || doc.id,
          })
        })
      }

      const { selectedRooms, instances, totalArea } = buildInteriorRoomInstances(
        selectedSpaces,
        interiorRoomQuantities,
        finishLevel,
        interiorCustomDimensions
      )

      const spaceBreakdown: Array<{
        id: CustomSpaceId
        name: string
        minPrice: number
        maxPrice: number
      }> = []

      let rawTotalMin = 0
      let rawTotalMax = 0

      // Calculate price for each individual room instance
      for (const inst of instances) {
        const customDef = spacesMap.get(inst.spaceId)
        const fallbackDef = getCustomSpaceById(inst.spaceId)
        const baseMin = customDef?.baseMin || fallbackDef?.baseMinPrice || inst.baseMinPrice || 150_000
        const baseMax = customDef?.baseMax || fallbackDef?.baseMaxPrice || inst.baseMaxPrice || 280_000

        const calculatedMin = Math.round((baseMin * scopeFactor * finishFactor) / 25_000) * 25_000
        const calculatedMax = Math.round((baseMax * scopeFactor * finishFactor) / 25_000) * 25_000

        inst.baseMinPrice = calculatedMin
        inst.baseMaxPrice = calculatedMax

        rawTotalMin += calculatedMin
        rawTotalMax += calculatedMax
      }

      // Populate aggregated selectedRooms pricing & breakdown
      for (const room of selectedRooms) {
        let roomMin = 0
        let roomMax = 0
        for (const inst of room.instances) {
          roomMin += inst.baseMinPrice
          roomMax += inst.baseMaxPrice
        }
        room.minPrice = roomMin
        room.maxPrice = roomMax

        spaceBreakdown.push({
          id: room.spaceId,
          name: room.quantity > 1 ? `${room.name} (×${room.quantity})` : room.name,
          minPrice: roomMin,
          maxPrice: roomMax,
        })
      }

      const totalRoomsCount = instances.length

      let discountPercent = 0
      if (totalRoomsCount >= 10) {
        discountPercent = 12
      } else if (totalRoomsCount >= 6) {
        discountPercent = 10
      } else if (totalRoomsCount >= 3) {
        discountPercent = 5
      }

      const discountFactor = 1 - discountPercent / 100
      const finalMinPrice = Math.round((rawTotalMin * discountFactor) / 50_000) * 50_000
      const finalMaxPrice = Math.round((rawTotalMax * discountFactor) / 50_000) * 50_000

      const breakdown: CalculationBreakdown = {
        category: 'interior',
        mode: 'custom',
        selectedSpaces: spaceBreakdown,
        spacesCount: totalRoomsCount,
        combinationDiscountPercent: discountPercent,
        interiorSelectedRooms: selectedRooms,
        interiorRoomInstances: instances,
        interiorTotalArea: totalArea,
        projectScope: PROJECT_TYPE_LABELS[projectType],
        finishLevel,
        formulaDescription: `Custom interior assembly of ${totalRoomsCount} rooms across ${selectedSpaces.length} space types (${spaceBreakdown.map((s) => s.name).join(', ')}) with ${discountPercent > 0 ? `${discountPercent}% multi-room consolidation efficiency` : 'standard room rates'}.`,
      }

      const pricingSnapshot: EstimatePricingSnapshot = {
        minPrice: finalMinPrice,
        maxPrice: finalMaxPrice,
        currency: 'INR',
        calculatedAt: now,
      }

      return {
        pricingConfigured: true,
        minPrice: finalMinPrice,
        maxPrice: finalMaxPrice,
        currency: 'INR',
        snapshot: pricingSnapshot,
        breakdown,
      }
    }

    // ----------------------------------------------------
    // CASE 3: INTERIOR — STANDARD PROPERTY TYPE (1-4 BHK+)
    // ----------------------------------------------------
    if (!propertyType) {
      return {
        pricingConfigured: false,
        minPrice: 0,
        maxPrice: 0,
        currency: 'INR',
        message: 'Please choose a standard property type or customize individual spaces.',
      }
    }

    const snapshot = await db
      .collection('pricingConfigurations')
      .where('propertyType', '==', propertyType)
      .where('projectType', '==', projectType)
      .where('finishLevel', '==', finishLevel)
      .where('isActive', '==', true)
      .limit(1)
      .get()

    if (snapshot.empty) {
      return {
        pricingConfigured: false,
        minPrice: 0,
        maxPrice: 0,
        currency: 'INR',
        message:
          'This specific space and finish combination has not yet been activated by SYLEN DESIGNS administrators.',
      }
    }

    const doc = snapshot.docs[0]!
    const data = doc.data() as PricingConfiguration

    const breakdown: CalculationBreakdown = {
      category: 'interior',
      mode: 'standard',
      propertyType,
      projectScope: (projectType && PROJECT_TYPE_LABELS[projectType]) || 'Standard Interior',
      finishLevel,
      formulaDescription: `Standard interior ${propertyType || ''} for ${(projectType && PROJECT_TYPE_LABELS[projectType]) || ''} in ${(finishLevel && FINISH_LEVEL_LABELS[finishLevel]) || ''}`,
    }

    const pricingSnapshot: EstimatePricingSnapshot = {
      minPrice: data.minPrice,
      maxPrice: data.maxPrice,
      currency: data.currency || 'INR',
      calculatedAt: now,
      configId: doc.id,
      combinationKey: `${propertyType}__${projectType}__${finishLevel}`,
    }

    return {
      pricingConfigured: true,
      minPrice: data.minPrice,
      maxPrice: data.maxPrice,
      currency: data.currency || 'INR',
      configId: doc.id,
      snapshot: pricingSnapshot,
      breakdown,
    }
  } catch (error) {
    console.warn('Notice querying live pricingConfigurations from Firestore, using baseline defaults:', error)
    if (projectCategory === 'interior' && propertyType && projectType && finishLevel) {
      const baseline = generateBaselinePricingMatrix({ isActive: true }).find(
        (c) => c.propertyType === propertyType && c.projectType === projectType && c.finishLevel === finishLevel
      )
      if (baseline) {
        const breakdown: CalculationBreakdown = {
          category: 'interior',
          mode: 'standard',
          propertyType,
          projectScope: (projectType && PROJECT_TYPE_LABELS[projectType]) || 'Standard Interior',
          finishLevel,
          formulaDescription: `Standard interior ${propertyType} for ${PROJECT_TYPE_LABELS[projectType]} in ${FINISH_LEVEL_LABELS[finishLevel]}`,
        }
        return {
          pricingConfigured: true,
          minPrice: baseline.minPrice,
          maxPrice: baseline.maxPrice,
          currency: 'INR',
          breakdown,
        }
      }
    }
    return {
      pricingConfigured: false,
      minPrice: 0,
      maxPrice: 0,
      currency: 'INR',
      message: 'Unable to retrieve pricing at this moment.',
    }
  }
}
