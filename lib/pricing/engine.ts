import type {
  CalculationBreakdown,
  CustomSpaceId,
  EstimatePricingSnapshot,
  ExteriorPackageTier,
  ExteriorPricingConfiguration,
  ExteriorProjectType,
  ExteriorScope,
  ExteriorServiceType,
  FinishLevel,
  PricingConfiguration,
  ProjectCategory,
  ProjectType,
  PropertyType,
  SpaceCoverageClassification,
  SpaceSelectionMode,
} from '@/types'

// ==========================================
// INTERIOR CONSTANTS & LABELS
// ==========================================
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

// ==========================================
// EXTERIOR CONSTANTS & LABELS
// ==========================================
export const EXTERIOR_PROJECT_TYPES: ExteriorProjectType[] = [
  'facade-elevation',
  'villa-exterior',
  'landscape-outdoor',
  'structural-extension',
]

export const EXTERIOR_TYPE_LABELS: Record<ExteriorProjectType, string> = {
  'facade-elevation': 'Facade & Front Elevation Redesign',
  'villa-exterior': 'Complete Villa / House Architecture',
  'landscape-outdoor': 'Landscape, Compound & Outdoor Spaces',
  'structural-extension': 'Structural Extension & Addition',
}

export const EXTERIOR_SCOPES: ExteriorScope[] = [
  'elevation-aesthetic',
  'comprehensive-renovation',
  'full-construction',
]

export const EXTERIOR_SCOPE_LABELS: Record<ExteriorScope, string> = {
  'elevation-aesthetic': 'Elevation & Surface Aesthetics Only',
  'comprehensive-renovation': 'Comprehensive Architectural Renovation',
  'full-construction': 'Ground-up / Full Architecture Construction',
}

export const EXTERIOR_FINISH_LABELS: Record<FinishLevel, string> = {
  essential: 'Essential — Durable All-Weather Quality',
  premium: 'Premium — Architectural Cladding & Accents',
  luxury: 'Luxury — Bespoke Stone & Louvered Architecture',
}

// ==========================================
// INTERIOR 36 COMBINATIONS
// ==========================================
export interface PricingCombinationMeta {
  key: string
  propertyType: PropertyType
  projectType: ProjectType
  finishLevel: FinishLevel
  label: string
}

export interface PricingCompletenessStats {
  total: number // 36
  configured: number
  active: number
  inactive: number
  missing: number
  isComplete: boolean
  missingCombinations: PricingCombinationMeta[]
}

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

