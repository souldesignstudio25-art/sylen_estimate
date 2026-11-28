import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { PricingConfiguration } from '@/types'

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
    const docRef = db.collection('pricingConfigurations').doc(id)
    const docSnap = await docRef.get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Pricing configuration not found.' }, { status: 404 })
    }

    const previous = docSnap.data() as PricingConfiguration
    const body = await request.json()

    const minPrice = body.minPrice !== undefined ? Number(body.minPrice) : previous.minPrice
    const maxPrice = body.maxPrice !== undefined ? Number(body.maxPrice) : previous.maxPrice

    if (minPrice > maxPrice) {
      return NextResponse.json({ success: false, error: 'Minimum price cannot exceed maximum price.' }, { status: 400 })
    }

    const updates: Partial<PricingConfiguration> = {
      minPrice,
      maxPrice,
      currency: body.currency || previous.currency || 'INR',
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : previous.isActive,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin!.email,
    }

    await docRef.update(updates)

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_PRICING_CONFIG',
      collectionName: 'pricingConfigurations',
      documentId: id,
      previousData: { minPrice: previous.minPrice, maxPrice: previous.maxPrice, isActive: previous.isActive },
      updatedData: updates as Record<string, unknown>,
    })

    const updated = (await docRef.get()).data()
    return NextResponse.json({ success: true, data: { id, ...updated } })
  } catch (error) {
    console.error('Error updating pricing config:', error)
    return NextResponse.json({ success: false, error: 'Failed to update pricing configuration.' }, { status: 500 })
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
    const docRef = db.collection('pricingConfigurations').doc(id)
    const docSnap = await docRef.get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Pricing configuration not found.' }, { status: 404 })
    }

    const data = docSnap.data()
    await docRef.delete()

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'DELETE_PRICING_CONFIG',
      collectionName: 'pricingConfigurations',
      documentId: id,
      previousData: data,
    })

    return NextResponse.json({ success: true, message: 'Pricing configuration removed.' })
  } catch (error) {
    console.error('Error deleting pricing config:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete pricing configuration.' }, { status: 500 })
  }
}
