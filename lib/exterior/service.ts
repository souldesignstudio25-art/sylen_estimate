import { getAdminDb } from '@/lib/firebase/admin'
import {
  DEFAULT_AREA_CALCULATION_SETTINGS,
  DEFAULT_CONSTRUCTION_RATES,
  DEFAULT_CUSTOMIZATION_RATES,
  DEFAULT_DESIGN_PACKAGES,
  DEFAULT_EXTERIOR_ROOM_SPECS,
  DEFAULT_EXTERIOR_SERVICES,
} from './defaults'
import type {
  AreaCalculationSettings,
  ExteriorConstructionRateConfig,
  ExteriorCustomizationRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorRoomSpec,
  ExteriorServiceConfig,
  ExteriorServiceType,
} from '@/types/exterior'
import type { EstimateRecord } from '@/types'

declare global {
  // eslint-disable-next-line no-var
  var __recentEstimatesCache: Map<string, EstimateRecord> | undefined
}

export function cacheRecentEstimate(record: EstimateRecord): void {
  if (!globalThis.__recentEstimatesCache) {
    globalThis.__recentEstimatesCache = new Map()
  }
  globalThis.__recentEstimatesCache.set(record.estimateId, record)
  if (globalThis.__recentEstimatesCache.size > 200) {
    const firstKey = globalThis.__recentEstimatesCache.keys().next().value
    if (firstKey) globalThis.__recentEstimatesCache.delete(firstKey)
  }
}

export function getCachedEstimate(id: string): EstimateRecord | undefined {
  return globalThis.__recentEstimatesCache?.get(id)
}

/**
 * Exterior Firestore collections
 */
const ROOM_SPECS_COLLECTION = 'exteriorRoomSpecs'
const CUSTOMIZATION_RATES_COLLECTION = 'exteriorCustomizationRates'
const CONSTRUCTION_RATES_COLLECTION = 'exteriorConstructionRates'
const DESIGN_PACKAGES_COLLECTION = 'exteriorDesignPackages'
const SETTINGS_COLLECTION = 'exteriorAreaSettings'
const SERVICES_COLLECTION = 'exteriorServices'
const SETTINGS_DOC_ID = 'global_settings'

// ============================================================
// EXTERIOR MAIN SERVICES CONFIGURATION
// ============================================================
export async function getExteriorServicesServer(): Promise<ExteriorServiceConfig[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_EXTERIOR_SERVICES

  try {
    const snap = await db.collection(SERVICES_COLLECTION).get()
    const dbItemsMap = new Map<string, ExteriorServiceConfig>()
    snap.forEach((doc) => {
      dbItemsMap.set(doc.id, { id: doc.id as ExteriorServiceType, ...(doc.data() as Omit<ExteriorServiceConfig, 'id'>) })
    })

    const merged = DEFAULT_EXTERIOR_SERVICES.map((def) => {
      const stored = dbItemsMap.get(def.id)
      if (!stored) return def
      if (
        def.id === 'design-cost' &&
        stored.description?.toLowerCase().includes('administrator-assigned')
      ) {
        return { ...stored, description: def.description }
      }
      return stored
    })

    return merged.sort((a, b) => a.displayOrder - b.displayOrder)
  } catch (err) {
    console.warn('Failed to fetch exteriorServices, using defaults:', err)
    return DEFAULT_EXTERIOR_SERVICES
  }
}

