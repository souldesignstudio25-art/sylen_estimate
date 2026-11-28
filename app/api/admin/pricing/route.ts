import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import {
  generateBaselinePricingMatrix,
  computePricingCompleteness,
  getAll36Combinations,
} from '@/lib/pricing/engine'
import type { PricingConfiguration } from '@/types'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const propertyType = searchParams.get('propertyType')
    const projectType = searchParams.get('projectType')
    const finishLevel = searchParams.get('finishLevel')
    const statusFilter = searchParams.get('status') // 'active', 'inactive', 'all'

    const snapshot = await db.collection('pricingConfigurations').get()
    const allConfigs = snapshot.docs.map(
      (doc: QueryDocumentSnapshot) =>
        ({ id: doc.id, ...doc.data() }) as unknown as PricingConfiguration
    )

    // Compute live 36-combination completeness statistics
    const completeness = computePricingCompleteness(allConfigs)

    let filtered = [...allConfigs]
    if (propertyType) filtered = filtered.filter((c) => c.propertyType === propertyType)
    if (projectType) filtered = filtered.filter((c) => c.projectType === projectType)
    if (finishLevel) filtered = filtered.filter((c) => c.finishLevel === finishLevel)
    if (statusFilter === 'active') filtered = filtered.filter((c) => c.isActive)
    if (statusFilter === 'inactive') filtered = filtered.filter((c) => !c.isActive)

    filtered.sort((a, b) => {
      if (a.propertyType !== b.propertyType) return a.propertyType.localeCompare(b.propertyType)
      if (a.projectType !== b.projectType) return a.projectType.localeCompare(b.projectType)
      return a.finishLevel.localeCompare(b.finishLevel)
    })

    return NextResponse.json({
      success: true,
      data: filtered,
      completeness,
    })
  } catch (error) {
    console.error('Error fetching pricing configurations:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve pricing configurations.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const body = await request.json()
    const { propertyType, projectType, finishLevel, minPrice, maxPrice, currency, isActive } = body

    if (!propertyType || !projectType || !finishLevel || minPrice === undefined || maxPrice === undefined) {
      return NextResponse.json({ success: false, error: 'All configuration fields are required.' }, { status: 400 })
    }

    if (Number(minPrice) > Number(maxPrice)) {
      return NextResponse.json({ success: false, error: 'Minimum price cannot exceed maximum price.' }, { status: 400 })
    }

    // Check for existing active configuration
    const existing = await db
      .collection('pricingConfigurations')
      .where('propertyType', '==', propertyType)
      .where('projectType', '==', projectType)
      .where('finishLevel', '==', finishLevel)
      .get()

    // If an existing configuration for this exact combination exists, update it rather than creating a duplicate
    const now = new Date().toISOString()
    const activeState = isActive !== undefined ? Boolean(isActive) : false

    if (!existing.empty) {
      const existingDoc = existing.docs[0]!
      const previousData = existingDoc.data()
      const updates = {
        minPrice: Number(minPrice),
        maxPrice: Number(maxPrice),
        currency: currency || 'INR',
        isActive: activeState,
        updatedAt: now,
        updatedBy: auth.admin!.email,
      }
      await existingDoc.ref.update(updates)

      await recordAuditLog({
        adminUid: auth.admin!.uid,
        adminEmail: auth.admin!.email,
        action: 'UPDATE_PRICING_CONFIG',
        collectionName: 'pricingConfigurations',
        documentId: existingDoc.id,
        previousData,
        updatedData: updates,
      })

      return NextResponse.json({
        success: true,
        data: { id: existingDoc.id, ...previousData, ...updates },
        message: 'Existing configuration updated successfully.',
      })
    }

    const newConfig: Omit<PricingConfiguration, 'id'> = {
      propertyType,
      projectType,
      finishLevel,
      minPrice: Number(minPrice),
      maxPrice: Number(maxPrice),
      currency: currency || 'INR',
      isActive: activeState,
      createdAt: now,
      updatedAt: now,
      updatedBy: auth.admin!.email,
    }

    const docRef = await db.collection('pricingConfigurations').add(newConfig)

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'CREATE_PRICING_CONFIG',
      collectionName: 'pricingConfigurations',
      documentId: docRef.id,
      updatedData: newConfig as Record<string, unknown>,
    })

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...newConfig },
      message: 'Pricing configuration created successfully.',
    })
  } catch (error) {
    console.error('Error creating pricing config:', error)
    return NextResponse.json({ success: false, error: 'Failed to create pricing configuration.' }, { status: 500 })
  }
}

