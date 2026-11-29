import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import {
  generateBaselineExteriorPricingMatrix,
  computeExteriorPricingCompleteness,
  getAll36ExteriorCombinations,
} from '@/lib/pricing/engine'
import type { ExteriorPricingConfiguration } from '@/types'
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
    const exteriorType = searchParams.get('exteriorType')
    const exteriorScope = searchParams.get('exteriorScope')
    const finishLevel = searchParams.get('finishLevel')
    const statusFilter = searchParams.get('status')

    const snapshot = await db.collection('exteriorPricingConfigurations').get()
    const allConfigs = snapshot.docs.map(
      (doc: QueryDocumentSnapshot) =>
        ({ id: doc.id, ...doc.data() }) as unknown as ExteriorPricingConfiguration
    )

    const completeness = computeExteriorPricingCompleteness(allConfigs)

    let filtered = [...allConfigs]
    if (exteriorType) filtered = filtered.filter((c) => c.exteriorType === exteriorType)
    if (exteriorScope) filtered = filtered.filter((c) => c.exteriorScope === exteriorScope)
    if (finishLevel) filtered = filtered.filter((c) => c.finishLevel === finishLevel)
    if (statusFilter === 'active') filtered = filtered.filter((c) => c.isActive)
    if (statusFilter === 'inactive') filtered = filtered.filter((c) => !c.isActive)

    filtered.sort((a, b) => {
      if (a.exteriorType !== b.exteriorType) return a.exteriorType.localeCompare(b.exteriorType)
      if (a.exteriorScope !== b.exteriorScope) return a.exteriorScope.localeCompare(b.exteriorScope)
      return a.finishLevel.localeCompare(b.finishLevel)
    })

    return NextResponse.json({
      success: true,
      data: filtered,
      completeness,
    })
  } catch (error) {
    console.error('Error fetching exterior pricing configurations:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve exterior pricing configurations.' }, { status: 500 })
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
    const { exteriorType, exteriorScope, finishLevel, minPrice, maxPrice, currency, isActive } = body

    if (!exteriorType || !exteriorScope || !finishLevel || minPrice === undefined || maxPrice === undefined) {
      return NextResponse.json({ success: false, error: 'All configuration fields are required.' }, { status: 400 })
    }

    if (Number(minPrice) > Number(maxPrice)) {
      return NextResponse.json({ success: false, error: 'Minimum price cannot exceed maximum price.' }, { status: 400 })
    }

    const existing = await db
      .collection('exteriorPricingConfigurations')
      .where('exteriorType', '==', exteriorType)
      .where('exteriorScope', '==', exteriorScope)
      .where('finishLevel', '==', finishLevel)
      .get()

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
        action: 'UPDATE_EXTERIOR_PRICING_CONFIG',
        collectionName: 'exteriorPricingConfigurations',
        documentId: existingDoc.id,
        previousData,
        updatedData: updates,
      })

      return NextResponse.json({
        success: true,
        data: { id: existingDoc.id, ...previousData, ...updates },
        message: 'Existing exterior configuration updated successfully.',
      })
    }

    const newConfig: Omit<ExteriorPricingConfiguration, 'id'> = {
      exteriorType,
      exteriorScope,
      finishLevel,
      minPrice: Number(minPrice),
      maxPrice: Number(maxPrice),
      currency: currency || 'INR',
      isActive: activeState,
      createdAt: now,
      updatedAt: now,
      updatedBy: auth.admin!.email,
    }

    const docRef = await db.collection('exteriorPricingConfigurations').add(newConfig)

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'CREATE_EXTERIOR_PRICING_CONFIG',
      collectionName: 'exteriorPricingConfigurations',
      documentId: docRef.id,
      updatedData: newConfig as Record<string, unknown>,
    })

    return NextResponse.json({
      success: true,
      data: { id: docRef.id, ...newConfig },
      message: 'Exterior pricing configuration created successfully.',
    })
  } catch (error) {
    console.error('Error creating exterior pricing config:', error)
    return NextResponse.json({ success: false, error: 'Failed to create exterior pricing configuration.' }, { status: 500 })
  }
}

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

    if (action === 'create_36_drafts') {
      const existingSnap = await db.collection('exteriorPricingConfigurations').get()
      const existingKeys = new Set(
        existingSnap.docs.map((d) => {
          const data = d.data()
          return `${data.exteriorType}__${data.exteriorScope}__${data.finishLevel}`
        })
      )

      const draftMatrix = generateBaselineExteriorPricingMatrix({ isActive: false })
      const batch = db.batch()
      let createdCount = 0

      for (const draft of draftMatrix) {
        const key = `${draft.exteriorType}__${draft.exteriorScope}__${draft.finishLevel}`
        if (!existingKeys.has(key)) {
          const ref = db.collection('exteriorPricingConfigurations').doc()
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
        action: 'CREATE_36_EXTERIOR_INACTIVE_DRAFTS',
        collectionName: 'exteriorPricingConfigurations',
        documentId: 'bulk_seed',
        updatedData: { createdCount },
      })

      return NextResponse.json({
        success: true,
        message: `Successfully seeded ${createdCount} baseline exterior configurations as Inactive Drafts.`,
        createdCount,
      })
    }

    if (action === 'bulk_activate') {
      if (!confirm) {
        return NextResponse.json(
          { success: false, error: 'Explicit administrator confirmation is required for bulk activation.' },
          { status: 400 }
        )
      }

      const snapshot = await db.collection('exteriorPricingConfigurations').where('isActive', '==', false).get()
      if (snapshot.empty) {
        return NextResponse.json({ success: true, message: 'All exterior configurations are already active.' })
      }

      const batch = db.batch()
      const now = new Date().toISOString()
      snapshot.docs.forEach((doc) => {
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
        action: 'BULK_ACTIVATE_EXTERIOR_PRICING',
        collectionName: 'exteriorPricingConfigurations',
        documentId: 'bulk_activate',
        updatedData: { activatedCount: snapshot.size },
      })

      return NextResponse.json({
        success: true,
        message: `Activated ${snapshot.size} exterior configurations.`,
      })
    }

    if (action === 'bulk_deactivate') {
      const snapshot = await db.collection('exteriorPricingConfigurations').where('isActive', '==', true).get()
      if (snapshot.empty) {
        return NextResponse.json({ success: true, message: 'No active exterior configurations to deactivate.' })
      }

      const batch = db.batch()
      const now = new Date().toISOString()
      snapshot.docs.forEach((doc) => {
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
        action: 'BULK_DEACTIVATE_EXTERIOR_PRICING',
        collectionName: 'exteriorPricingConfigurations',
        documentId: 'bulk_deactivate',
        updatedData: { deactivatedCount: snapshot.size },
      })

      return NextResponse.json({
        success: true,
        message: `Deactivated ${snapshot.size} exterior configurations.`,
      })
    }

    return NextResponse.json({ success: false, error: 'Unrecognized action.' }, { status: 400 })
  } catch (error) {
    console.error('Error executing exterior batch action:', error)
    return NextResponse.json({ success: false, error: 'Failed to process batch request.' }, { status: 500 })
  }
}
