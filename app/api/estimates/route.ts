import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { estimateSubmissionSchema } from '@/lib/validations/estimate'
import { calculateEstimateServer } from '@/lib/pricing/server'
import { validatePhoneNumber } from '@/lib/utils/phone'
import type { CountryCode } from 'libphonenumber-js'
import type { CustomSpaceId, EstimateRecord } from '@/types'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { success: false, error: 'Malformed JSON payload.' },
        { status: 400 }
      )
    }

    // Server-side Zod validation
    const parsed = estimateSubmissionSchema.safeParse(body)
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Invalid questionnaire details submitted.'
      return NextResponse.json({ success: false, error: firstError }, { status: 400 })
    }

    const input = parsed.data
    const phoneVal = validatePhoneNumber(input.mobileNumber, input.countryCode as CountryCode)
    const e164 = phoneVal.isValid ? phoneVal.e164 : input.mobileNumber

    // Dynamic pricing calculation from Firestore
    const pricing = await calculateEstimateServer({
      projectCategory: input.projectCategory,
      spaceSelectionMode: input.spaceSelectionMode,
      propertyType: input.propertyType,
      selectedSpaces: input.selectedSpaces as CustomSpaceId[] | undefined,
      projectType: input.projectType,
      exteriorType: input.exteriorType as any,
      exteriorScope: input.exteriorScope as any,
      finishLevel: input.finishLevel,
    })

    const estimateId = `est_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`
    const now = new Date().toISOString()

    const estimateRecord: EstimateRecord = {
      estimateId,
      fullName: input.fullName,
      country: input.country,
      countryCode: input.countryCode,
      mobileNumber: input.mobileNumber,
      e164PhoneNumber: e164,
      projectCategory: input.projectCategory,
      spaceSelectionMode: input.spaceSelectionMode,
      propertyType: input.propertyType,
      selectedSpaces: input.selectedSpaces as CustomSpaceId[] | undefined,
      projectType: input.projectType,
      exteriorType: input.exteriorType as any,
      exteriorScope: input.exteriorScope as any,
      finishLevel: input.finishLevel,
      estimatedMinPrice: pricing.minPrice,
      estimatedMaxPrice: pricing.maxPrice,
      currency: pricing.currency,
      pricingConfigured: pricing.pricingConfigured,
      leadStatus: 'New',
      contactStatus: 'Pending',
      createdAt: now,
      updatedAt: now,
      source: 'SYLEN DESIGNS Web Estimator',
      isDeleted: false,
      pricingSnapshot: pricing.snapshot,
      calculationBreakdown: pricing.breakdown,
      originalSubmission: {
        fullName: input.fullName,
        mobileNumber: input.mobileNumber,
        e164PhoneNumber: e164,
        projectCategory: input.projectCategory,
        spaceSelectionMode: input.spaceSelectionMode,
        propertyType: input.propertyType,
        selectedSpaces: input.selectedSpaces as CustomSpaceId[] | undefined,
        projectType: input.projectType,
        exteriorType: input.exteriorType as any,
        exteriorScope: input.exteriorScope as any,
        finishLevel: input.finishLevel,
        estimatedMinPrice: pricing.minPrice,
        estimatedMaxPrice: pricing.maxPrice,
      },
    }

    // Persist to Cloud Firestore if configured
    const db = getAdminDb()
    let savedToDatabase = false
    if (db) {
      try {
        await db.collection('estimates').doc(estimateId).set(estimateRecord)
        savedToDatabase = true
      } catch (dbError) {
        console.error('Failed to save estimate to Firestore:', dbError)
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        estimateId,
        customerName: input.fullName,
        country: input.country,
        countryCode: input.countryCode,
        mobileNumber: input.mobileNumber,
        e164PhoneNumber: e164,
        projectCategory: input.projectCategory,
        spaceSelectionMode: input.spaceSelectionMode,
        propertyType: input.propertyType,
        selectedSpaces: input.selectedSpaces,
        projectType: input.projectType,
        exteriorType: input.exteriorType,
        exteriorScope: input.exteriorScope,
        finishLevel: input.finishLevel,
        minPrice: pricing.minPrice,
        maxPrice: pricing.maxPrice,
        currency: pricing.currency,
        pricingConfigured: pricing.pricingConfigured,
        message: pricing.message,
        breakdown: pricing.breakdown,
        savedToDatabase,
      },
    })
  } catch (error) {
    console.error('Estimate submission error:', error)
    return NextResponse.json(
      { success: false, error: 'An unexpected error occurred while preparing your estimate.' },
      { status: 500 }
    )
  }
}
