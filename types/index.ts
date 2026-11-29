export type PropertyType = '1 BHK' | '2 BHK' | '3 BHK' | '4 BHK+'
export type ProjectType = 'new-space' | 'whole-renovation' | 'partial-renovation'
export type FinishLevel = 'essential' | 'premium' | 'luxury'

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

export interface CustomerSubmission {
  fullName: string
  country: string
  countryCode: string
  mobileNumber: string
  e164PhoneNumber: string
  propertyType: PropertyType
  projectType: ProjectType
  finishLevel: FinishLevel
}

export interface EstimateRecord {
  estimateId: string
  fullName: string
  country: string
  countryCode: string
  mobileNumber: string
  e164PhoneNumber: string
  propertyType: PropertyType
  projectType: ProjectType
  finishLevel: FinishLevel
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
  // Historical preservation
  originalSubmission?: {
    fullName: string
    mobileNumber: string
    e164PhoneNumber: string
    propertyType: PropertyType
    projectType: ProjectType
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
