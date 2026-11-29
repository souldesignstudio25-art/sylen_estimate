import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'

export const dynamic = 'force-dynamic'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { id } = await params
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const body = await request.json()
    const { minPrice, maxPrice, currency, isActive } = body

    const docRef = db.collection('exteriorPricingConfigurations').doc(id)
    const docSnap = await docRef.get()

    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Exterior configuration not found.' }, { status: 404 })
    }

    const previousData = docSnap.data()
    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin!.email,
    }

    if (minPrice !== undefined) updates.minPrice = Number(minPrice)
    if (maxPrice !== undefined) updates.maxPrice = Number(maxPrice)
    if (currency !== undefined) updates.currency = currency
    if (isActive !== undefined) updates.isActive = Boolean(isActive)

    if (
      updates.minPrice !== undefined &&
      updates.maxPrice !== undefined &&
      Number(updates.minPrice) > Number(updates.maxPrice)
    ) {
      return NextResponse.json({ success: false, error: 'Minimum price cannot exceed maximum price.' }, { status: 400 })
    }

    await docRef.update(updates)

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_EXTERIOR_PRICING_CONFIG_ITEM',
      collectionName: 'exteriorPricingConfigurations',
      documentId: id,
      previousData,
      updatedData: updates,
    })

    return NextResponse.json({
      success: true,
      data: { id, ...previousData, ...updates },
      message: 'Exterior configuration updated successfully.',
    })
  } catch (error) {
    console.error('Error updating exterior configuration:', error)
    return NextResponse.json({ success: false, error: 'Failed to update exterior configuration.' }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { id } = await params
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const docRef = db.collection('exteriorPricingConfigurations').doc(id)
    const docSnap = await docRef.get()

    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Exterior configuration not found.' }, { status: 404 })
    }

    const previousData = docSnap.data()
    await docRef.delete()

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'DELETE_EXTERIOR_PRICING_CONFIG_ITEM',
      collectionName: 'exteriorPricingConfigurations',
      documentId: id,
      previousData,
    })

    return NextResponse.json({
      success: true,
      message: 'Exterior configuration deleted successfully.',
    })
  } catch (error) {
    console.error('Error deleting exterior configuration:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete exterior configuration.' }, { status: 500 })
  }
}
