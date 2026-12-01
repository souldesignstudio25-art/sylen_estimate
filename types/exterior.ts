export type ExteriorServiceType = 'customization-rooms' | 'construction-cost' | 'design-cost'

export interface ExteriorServiceConfig {
  id: ExteriorServiceType
  name: string
  subtitle: string
  description: string
  badge: string
  displayOrder: number
  isActive: boolean
  imageUrl?: string | null
  cloudinaryPublicId?: string | null
  altText?: string | null
  imageWidth?: number | null
  imageHeight?: number | null
  imageBytes?: number | null
  updatedAt?: string
  updatedBy?: string
}

export type ExteriorPackageTier = 'basic' | 'standard' | 'premium'

export type SpaceCoverageClassification = 'enclosed' | 'covered' | 'partially_covered' | 'open_to_sky'

// 14 Room types for Customization Rooms
export interface ExteriorRoomSpec {
  id: string
  name: string
  description?: string
  displayOrder: number
  basicArea: number // in sq.ft
  standardArea: number
  premiumArea: number
  defaultCoverage: SpaceCoverageClassification
  supportsCoverageToggle: boolean // true for Courtyard & Patio
  isActive: boolean
  isSystem: boolean
  createdAt?: string
  updatedAt?: string
}

export interface SelectedRoomItem {
  roomId: string
  name: string
  quantity: number
  coverage?: SpaceCoverageClassification
  isCustomDimension: boolean
  customLength?: number
  customWidth?: number
  areaPerUnit: number
  totalArea: number
  isEnclosed: boolean
  isCovered: boolean
  isOpenToSky: boolean
}

export interface AreaCalculationSettings {
  wallCirculationAllowancePercent: number // Default 20 (range 10-30)
  openToSkyContributionPercent: number // Default 0 or admin configurable
  partiallyCoveredContributionPercent: number // Default 50
  coveredContributionPercent: number // Default 100
  enclosedContributionPercent: number // Default 100
  updatedAt?: string
  updatedBy?: string
}

export interface ExteriorCustomizationRateConfig {
  id?: string
  packageTier: ExteriorPackageTier
  packageName: string
  minRate: number // ₹/sq.ft
  maxRate: number // ₹/sq.ft
  description?: string
  displayOrder?: number
  isActive: boolean
  updatedAt?: string
  updatedBy?: string
}

export interface ExteriorConstructionRateConfig {
  id?: string
  packageTier: ExteriorPackageTier
  packageName: string
  minRate: number // ₹/sq.ft
  maxRate: number // ₹/sq.ft
  isActive: boolean
  updatedAt?: string
  updatedBy?: string
}

export interface ExteriorDesignPackageConfig {
  id?: string
  packageTier: ExteriorPackageTier
  packageName: string
  minRate: number // ₹/sq.ft
  maxRate: number // ₹/sq.ft
  deliverables: string[]
  description: string
  isActive: boolean
  displayOrder: number
  updatedAt?: string
  updatedBy?: string
}

export interface CustomizationRoomsCalculation {
  selectedRooms: SelectedRoomItem[]
  packageTier: ExteriorPackageTier
  totalRoomsCount: number
  netRoomArea: number
  enclosedArea: number
  coveredArea: number
  openToSkyArea: number
  chargeableAreaBeforeAllowance: number
  allowancePercent: number
  wallCirculationAllowanceArea: number
  estimatedBuiltUpArea: number
  minRate?: number
  maxRate?: number
  minCustomizationCost?: number
  maxCustomizationCost?: number
  pricingConfigured?: boolean
  message?: string
}

export interface ConstructionCostCalculation {
  totalSquareFootage: number
  packageTier: ExteriorPackageTier
  minRate: number
  maxRate: number
  minQuotation: number
  maxQuotation: number
}

export interface DesignCostCalculation {
  packageTier: ExteriorPackageTier
  packageName: string
  totalSquareFootage: number // Customer-entered project area (sq.ft)
  /** @deprecated Legacy administrator-assigned area retained only for reading historical estimates */
  assignedArea?: number
  minRate: number
  maxRate: number
  minDesignFee: number
  maxDesignFee: number
  deliverables: string[]
}

export interface ExteriorEstimateCalculationResult {
  serviceType: ExteriorServiceType
  packageTier: ExteriorPackageTier
  customizationRooms?: CustomizationRoomsCalculation
  constructionCost?: ConstructionCostCalculation
  designCost?: DesignCostCalculation
  pricingConfigured: boolean
  message?: string
}