export async function saveExteriorServiceServer(
  service: ExteriorServiceConfig,
  adminEmail?: string
): Promise<void> {
  const db = getAdminDb()
  if (!db) throw new Error('Database connection unavailable')

  const now = new Date().toISOString()
  const docId = service.id
  await db
    .collection(SERVICES_COLLECTION)
    .doc(docId)
    .set(
      {
        ...service,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}

// ============================================================
// ROOM SPECIFICATIONS
// ============================================================
export async function getExteriorRoomSpecsServer(): Promise<ExteriorRoomSpec[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_EXTERIOR_ROOM_SPECS

  try {
    const snap = await db.collection(ROOM_SPECS_COLLECTION).get()
    const dbItemsMap = new Map<string, ExteriorRoomSpec>()
    snap.forEach((doc) => {
      dbItemsMap.set(doc.id, { id: doc.id, ...(doc.data() as Omit<ExteriorRoomSpec, 'id'>) })
    })

    // Merge with defaults so standard rooms are always preserved even if only some were saved
    const merged: ExteriorRoomSpec[] = DEFAULT_EXTERIOR_ROOM_SPECS.map((def) => {
      const fromDb = dbItemsMap.get(def.id)
      if (fromDb) {
        dbItemsMap.delete(def.id)
        return fromDb
      }
      return def
    })

    // Append any custom added rooms from DB
    dbItemsMap.forEach((customRoom) => {
      merged.push(customRoom)
    })

    return merged.sort((a, b) => a.displayOrder - b.displayOrder)
  } catch (err) {
    console.warn('Failed to fetch exteriorRoomSpecs from Firestore, using defaults:', err)
    return DEFAULT_EXTERIOR_ROOM_SPECS
  }
}

export async function saveExteriorRoomSpecServer(
  spec: ExteriorRoomSpec,
  adminEmail?: string
): Promise<void> {
  const db = getAdminDb()
  if (!db) throw new Error('Database connection unavailable')

  const now = new Date().toISOString()
  const docRef = db.collection(ROOM_SPECS_COLLECTION).doc(spec.id)
  await docRef.set(
    {
      ...spec,
      updatedAt: now,
      updatedBy: adminEmail || 'admin',
    },
    { merge: true }
  )
}

// ============================================================
// CUSTOMIZATION PRICING RATES
// ============================================================
export async function getExteriorCustomizationRatesServer(): Promise<ExteriorCustomizationRateConfig[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_CUSTOMIZATION_RATES

  try {
    const snap = await db.collection(CUSTOMIZATION_RATES_COLLECTION).get()
    const dbItemsMap = new Map<string, ExteriorCustomizationRateConfig>()
    snap.forEach((doc) => {
      dbItemsMap.set(doc.id, { id: doc.id, ...(doc.data() as Omit<ExteriorCustomizationRateConfig, 'id'>) })
    })

    return DEFAULT_CUSTOMIZATION_RATES.map((def) => {
      return dbItemsMap.get(def.packageTier) || def
    })
  } catch (err) {
    console.warn('Failed to fetch exteriorCustomizationRates, using defaults:', err)
    return DEFAULT_CUSTOMIZATION_RATES
  }
}

export async function saveExteriorCustomizationRateServer(
  rate: ExteriorCustomizationRateConfig,
  adminEmail?: string
): Promise<void> {
  const db = getAdminDb()
  if (!db) throw new Error('Database connection unavailable')

  const now = new Date().toISOString()
  const docId = rate.packageTier
  await db
    .collection(CUSTOMIZATION_RATES_COLLECTION)
    .doc(docId)
    .set(
      {
        ...rate,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}

// ============================================================
// CONSTRUCTION RATES
// ============================================================
export async function getExteriorConstructionRatesServer(): Promise<ExteriorConstructionRateConfig[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_CONSTRUCTION_RATES

  try {
    const snap = await db.collection(CONSTRUCTION_RATES_COLLECTION).get()
    const dbItemsMap = new Map<string, ExteriorConstructionRateConfig>()
    snap.forEach((doc) => {
      dbItemsMap.set(doc.id, { id: doc.id, ...(doc.data() as Omit<ExteriorConstructionRateConfig, 'id'>) })
    })

    // Merge with defaults so Basic, Standard, Premium are ALWAYS present even if only some tiers were saved in DB
    return DEFAULT_CONSTRUCTION_RATES.map((def) => {
      return dbItemsMap.get(def.packageTier) || def
    })
  } catch (err) {
    console.warn('Failed to fetch exteriorConstructionRates, using defaults:', err)
    return DEFAULT_CONSTRUCTION_RATES
  }
}

export async function saveExteriorConstructionRateServer(
  rate: ExteriorConstructionRateConfig,
  adminEmail?: string
): Promise<void> {
  const db = getAdminDb()
  if (!db) throw new Error('Database connection unavailable')

  const now = new Date().toISOString()
  const docId = rate.packageTier
  await db
    .collection(CONSTRUCTION_RATES_COLLECTION)
    .doc(docId)
    .set(
      {
        ...rate,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}

// ============================================================
// DESIGN PACKAGES
// ============================================================
export async function getExteriorDesignPackagesServer(): Promise<ExteriorDesignPackageConfig[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_DESIGN_PACKAGES

  try {
    const snap = await db.collection(DESIGN_PACKAGES_COLLECTION).get()
    const dbItemsMap = new Map<string, ExteriorDesignPackageConfig>()
    snap.forEach((doc) => {
      const raw = doc.data() as Omit<ExteriorDesignPackageConfig, 'id'> & { assignedArea?: unknown }
      const { assignedArea: _legacyAssignedArea, ...cleanData } = raw
      dbItemsMap.set(doc.id, { id: doc.id, ...cleanData })
    })

    // Merge with defaults so Basic, Standard, and Premium are ALWAYS present even if only 1 or 2 were saved in DB
    const merged = DEFAULT_DESIGN_PACKAGES.map((def) => {
      return dbItemsMap.get(def.packageTier) || def
    })

    return merged.sort((a, b) => a.displayOrder - b.displayOrder)
  } catch (err) {
    console.warn('Failed to fetch exteriorDesignPackages, using defaults:', err)
    return DEFAULT_DESIGN_PACKAGES
  }
}

export async function saveExteriorDesignPackageServer(
  pkg: ExteriorDesignPackageConfig,
  adminEmail?: string
): Promise<void> {
  const db = getAdminDb()
  if (!db) throw new Error('Database connection unavailable')

  const now = new Date().toISOString()
  const docId = pkg.packageTier
  await db
    .collection(DESIGN_PACKAGES_COLLECTION)
    .doc(docId)
    .set(
      {
        ...pkg,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}

// ============================================================
// AREA CALCULATION SETTINGS
// ============================================================
export async function getExteriorAreaSettingsServer(): Promise<AreaCalculationSettings> {
  const db = getAdminDb()
  if (!db) return DEFAULT_AREA_CALCULATION_SETTINGS

  try {
    const doc = await db.collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC_ID).get()
    if (!doc.exists) {
      return DEFAULT_AREA_CALCULATION_SETTINGS
    }
    return { ...DEFAULT_AREA_CALCULATION_SETTINGS, ...(doc.data() as AreaCalculationSettings) }
  } catch (err) {
    console.warn('Failed to fetch exteriorAreaSettings, using defaults:', err)
    return DEFAULT_AREA_CALCULATION_SETTINGS
  }
}

export async function saveExteriorAreaSettingsServer(
  settings: AreaCalculationSettings,
  adminEmail?: string
): Promise<void> {
  const db = getAdminDb()
  if (!db) throw new Error('Database connection unavailable')

  const now = new Date().toISOString()
  await db
    .collection(SETTINGS_COLLECTION)
    .doc(SETTINGS_DOC_ID)
    .set(
      {
        ...settings,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      },
      { merge: true }
    )
}
