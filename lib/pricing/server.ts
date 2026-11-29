import { getAdminDb } from '@/lib/firebase/admin'
import { getCustomSpaceById } from '@/lib/spaces/defaults'
import {
  EXTERIOR_FINISH_LABELS,
  EXTERIOR_SCOPE_LABELS,
  EXTERIOR_TYPE_LABELS,
  FINISH_LEVEL_LABELS,
  PROJECT_TYPE_LABELS,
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
    projectType = 'whole-renovation',
    exteriorType,
    exteriorScope,
    finishLevel,
  } = params

  try {
    // ----------------------------------------------------
    // CASE 1: EXTERIOR ARCHITECTURE
    // ----------------------------------------------------
    if (projectCategory === 'exterior') {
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
        const finishLabel = EXTERIOR_FINISH_LABELS[finishLevel] || finishLevel
        return {
          pricingConfigured: false,
          minPrice: 0,
          maxPrice: 0,
          currency: 'INR',
          message: `Exterior configuration (${typeLabel} · ${scopeLabel} · ${finishLabel}) is currently pending activation by SYLEN DESIGNS administrators.`,
        }
      }

      const doc = snapshot.docs[0]!
      const data = doc.data() as ExteriorPricingConfiguration

      const breakdown: CalculationBreakdown = {
        category: 'exterior',
        projectScope: EXTERIOR_SCOPE_LABELS[exteriorScope],
        finishLevel,
        formulaDescription: `Exterior ${EXTERIOR_TYPE_LABELS[exteriorType]} with ${EXTERIOR_SCOPE_LABELS[exteriorScope]} in ${EXTERIOR_FINISH_LABELS[finishLevel]}`,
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

      const scopeFactor = projectMultipliers[projectType] || 1.0
      const finishFactor = finishMultipliers[finishLevel] || 1.0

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

      const spaceBreakdown: Array<{
        id: CustomSpaceId
        name: string
        minPrice: number
        maxPrice: number
      }> = []

      let rawTotalMin = 0
      let rawTotalMax = 0

      for (const spaceId of selectedSpaces) {
        const customDef = spacesMap.get(spaceId)
        const fallbackDef = getCustomSpaceById(spaceId)
        const name = customDef?.name || fallbackDef?.name || spaceId
        const baseMin = customDef?.baseMin || fallbackDef?.baseMinPrice || 150_000
        const baseMax = customDef?.baseMax || fallbackDef?.baseMaxPrice || 280_000

        const calculatedMin = Math.round((baseMin * scopeFactor * finishFactor) / 25_000) * 25_000
        const calculatedMax = Math.round((baseMax * scopeFactor * finishFactor) / 25_000) * 25_000

        spaceBreakdown.push({
          id: spaceId,
          name,
          minPrice: calculatedMin,
          maxPrice: calculatedMax,
        })

        rawTotalMin += calculatedMin
        rawTotalMax += calculatedMax
      }

      let discountPercent = 0
      if (selectedSpaces.length >= 10) {
        discountPercent = 12
      } else if (selectedSpaces.length >= 6) {
        discountPercent = 10
      } else if (selectedSpaces.length >= 3) {
        discountPercent = 5
      }

      const discountFactor = 1 - discountPercent / 100
      const finalMinPrice = Math.round((rawTotalMin * discountFactor) / 50_000) * 50_000
      const finalMaxPrice = Math.round((rawTotalMax * discountFactor) / 50_000) * 50_000

      const breakdown: CalculationBreakdown = {
        category: 'interior',
        mode: 'custom',
        selectedSpaces: spaceBreakdown,
        spacesCount: selectedSpaces.length,
        combinationDiscountPercent: discountPercent,
        projectScope: PROJECT_TYPE_LABELS[projectType],
        finishLevel,
        formulaDescription: `Custom interior assembly of ${selectedSpaces.length} spaces (${spaceBreakdown.map((s) => s.name).join(', ')}) with ${discountPercent > 0 ? `${discountPercent}% multi-space consolidation efficiency` : 'standard room rates'}.`,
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
      projectScope: PROJECT_TYPE_LABELS[projectType],
      finishLevel,
      formulaDescription: `Standard interior ${propertyType} for ${PROJECT_TYPE_LABELS[projectType]} in ${FINISH_LEVEL_LABELS[finishLevel]}`,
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
    console.error('Error fetching dynamic pricing calculation:', error)
    return {
      pricingConfigured: false,
      minPrice: 0,
      maxPrice: 0,
      currency: 'INR',
      message: 'Unable to retrieve pricing at this moment.',
    }
  }
}
