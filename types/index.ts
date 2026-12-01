export * from './exterior'
export * from './super-admin'
import type {
  ConstructionCostCalculation,
  CustomizationRoomsCalculation,
  DesignCostCalculation,
  ExteriorEstimateCalculationResult,
  ExteriorPackageTier,
  ExteriorServiceType,
  SelectedRoomItem,
} from './exterior'

export type ProjectCategory = 'interior' | 'exterior'
export type SpaceSelectionMode = 'standard' | 'custom'

export type PropertyType = '1 BHK' | '2 BHK' | '3 BHK' | '4 BHK+'
export type ProjectType = 'new-space' | 'whole-renovation' | 'partial-renovation'
export type FinishLevel = 'essential' | 'premium' | 'luxury'

// Exactly 13 Custom Space Types in required order
export type CustomSpaceId =
  | 'living_room'
  | 'bedroom'
  | 'master_bedroom'
  | 'bathroom'
  | 'dressing_room'
  | 'dining'
  | 'open_kitchen'
  | 'kitchen'
  | 'utility'
  | 'prayer_room'
  | 'stair'
  | 'courtyard'
  | 'vanity'
  | (string & {})

export interface CustomSpaceItem {
  id: CustomSpaceId
  name: string
  subtitle: string
  description: string
  order: number
  isActive: boolean
  baseMinPrice?: number
  baseMaxPrice?: number
  iconName?: string
  imageUrl?: string
  updatedAt?: string
  updatedBy?: string
}

// Interior Room Instance & Selection Models for Multiple Quantities
export interface InteriorRoomInstance {
  instanceId: string // Unique identifier, e.g. "living_room_1", "kitchen_2"
  spaceId: CustomSpaceId
  name: string // "Living Room 1", "Kitchen 1", "Kitchen 2"
  baseSpaceName: string // "Living Room (Hall)", "Kitchen"
  instanceIndex: number // 1, 2, ...
  length?: number
  width?: number
  area: number // sq.ft
  isCustomDimension?: boolean
  baseMinPrice: number
  baseMaxPrice: number
}

export interface InteriorRoomSelection {
  spaceId: CustomSpaceId
  name: string
  quantity: number
  areaPerUnit: number
  totalArea: number
  instances: InteriorRoomInstance[]
  minPrice: number
  maxPrice: number
}

// Unified Estimator Option Model (Interior & Exterior)
export type OptionCategory = 'interior' | 'exterior'
export type ExteriorOptionGroup = 'type' | 'scope'

export interface EstimatorOptionItem {
  id: string
  slug: string
  category: OptionCategory
  group?: ExteriorOptionGroup
  name: string
  subtitle?: string
  description: string
  imageUrl?: string
  displayOrder: number
  baseMinPrice?: number
  baseMaxPrice?: number
  isActive: boolean
  isArchived?: boolean
  createdAt: string
  updatedAt: string
  createdBy?: string
  updatedBy?: string
}

// Exterior specific options
export type ExteriorProjectType =
  | 'facade-elevation'
  | 'villa-exterior'
  | 'landscape-outdoor'
  | 'structural-extension'
  | (string & {})

export type ExteriorScope =
  | 'elevation-aesthetic'
  | 'comprehensive-renovation'
  | 'full-construction'
  | (string & {})

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Follow-up Required'
  | 'Consultation Scheduled'
  | 'Proposal Sent'
  | 'Converted'
  | 'Closed'
  | 'Not Interested'

export type AdminRole = 'Super Admin' | 'Admin' | 'Manager'

