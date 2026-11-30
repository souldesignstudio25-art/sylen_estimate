import { getAdminDb } from '@/lib/firebase/admin'
import {
  DEFAULT_AREA_CALCULATION_SETTINGS,
  DEFAULT_CONSTRUCTION_RATES,
  DEFAULT_DESIGN_PACKAGES,
  DEFAULT_EXTERIOR_ROOM_SPECS,
} from './defaults'
import type {
  AreaCalculationSettings,
  ExteriorConstructionRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorRoomSpec,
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
const CONSTRUCTION_RATES_COLLECTION = 'exteriorConstructionRates'
const DESIGN_PACKAGES_COLLECTION = 'exteriorDesignPackages'
const SETTINGS_COLLECTION = 'exteriorAreaSettings'
const SETTINGS_DOC_ID = 'global_settings'

// ============================================================
// ROOM SPECIFICATIONS
// ============================================================
export async function getExteriorRoomSpecsServer(): Promise<ExteriorRoomSpec[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_EXTERIOR_ROOM_SPECS

  try {
    const snap = await db.collection(ROOM_SPECS_COLLECTION).get()
    if (snap.empty) {
      return DEFAULT_EXTERIOR_ROOM_SPECS
    }

    const items: ExteriorRoomSpec[] = []
    snap.forEach((doc) => {
      items.push({ id: doc.id, ...(doc.data() as Omit<ExteriorRoomSpec, 'id'>) })
    })

    return items.sort((a, b) => a.displayOrder - b.displayOrder)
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
// CONSTRUCTION RATES
// ============================================================
export async function getExteriorConstructionRatesServer(): Promise<ExteriorConstructionRateConfig[]> {
  const db = getAdminDb()
  if (!db) return DEFAULT_CONSTRUCTION_RATES

  try {
    const snap = await db.collection(CONSTRUCTION_RATES_COLLECTION).get()
    if (snap.empty) {
      return DEFAULT_CONSTRUCTION_RATES
    }

    const items: ExteriorConstructionRateConfig[] = []
    snap.forEach((doc) => {
      items.push({ id: doc.id, ...(doc.data() as Omit<ExteriorConstructionRateConfig, 'id'>) })
    })

    return items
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
    if (snap.empty) {
      return DEFAULT_DESIGN_PACKAGES
    }

    const items: ExteriorDesignPackageConfig[] = []
    snap.forEach((doc) => {
      items.push({ id: doc.id, ...(doc.data() as Omit<ExteriorDesignPackageConfig, 'id'>) })
    })

    return items.sort((a, b) => a.displayOrder - b.displayOrder)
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