/**
 * Batch Actions:
 * - 'create_36_drafts': Creates all 36 combinations as INACTIVE DRAFTS (isActive: false). Never activates automatically.
 * - 'bulk_activate': Explicit administrator confirmation required. Sets all or filtered drafts to isActive: true.
 * - 'bulk_deactivate': Sets all configurations to isActive: false.
 */
export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const body = await request.json().catch(() => ({}))
    const { action, confirm } = body

    // 1. Create all 36 pricing combinations as INACTIVE DRAFTS
    if (action === 'create_36_drafts') {
      const existingSnap = await db.collection('pricingConfigurations').get()
      const existingKeys = new Set(
        existingSnap.docs.map((d) => {
          const data = d.data()
          return `${data.propertyType}__${data.projectType}__${data.finishLevel}`
        })
      )

      // Generate baseline drafts with isActive: false (never active)
      const draftMatrix = generateBaselinePricingMatrix({ isActive: false })
      const batch = db.batch()
      let createdCount = 0

      for (const draft of draftMatrix) {
        const key = `${draft.propertyType}__${draft.projectType}__${draft.finishLevel}`
        if (!existingKeys.has(key)) {
          const ref = db.collection('pricingConfigurations').doc()
          batch.set(ref, {
            ...draft,
            updatedBy: auth.admin!.email,
          })
          createdCount++
        }
      }

      if (createdCount > 0) {
        await batch.commit()
      }

      await recordAuditLog({
        adminUid: auth.admin!.uid,
        adminEmail: auth.admin!.email,
        action: 'CREATE_36_INACTIVE_DRAFTS',
        collectionName: 'pricingConfigurations',
        documentId: 'batch',
        updatedData: { createdDrafts: createdCount, totalExisting: existingKeys.size },
      })

      return NextResponse.json({
        success: true,
        message: `Successfully created ${createdCount} missing combinations as INACTIVE DRAFTS. Review and activate each combination when ready.`,
        createdCount,
      })
    }

    // 2. Bulk Activation (Requires explicit confirmation)
    if (action === 'bulk_activate') {
      if (!confirm) {
        return NextResponse.json(
          {
            success: false,
            error: 'Explicit administrator confirmation is required to bulk activate pricing configurations.',
          },
          { status: 400 }
        )
      }

      const snap = await db.collection('pricingConfigurations').where('isActive', '==', false).get()
      if (snap.empty) {
        return NextResponse.json({ success: true, message: 'All pricing configurations are already active.' })
      }

      const batch = db.batch()
      const now = new Date().toISOString()
      snap.docs.forEach((doc) => {
        batch.update(doc.ref, {
          isActive: true,
          updatedAt: now,
          updatedBy: auth.admin!.email,
        })
      })

      await batch.commit()

      await recordAuditLog({
        adminUid: auth.admin!.uid,
        adminEmail: auth.admin!.email,
        action: 'BULK_ACTIVATE_PRICING',
        collectionName: 'pricingConfigurations',
        documentId: 'batch',
        updatedData: { activatedCount: snap.size, activatedBy: auth.admin!.email },
      })

      return NextResponse.json({
        success: true,
        message: `Successfully activated ${snap.size} pricing configurations. Estimates will now use these active figures.`,
        activatedCount: snap.size,
      })
    }

    // 3. Bulk Deactivation
    if (action === 'bulk_deactivate') {
      if (!confirm) {
        return NextResponse.json(
          {
            success: false,
            error: 'Explicit administrator confirmation is required to deactivate pricing configurations.',
          },
          { status: 400 }
        )
      }

      const snap = await db.collection('pricingConfigurations').where('isActive', '==', true).get()
      if (snap.empty) {
        return NextResponse.json({ success: true, message: 'No active configurations to deactivate.' })
      }

      const batch = db.batch()
      const now = new Date().toISOString()
      snap.docs.forEach((doc) => {
        batch.update(doc.ref, {
          isActive: false,
          updatedAt: now,
          updatedBy: auth.admin!.email,
        })
      })

      await batch.commit()

      await recordAuditLog({
        adminUid: auth.admin!.uid,
        adminEmail: auth.admin!.email,
        action: 'BULK_DEACTIVATE_PRICING',
        collectionName: 'pricingConfigurations',
        documentId: 'batch',
        updatedData: { deactivatedCount: snap.size },
      })

      return NextResponse.json({
        success: true,
        message: `Deactivated ${snap.size} pricing configurations. Combinations are now returned to draft status.`,
        deactivatedCount: snap.size,
      })
    }

    return NextResponse.json({ success: false, error: 'Unknown batch pricing action.' }, { status: 400 })
  } catch (error) {
    console.error('Batch pricing error:', error)
    return NextResponse.json({ success: false, error: 'Failed to process batch pricing action.' }, { status: 500 })
  }
}
