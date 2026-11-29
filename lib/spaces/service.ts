import { getAdminDb } from '@/lib/firebase/admin'
import { recordAuditLog } from '@/lib/auth/server'
import {
  DEFAULT_CUSTOM_SPACES,
  DEFAULT_INTERIOR_OPTIONS,
  DEFAULT_EXTERIOR_OPTIONS,
} from '@/lib/spaces/defaults'
import type {
  EstimatorOptionItem,
  OptionCategory,
  ExteriorOptionGroup,
  CustomSpaceItem,
} from '@/types'

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Retrieve options from Firestore estimatorOptions collection with fallback to architectural defaults
 */
export async function getEstimatorOptions(
  category: OptionCategory = 'interior',
  options?: {
    group?: ExteriorOptionGroup
    includeInactive?: boolean
    includeArchived?: boolean
  }
): Promise<EstimatorOptionItem[]> {
  const db = getAdminDb()
  const defaultList = category === 'interior' ? DEFAULT_INTERIOR_OPTIONS : DEFAULT_EXTERIOR_OPTIONS

  if (!db) {
    let result = defaultList
    if (category === 'exterior' && options?.group) {
      result = result.filter((o) => o.group === options.group)
    }
    if (!options?.includeInactive) {
      result = result.filter((o) => o.isActive)
    }
    return result
  }

  try {
    let query = db.collection('estimatorOptions').where('category', '==', category)
    if (category === 'exterior' && options?.group) {
      query = query.where('group', '==', options.group)
    }

    const snapshot = await query.get()

    if (snapshot.empty) {
      // Auto-seed defaults if collection is empty for this category
      await seedEstimatorOptions(category, 'system@sylendesign.com', 'system')
      let result = defaultList
      if (category === 'exterior' && options?.group) {
        result = result.filter((o) => o.group === options.group)
      }
      if (!options?.includeInactive) {
        result = result.filter((o) => o.isActive)
      }
      return result
    }

    const items: EstimatorOptionItem[] = []
    snapshot.forEach((doc) => {
      const data = doc.data() as EstimatorOptionItem
      items.push({
        ...data,
        id: doc.id,
        slug: data.slug || doc.id,
      })
    })

    let filtered = items.filter((item) => {
      if (!options?.includeArchived && item.isArchived) return false
      if (!options?.includeInactive && !item.isActive) return false
      return true
    })

    filtered.sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0))
    return filtered
  } catch (err) {
    console.error(`Error querying estimatorOptions for ${category}:`, err)
    let fallback = defaultList
    if (category === 'exterior' && options?.group) {
      fallback = fallback.filter((o) => o.group === options.group)
    }
    if (!options?.includeInactive) {
      fallback = fallback.filter((o) => o.isActive)
    }
    return fallback
  }
}

/**
 * Seed or reset default architectural options
 */
export async function seedEstimatorOptions(
  category: OptionCategory,
  adminEmail: string,
  adminUid: string
): Promise<{ success: boolean; count: number }> {
  const db = getAdminDb()
  if (!db) throw new Error('Database is not initialized.')

  const list = category === 'interior' ? DEFAULT_INTERIOR_OPTIONS : DEFAULT_EXTERIOR_OPTIONS
  const now = new Date().toISOString()
  const batch = db.batch()

  for (const item of list) {
    const docRef = db.collection('estimatorOptions').doc(item.id)
    batch.set(
      docRef,
      {
        ...item,
        updatedAt: now,
        updatedBy: adminEmail,
      },
      { merge: true }
    )

    // Also sync interior spaces to customSpaces collection for backward compatibility
    if (category === 'interior') {
      const spaceRef = db.collection('customSpaces').doc(item.id)
      const spaceData: CustomSpaceItem = {
        id: item.id,
        name: item.name,
        subtitle: item.subtitle || '',
        description: item.description,
        order: item.displayOrder,
        isActive: item.isActive,
        baseMinPrice: item.baseMinPrice,
        baseMaxPrice: item.baseMaxPrice,
        imageUrl: item.imageUrl,
        updatedAt: now,
        updatedBy: adminEmail,
      }
      batch.set(spaceRef, spaceData, { merge: true })
    }
  }

  await batch.commit()

  await recordAuditLog({
    adminUid,
    adminEmail,
    action: `SEED_DEFAULT_${category.toUpperCase()}_OPTIONS`,
    collectionName: 'estimatorOptions',
    documentId: `bulk_${category}_seed`,
    updatedData: { count: list.length },
  })

  return { success: true, count: list.length }
}

