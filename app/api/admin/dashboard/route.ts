import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { computePricingCompleteness } from '@/lib/pricing/engine'
import type { EstimateRecord, LeadStatus, PropertyType, FinishLevel, PricingConfiguration } from '@/types'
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
    const [estimatesSnap, pricingSnap] = await Promise.all([
      db.collection('estimates').where('isDeleted', '==', false).get(),
      db.collection('pricingConfigurations').get(),
    ])

    const records = estimatesSnap.docs.map((doc: QueryDocumentSnapshot) => doc.data() as EstimateRecord)
    const pricingConfigs = pricingSnap.docs.map(
      (doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }) as unknown as PricingConfiguration
    )

    const pricingCompleteness = computePricingCompleteness(pricingConfigs)

    const statusCounts: Record<LeadStatus, number> = {
      New: 0,
      Contacted: 0,
      'Follow-up Required': 0,
      'Consultation Scheduled': 0,
      'Proposal Sent': 0,
      Converted: 0,
      Closed: 0,
      'Not Interested': 0,
    }

    const propertyDistribution: Record<PropertyType, number> = {
      '1 BHK': 0,
      '2 BHK': 0,
      '3 BHK': 0,
      '4 BHK+': 0,
    }

    const finishDistribution: Record<FinishLevel, number> = {
      essential: 0,
      premium: 0,
      luxury: 0,
    }

    let totalEstimatedValueMin = 0
    let totalEstimatedValueMax = 0

    records.forEach((r: EstimateRecord) => {
      const statusKey = r.leadStatus as LeadStatus
      if (statusKey && statusCounts[statusKey] !== undefined) {
        statusCounts[statusKey]++
      }

      const propKey = r.propertyType as PropertyType
      if (propKey && propertyDistribution[propKey] !== undefined) {
        propertyDistribution[propKey]++
      }

      const finishKey = r.finishLevel as FinishLevel
      if (finishKey && finishDistribution[finishKey] !== undefined) {
        finishDistribution[finishKey]++
      }

      totalEstimatedValueMin += r.estimatedMinPrice || 0
      totalEstimatedValueMax += r.estimatedMaxPrice || 0
    })

    // Sort recent 5
    const recentEnquiries = [...records]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5)

    return NextResponse.json({
      success: true,
      data: {
        totalEnquiries: records.length,
        statusCounts,
        totalEstimatedValue: {
          min: totalEstimatedValueMin,
          max: totalEstimatedValueMax,
          currency: 'INR',
          label: 'Estimated Ballpark Project Value',
        },
        propertyDistribution,
        finishDistribution,
        pricingCompleteness,
        recentEnquiries,
      },
    })
  } catch (error) {
    console.error('Dashboard metrics error:', error)
    return NextResponse.json({ success: false, error: 'Failed to compute dashboard metrics.' }, { status: 500 })
  }
}
