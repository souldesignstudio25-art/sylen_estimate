import { getAdminDb } from '@/lib/firebase/admin'
import type { FinishLevel, ProjectType, PropertyType, PricingConfiguration } from '@/types'

export const PROPERTY_TYPES: PropertyType[] = ['1 BHK', '2 BHK', '3 BHK', '4 BHK+']
export const PROJECT_TYPES: ProjectType[] = ['new-space', 'whole-renovation', 'partial-renovation']
export const FINISH_LEVELS: FinishLevel[] = ['essential', 'premium', 'luxury']

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  'new-space': 'Designing a new space',
  'whole-renovation': 'Renovating the whole space',
  'partial-renovation': 'Renovating part of it',
}

export const FINISH_LEVEL_LABELS: Record<FinishLevel, string> = {
  essential: 'Essential — Everyday Quality',
  premium: 'Premium — Refined Finishes',
  luxury: 'Luxury — Full Customisation',
}

export interface PricingCombinationMeta {
  key: string
  propertyType: PropertyType
  projectType: ProjectType
  finishLevel: FinishLevel
  label: string
}

export interface PricingCompletenessStats {
  total: number // 36
  configured: number // has document in firestore
  active: number // isActive === true
  inactive: number // isActive === false (drafts)
  missing: number // total - configured
  isComplete: boolean // active === 36
  missingCombinations: PricingCombinationMeta[]
}

/**
 * Returns the exhaustive list of all 36 valid permutations
 */
export function getAll36Combinations(): PricingCombinationMeta[] {
  const combinations: PricingCombinationMeta[] = []
  for (const propertyType of PROPERTY_TYPES) {
    for (const projectType of PROJECT_TYPES) {
      for (const finishLevel of FINISH_LEVELS) {
        const key = `${propertyType}__${projectType}__${finishLevel}`
        const label = `${propertyType} · ${PROJECT_TYPE_LABELS[projectType]} · ${FINISH_LEVEL_LABELS[finishLevel]}`
        combinations.push({ key, propertyType, projectType, finishLevel, label })
      }
    }
  }
  return combinations
}

/**
 * Computes live completeness metrics comparing current Firestore documents against all 36 combinations
 */
export function computePricingCompleteness(
  configs: PricingConfiguration[]
): PricingCompletenessStats {
  const all36 = getAll36Combinations()
  const existingMap = new Map<string, PricingConfiguration>()

  for (const c of configs) {
    const key = `${c.propertyType}__${c.projectType}__${c.finishLevel}`
    // If multiple documents exist, prioritize active one
    if (!existingMap.has(key) || (!existingMap.get(key)!.isActive && c.isActive)) {
      existingMap.set(key, c)
    }
  }

  let activeCount = 0
  let inactiveCount = 0
  const missingCombinations: PricingCombinationMeta[] = []

  for (const comb of all36) {
    const found = existingMap.get(comb.key)
    if (!found) {
      missingCombinations.push(comb)
    } else if (found.isActive) {
      activeCount++
    } else {
      inactiveCount++
    }
  }

  const configuredCount = existingMap.size
  const missingCount = all36.length - configuredCount

  return {
    total: 36,
    configured: configuredCount,
    active: activeCount,
    inactive: inactiveCount,
    missing: missingCount,
    isComplete: activeCount === 36,
    missingCombinations,
  }
}

export interface PricingResult {
  pricingConfigured: boolean
  minPrice: number
  maxPrice: number
  currency: string
  message?: string
  configId?: string
}

export function isValidPropertyType(val: unknown): val is PropertyType {
  return typeof val === 'string' && PROPERTY_TYPES.includes(val as PropertyType)
}

export function isValidProjectType(val: unknown): val is ProjectType {
  return typeof val === 'string' && PROJECT_TYPES.includes(val as ProjectType)
}

export function isValidFinishLevel(val: unknown): val is FinishLevel {
  return typeof val === 'string' && FINISH_LEVELS.includes(val as FinishLevel)
}

/**
 * Server-side dynamic estimation calculation directly from Cloud Firestore.
 * Strictly queries for active configurations (isActive === true).
 * Inactive drafts or missing combinations return pricingConfigured = false.
 */
export async function calculateEstimateServer(
  propertyType: PropertyType,
  projectType: ProjectType,
  finishLevel: FinishLevel
): Promise<PricingResult> {
  const db = getAdminDb()

  if (!db) {
    return {
      pricingConfigured: false,
      minPrice: 0,
      maxPrice: 0,
      currency: 'INR',
      message: 'Database connection is pending configuration. Please contact the administrator.',
    }
  }

  try {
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
        message: 'This specific space and finish combination has not yet been activated by SYLEN DESIGNS administrators.',
      }
    }

    const doc = snapshot.docs[0]!
    const data = doc.data() as PricingConfiguration

    return {
      pricingConfigured: true,
      minPrice: data.minPrice,
      maxPrice: data.maxPrice,
      currency: data.currency || 'INR',
      configId: doc.id,
    }
  } catch (error) {
    console.error('Error fetching dynamic pricing configuration:', error)
    return {
      pricingConfigured: false,
      minPrice: 0,
      maxPrice: 0,
      currency: 'INR',
      message: 'Unable to retrieve pricing at this moment.',
    }
  }
}

/**
 * Generates all 36 baseline configurations.
 * ALWAYS creates configurations as INACTIVE DRAFTS (isActive: false) by default.
 * Administrators must review and explicitly activate them.
 */
export function generateBaselinePricingMatrix(options?: { isActive?: boolean }): Omit<PricingConfiguration, 'id'>[] {
  const isActive = options?.isActive !== undefined ? options.isActive : false

  const baseAnchor = { min: 1_000_000, max: 1_400_000 } // 2 BHK, whole renovation, premium anchor

  const propertyMultipliers: Record<PropertyType, number> = {
    '1 BHK': 0.68,
    '2 BHK': 1.0,
    '3 BHK': 1.42,
    '4 BHK+': 1.9,
  }

  const projectMultipliers: Record<ProjectType, number> = {
    'new-space': 1.1,
    'whole-renovation': 1.0,
    'partial-renovation': 0.55,
  }

  const finishMultipliers: Record<FinishLevel, number> = {
    essential: 0.75,
    premium: 1.0,
    luxury: 1.55,
  }

  const matrix: Omit<PricingConfiguration, 'id'>[] = []
  const now = new Date().toISOString()

  for (const propertyType of PROPERTY_TYPES) {
    for (const projectType of PROJECT_TYPES) {
      for (const finishLevel of FINISH_LEVELS) {
        const factor =
          propertyMultipliers[propertyType] *
          projectMultipliers[projectType] *
          finishMultipliers[finishLevel]

        const minPrice = Math.round((baseAnchor.min * factor) / 50_000) * 50_000
        const maxPrice = Math.round((baseAnchor.max * factor) / 50_000) * 50_000

        matrix.push({
          propertyType,
          projectType,
          finishLevel,
          minPrice,
          maxPrice,
          currency: 'INR',
          isActive, // Inactive draft by default
          createdAt: now,
          updatedAt: now,
          updatedBy: 'System Seed Draft',
        })
      }
    }
  }

  return matrix
}