/**
 * Create a new option with slug uniqueness check
 */
export async function createEstimatorOption(
  input: {
    category: OptionCategory
    name: string
    slug?: string
    group?: ExteriorOptionGroup
    subtitle?: string
    description: string
    imageUrl?: string
    displayOrder: number
    baseMinPrice?: number
    baseMaxPrice?: number
    isActive: boolean
  },
  adminEmail: string,
  adminUid: string
): Promise<EstimatorOptionItem> {
  const db = getAdminDb()
  if (!db) throw new Error('Database is not initialized.')

  const rawSlug = input.slug && input.slug.trim() ? input.slug : input.name
  const slug = sanitizeSlug(rawSlug)

  if (!slug) {
    throw new Error('A valid unique identifier / slug is required.')
  }

  // Check slug uniqueness in this category
  const existing = await db
    .collection('estimatorOptions')
    .where('category', '==', input.category)
    .where('slug', '==', slug)
    .where('isArchived', '==', false)
    .limit(1)
    .get()

  if (!existing.empty) {
    throw new Error(`An option with identifier "${slug}" already exists in the ${input.category} category.`)
  }

  const now = new Date().toISOString()
  const docId = `${input.category}_${slug}`
  const docRef = db.collection('estimatorOptions').doc(docId)

  const newOption: EstimatorOptionItem = {
    id: docId,
    slug,
    category: input.category,
    group: input.category === 'exterior' ? input.group || 'type' : undefined,
    name: input.name.trim(),
    subtitle: input.subtitle ? input.subtitle.trim() : '',
    description: input.description.trim(),
    imageUrl: input.imageUrl || '',
    displayOrder: Number(input.displayOrder) || 1,
    baseMinPrice: input.baseMinPrice !== undefined ? Number(input.baseMinPrice) : undefined,
    baseMaxPrice: input.baseMaxPrice !== undefined ? Number(input.baseMaxPrice) : undefined,
    isActive: Boolean(input.isActive),
    isArchived: false,
    createdAt: now,
    updatedAt: now,
    createdBy: adminEmail,
    updatedBy: adminEmail,
  }

  await docRef.set(newOption)

  // Sync to customSpaces if interior
  if (input.category === 'interior') {
    const spaceRef = db.collection('customSpaces').doc(slug)
    const spaceData: CustomSpaceItem = {
      id: slug,
      name: newOption.name,
      subtitle: newOption.subtitle || '',
      description: newOption.description,
      order: newOption.displayOrder,
      isActive: newOption.isActive,
      baseMinPrice: newOption.baseMinPrice,
      baseMaxPrice: newOption.baseMaxPrice,
      imageUrl: newOption.imageUrl,
      updatedAt: now,
      updatedBy: adminEmail,
    }
    await spaceRef.set(spaceData, { merge: true })
  }

  await recordAuditLog({
    adminUid,
    adminEmail,
    action: `CREATE_${input.category.toUpperCase()}_OPTION`,
    collectionName: 'estimatorOptions',
    documentId: docId,
    updatedData: newOption as unknown as Record<string, unknown>,
  })

  return newOption
}

/**
 * Update an existing option
 */