export function computePricingCompleteness(
  configs: PricingConfiguration[]
): PricingCompletenessStats {
  const all36 = getAll36Combinations()
  const existingMap = new Map<string, PricingConfiguration>()

  for (const c of configs) {
    const key = `${c.propertyType}__${c.projectType}__${c.finishLevel}`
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

// ==========================================
// EXTERIOR 36 COMBINATIONS
// ==========================================
export interface ExteriorCombinationMeta {
  key: string
  exteriorType: ExteriorProjectType
  exteriorScope: ExteriorScope
  finishLevel: FinishLevel
  label: string
}

export interface ExteriorCompletenessStats {
  total: number // 36
  configured: number
  active: number
  inactive: number
  missing: number
  isComplete: boolean
  missingCombinations: ExteriorCombinationMeta[]
}

export function getAll36ExteriorCombinations(): ExteriorCombinationMeta[] {
  const combinations: ExteriorCombinationMeta[] = []
  for (const exteriorType of EXTERIOR_PROJECT_TYPES) {
    for (const exteriorScope of EXTERIOR_SCOPES) {
      for (const finishLevel of FINISH_LEVELS) {
        const key = `${exteriorType}__${exteriorScope}__${finishLevel}`
        const label = `${EXTERIOR_TYPE_LABELS[exteriorType]} · ${EXTERIOR_SCOPE_LABELS[exteriorScope]} · ${EXTERIOR_FINISH_LABELS[finishLevel]}`
        combinations.push({ key, exteriorType, exteriorScope, finishLevel, label })
      }
    }
  }
  return combinations
}

export function computeExteriorPricingCompleteness(
  configs: ExteriorPricingConfiguration[]
): ExteriorCompletenessStats {
  const all36 = getAll36ExteriorCombinations()
  const existingMap = new Map<string, ExteriorPricingConfiguration>()

  for (const c of configs) {
    const key = `${c.exteriorType}__${c.exteriorScope}__${c.finishLevel}`
    if (!existingMap.has(key) || (!existingMap.get(key)!.isActive && c.isActive)) {
      existingMap.set(key, c)
    }
  }

  let activeCount = 0
  let inactiveCount = 0
  const missingCombinations: ExteriorCombinationMeta[] = []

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

// ==========================================
// CALCULATION TYPES
// ==========================================
export interface PricingCalculationResult {
  pricingConfigured: boolean
  minPrice: number
  maxPrice: number
  currency: string
  message?: string
  configId?: string
  snapshot?: EstimatePricingSnapshot
  breakdown?: CalculationBreakdown
}

export interface EstimationParameters {
  projectCategory: ProjectCategory
  spaceSelectionMode?: SpaceSelectionMode
  propertyType?: PropertyType
  selectedSpaces?: CustomSpaceId[]
  // Interior Multi-Room Quantity Support
  interiorRoomQuantities?: Record<string, number>
  interiorSelectedRooms?: import('@/types').InteriorRoomSelection[]
  interiorRoomInstances?: import('@/types').InteriorRoomInstance[]
  interiorTotalArea?: number
  interiorCustomDimensions?: Record<string, { length?: number; width?: number; area?: number }>
  projectType?: ProjectType
  exteriorType?: ExteriorProjectType
  exteriorScope?: ExteriorScope
  finishLevel?: FinishLevel
  // Exterior Three-Service System
  exteriorService?: ExteriorServiceType
  exteriorPackageTier?: ExteriorPackageTier
  exteriorTotalArea?: number
  exteriorSelectedRooms?: Array<{
    roomId: string
    quantity: number
    coverage?: SpaceCoverageClassification
    isCustomDimension?: boolean
    customLength?: number
    customWidth?: number
  }>
}

// ==========================================
// BASELINE MATRIX GENERATORS
// ==========================================

/**
 * Baseline 36 Interior Configurations
 */
export function generateBaselinePricingMatrix(options?: {
  isActive?: boolean
}): Omit<PricingConfiguration, 'id'>[] {
  const isActive = options?.isActive !== undefined ? options.isActive : false
  const baseAnchor = { min: 1_000_000, max: 1_400_000 }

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
          isActive,
          createdAt: now,
          updatedAt: now,
          updatedBy: 'System Seed Draft',
        })
      }
    }
  }

  return matrix
}

/**
 * Baseline 36 Exterior Configurations
 */
export function generateBaselineExteriorPricingMatrix(options?: {
  isActive?: boolean
}): Omit<ExteriorPricingConfiguration, 'id'>[] {
  const isActive = options?.isActive !== undefined ? options.isActive : false
  const baseAnchor = { min: 1_400_000, max: 2_200_000 }

  const typeMultipliers: Record<ExteriorProjectType, number> = {
    'facade-elevation': 0.7,
    'villa-exterior': 1.0,
    'landscape-outdoor': 0.55,
    'structural-extension': 1.35,
  }

  const scopeMultipliers: Record<ExteriorScope, number> = {
    'elevation-aesthetic': 0.6,
    'comprehensive-renovation': 1.0,
    'full-construction': 1.65,
  }

  const finishMultipliers: Record<FinishLevel, number> = {
    essential: 0.75,
    premium: 1.0,
    luxury: 1.55,
  }

  const matrix: Omit<ExteriorPricingConfiguration, 'id'>[] = []
  const now = new Date().toISOString()

  for (const exteriorType of EXTERIOR_PROJECT_TYPES) {
    for (const exteriorScope of EXTERIOR_SCOPES) {
      for (const finishLevel of FINISH_LEVELS) {
        const factor =
          typeMultipliers[exteriorType] *
          scopeMultipliers[exteriorScope] *
          finishMultipliers[finishLevel]

        const minPrice = Math.round((baseAnchor.min * factor) / 50_000) * 50_000
        const maxPrice = Math.round((baseAnchor.max * factor) / 50_000) * 50_000

        matrix.push({
          exteriorType,
          exteriorScope,
          finishLevel,
          minPrice,
          maxPrice,
          currency: 'INR',
          isActive,
          createdAt: now,
          updatedAt: now,
          updatedBy: 'System Seed Draft',
        })
      }
    }
  }

  return matrix
}