export interface PricingConfiguration {
  id?: string
  propertyType: PropertyType
  projectType: ProjectType
  finishLevel: FinishLevel
  minPrice: number
  maxPrice: number
  currency: string
  isActive: boolean
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface ExteriorPricingConfiguration {
  id?: string
  exteriorType: ExteriorProjectType
  exteriorScope: ExteriorScope
  finishLevel: FinishLevel
  minPrice: number
  maxPrice: number
  currency: string
  isActive: boolean
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface CustomSpaceRateConfiguration {
  id?: string
  spaceId: CustomSpaceId
  projectType: ProjectType
  finishLevel: FinishLevel
  minPrice: number
  maxPrice: number
  currency: string
  isActive: boolean
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface CustomerSubmission {
  fullName: string
  country: string
  countryCode: string
  mobileNumber: string
  e164PhoneNumber: string
  email?: string
  projectCategory: ProjectCategory
  spaceSelectionMode?: SpaceSelectionMode
  propertyType?: PropertyType
  selectedSpaces?: CustomSpaceId[]
  // Interior Multi-Room Quantity Support
  interiorRoomQuantities?: Record<string, number>
  interiorSelectedRooms?: InteriorRoomSelection[]
  interiorRoomInstances?: InteriorRoomInstance[]
  interiorTotalArea?: number
  projectType?: ProjectType
  exteriorType?: ExteriorProjectType
  exteriorScope?: ExteriorScope
  finishLevel?: FinishLevel
  // Exterior Three-Service Fields
  exteriorService?: ExteriorServiceType
  exteriorPackageTier?: ExteriorPackageTier
  exteriorTotalArea?: number
  exteriorSelectedRooms?: SelectedRoomItem[]
}

export interface EstimatePricingSnapshot {
  minPrice: number
  maxPrice: number
  currency: string
  calculatedAt: string
  configId?: string
  combinationKey?: string
}

export interface CalculationBreakdown {
  category: ProjectCategory
  mode?: SpaceSelectionMode
  propertyType?: PropertyType
  selectedSpaces?: Array<{
    id: CustomSpaceId
    name: string
    minPrice: number
    maxPrice: number
  }>
  spacesCount?: number
  combinationDiscountPercent?: number
  projectScope: string
  finishLevel?: FinishLevel
  formulaDescription: string
  // Interior Multi-Room Quantity Support
  interiorSelectedRooms?: InteriorRoomSelection[]
  interiorRoomInstances?: InteriorRoomInstance[]
  interiorTotalArea?: number
  // Exterior Three-Service Fields
  exteriorService?: ExteriorServiceType
  exteriorPackageTier?: ExteriorPackageTier
  customizationRooms?: CustomizationRoomsCalculation
  constructionCost?: ConstructionCostCalculation
  designCost?: DesignCostCalculation
}

export interface EstimateRecord {
  estimateId: string
  fullName: string
  country: string
  countryCode: string
  mobileNumber: string
  e164PhoneNumber: string
  email?: string
  idempotencyKey?: string
  customerEnquiryCount?: number
  projectCategory: ProjectCategory
  spaceSelectionMode?: SpaceSelectionMode
  propertyType?: PropertyType
  selectedSpaces?: CustomSpaceId[]
  // Interior Multi-Room Quantity Support
  interiorRoomQuantities?: Record<string, number>
  interiorSelectedRooms?: InteriorRoomSelection[]
  interiorRoomInstances?: InteriorRoomInstance[]
  interiorTotalArea?: number
  projectType?: ProjectType
  exteriorType?: ExteriorProjectType
  exteriorScope?: ExteriorScope
  finishLevel?: FinishLevel
  // Exterior Three-Service System
  exteriorService?: ExteriorServiceType
  exteriorPackageTier?: ExteriorPackageTier
  exteriorTotalArea?: number
  exteriorSelectedRooms?: SelectedRoomItem[]
  exteriorCalculation?: ExteriorEstimateCalculationResult
  estimatedMinPrice: number
  estimatedMaxPrice: number
  currency: string
  isProvisional?: boolean
  pricingConfigured: boolean
  leadStatus: LeadStatus
  contactStatus: 'Pending' | 'Contacted' | 'Unreachable'
  contactPreference?: 'WhatsApp' | 'Email' | 'Phone'
  createdAt: string
  updatedAt: string
  source: string
  adminNotes?: string
  assignedTo?: string
  isDeleted?: boolean
  deletedAt?: string
  deletedBy?: string
  deletionReason?: string
  restoredAt?: string
  restoredBy?: string
  pricingSnapshot?: EstimatePricingSnapshot
  calculationBreakdown?: CalculationBreakdown
  // Historical preservation
  originalSubmission?: {
    fullName: string
    mobileNumber: string
    e164PhoneNumber: string
    email?: string
    projectCategory: ProjectCategory
    spaceSelectionMode?: SpaceSelectionMode
    propertyType?: PropertyType
    selectedSpaces?: CustomSpaceId[]
    interiorRoomQuantities?: Record<string, number>
    interiorSelectedRooms?: InteriorRoomSelection[]
    interiorTotalArea?: number
    projectType?: ProjectType
    exteriorType?: ExteriorProjectType
    exteriorScope?: ExteriorScope
    exteriorService?: ExteriorServiceType
    exteriorPackageTier?: ExteriorPackageTier
    exteriorTotalArea?: number
    finishLevel: FinishLevel
    estimatedMinPrice: number
    estimatedMaxPrice: number
  }
}

export interface AdminUser {
  uid: string
  email: string
  fullName: string
  role: AdminRole
  isActive: boolean
  createdAt: string
  lastLoginAt?: string
}

export interface AppSettings {
  studioName: string
  whatsappNumber: string
  officialEmail: string
  defaultCurrency: string
  defaultCountry: string
  defaultCountryCode: string
  estimatorEnabled: boolean
  fontFamily?: string
  updatedAt: string
  updatedBy?: string
}

export interface AuditLog {
  id?: string
  adminUid: string
  adminEmail: string
  action: string
  collectionName: string
  documentId: string
  previousData?: Record<string, unknown> | null
  updatedData?: Record<string, unknown> | null
  timestamp: string
}

export interface FinishLevelImage {
  id: string
  imageUrl: string
  publicId?: string
  secureUrl?: string
  format?: string
  width?: number
  height?: number
  bytes?: number
  storagePath?: string
  altText: string
  sortOrder: number
  isPrimary: boolean
  isActive: boolean
  createdAt: string
  updatedAt?: string
}

export interface FinishLevelGallery {
  finishLevel: FinishLevel
  name: string
  eyebrow: string
  description: string
  popular?: boolean
  images: FinishLevelImage[]
  updatedAt: string
  updatedBy?: string
}