export async function updateEstimatorOption(
  id: string,
  updates: Partial<EstimatorOptionItem> & { expectedUpdatedAt?: string },
  adminEmail: string,
  adminUid: string
): Promise<{ success: boolean }> {
  const db = getAdminDb()
  if (!db) throw new Error('Database is not initialized.')

  const docRef = db.collection('estimatorOptions').doc(id)
  const docSnap = await docRef.get()

  if (!docSnap.exists) {
    throw new Error('Option record not found.')
  }

  const previousData = docSnap.data() as EstimatorOptionItem

  // Optimistic Concurrency Control (Version Conflict Check)
  if (
    updates.expectedUpdatedAt &&
    previousData.updatedAt &&
    updates.expectedUpdatedAt !== previousData.updatedAt
  ) {
    throw new Error(
      'Conflict: This option was modified by another administrator session. Please reload to review the latest changes before saving.'
    )
  }

  const now = new Date().toISOString()

  const payload: Partial<EstimatorOptionItem> = {
    ...updates,
    updatedAt: now,
    updatedBy: adminEmail,
  }

  // Prevent modifying immutable or system fields
  delete (payload as { expectedUpdatedAt?: string }).expectedUpdatedAt
  delete payload.id
  delete payload.category
  delete payload.createdAt
  delete payload.createdBy

  await docRef.update(payload)

  // Sync to customSpaces if interior
  if (previousData.category === 'interior') {
    const spaceRef = db.collection('customSpaces').doc(previousData.slug)
    const spaceUpdates: Partial<CustomSpaceItem> = {
      updatedAt: now,
      updatedBy: adminEmail,
    }
    if (payload.name !== undefined) spaceUpdates.name = payload.name
    if (payload.subtitle !== undefined) spaceUpdates.subtitle = payload.subtitle
    if (payload.description !== undefined) spaceUpdates.description = payload.description
    if (payload.displayOrder !== undefined) spaceUpdates.order = Number(payload.displayOrder)
    if (payload.isActive !== undefined) spaceUpdates.isActive = payload.isActive
    if (payload.baseMinPrice !== undefined) spaceUpdates.baseMinPrice = Number(payload.baseMinPrice)
    if (payload.baseMaxPrice !== undefined) spaceUpdates.baseMaxPrice = Number(payload.baseMaxPrice)
    if (payload.imageUrl !== undefined) spaceUpdates.imageUrl = payload.imageUrl

    await spaceRef.set(spaceUpdates, { merge: true })
  }

  await recordAuditLog({
    adminUid,
    adminEmail,
    action: `UPDATE_${previousData.category.toUpperCase()}_OPTION`,
    collectionName: 'estimatorOptions',
    documentId: id,
    previousData: previousData as unknown as Record<string, unknown>,
    updatedData: payload as unknown as Record<string, unknown>,
  })

  return { success: true }
}

/**
 * Safe Deletion with Historical Enquiry Reference Protection
 */
export async function deleteEstimatorOption(
  id: string,
  adminEmail: string,
  adminUid: string
): Promise<{ success: boolean; archived: boolean; message: string }> {
  const db = getAdminDb()
  if (!db) throw new Error('Database is not initialized.')

  const docRef = db.collection('estimatorOptions').doc(id)
  const docSnap = await docRef.get()

  if (!docSnap.exists) {
    throw new Error('Option record not found.')
  }

  const data = docSnap.data() as EstimatorOptionItem
  const slug = data.slug || docSnap.id

  // Check if option is referenced in estimates collection
  let isReferenced = false

  if (data.category === 'interior') {
    const refSnap = await db
      .collection('estimates')
      .where('selectedSpaces', 'array-contains', slug)
      .limit(1)
      .get()
    isReferenced = !refSnap.empty
  } else {
    // Check exteriorType or exteriorScope
    const typeSnap = await db
      .collection('estimates')
      .where('exteriorType', '==', slug)
      .limit(1)
      .get()
    const scopeSnap = await db
      .collection('estimates')
      .where('exteriorScope', '==', slug)
      .limit(1)
      .get()
    isReferenced = !typeSnap.empty || !scopeSnap.empty
  }

  const now = new Date().toISOString()

  if (isReferenced) {
    // Historical reference exists: Archive & Deactivate (DO NOT PERMANENTLY DELETE)
    await docRef.update({
      isActive: false,
      isArchived: true,
      updatedAt: now,
      updatedBy: adminEmail,
    })

    if (data.category === 'interior') {
      const spaceRef = db.collection('customSpaces').doc(slug)
      await spaceRef.update({ isActive: false, updatedAt: now, updatedBy: adminEmail }).catch(() => {})
    }

    await recordAuditLog({
      adminUid,
      adminEmail,
      action: `ARCHIVE_${data.category.toUpperCase()}_OPTION_REFERENCED`,
      collectionName: 'estimatorOptions',
      documentId: id,
      previousData: data as unknown as Record<string, unknown>,
      updatedData: { isArchived: true, isActive: false },
    })

    return {
      success: true,
      archived: true,
      message: `Option "${data.name}" is referenced by existing customer enquiries and was safely archived & deactivated instead of permanently deleted.`,
    }
  }

  // No historical references: Safe permanent deletion
  await docRef.delete()

  if (data.category === 'interior') {
    const spaceRef = db.collection('customSpaces').doc(slug)
    await spaceRef.delete().catch(() => {})
  }

  await recordAuditLog({
    adminUid,
    adminEmail,
    action: `PERMANENT_DELETE_${data.category.toUpperCase()}_OPTION`,
    collectionName: 'estimatorOptions',
    documentId: id,
    previousData: data as unknown as Record<string, unknown>,
  })

  return {
    success: true,
    archived: false,
    message: `Option "${data.name}" had no customer references and was permanently deleted.`,
  }
}
