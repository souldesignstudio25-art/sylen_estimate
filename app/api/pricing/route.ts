import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { PricingConfiguration } from '@/types'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = getAdminDb()

  if (!db) {
    return NextResponse.json({
      success: true,
      pricingConfigured: false,
      message: 'Database is not yet initialized with credentials.',
      data: [],
    })
  }

  try {
    const snapshot = await db
      .collection('pricingConfigurations')
      .where('isActive', '==', true)
      .get()

    const configs = snapshot.docs.map((doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }) as PricingConfiguration)

    return NextResponse.json({
      success: true,
      pricingConfigured: configs.length > 0,
      count: configs.length,
      data: configs,
    })
  } catch (error) {
    console.error('Error in public pricing route:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve active pricing configurations.' },
      { status: 500 }
    )
  }
}
