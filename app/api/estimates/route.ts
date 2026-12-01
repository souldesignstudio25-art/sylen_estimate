import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { estimateSubmissionSchema } from '@/lib/validations/estimate'
import { calculateEstimateServer } from '@/lib/pricing/server'
import { cacheRecentEstimate } from '@/lib/exterior/service'
import { syncLeadOnEstimateCreated } from '@/lib/super-admin/crm-server'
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
    const email = input.email && input.email.trim() ? input.email.trim().toLowerCase() : undefined
    const idempotencyKey = input.idempotencyKey && input.idempotencyKey.trim() ? input.idempotencyKey.trim() : undefined

    const db = getAdminDb()

    // 1. Safe idempotency check: prevent duplicate submissions from rapid double-clicks or identical retries
    if (idempotencyKey && db) {
      try {
        const existingSnap = await db
          .collection('estimates')
          .where('idempotencyKey', '==', idempotencyKey)
          .limit(1)
          .get()

        if (!existingSnap.empty) {
          const existing = existingSnap.docs[0].data() as EstimateRecord
          return NextResponse.json({
            success: true,
            isIdempotentReplay: true,
            data: {
              estimateId: existing.estimateId,
              customerName: existing.fullName,
              country: existing.country,
              countryCode: existing.countryCode,
              mobileNumber: existing.mobileNumber,
              e164PhoneNumber: existing.e164PhoneNumber,
              email: existing.email,
              projectCategory: existing.projectCategory,
              spaceSelectionMode: existing.spaceSelectionMode,
              propertyType: existing.propertyType,
              selectedSpaces: existing.selectedSpaces,
              projectType: existing.projectType,
              exteriorType: existing.exteriorType,
              exteriorScope: existing.exteriorScope,
              finishLevel: existing.finishLevel,
              minPrice: existing.estimatedMinPrice,
              maxPrice: existing.estimatedMaxPrice,
              currency: existing.currency,
              pricingConfigured: existing.pricingConfigured,
              breakdown: existing.calculationBreakdown,
              savedToDatabase: true,
            },
          })
        }
      } catch (idempotencyError) {
        console.warn('Idempotency query notice:', idempotencyError)
      }
    }

    // Dynamic pricing calculation from Firestore
    const pricing = await calculateEstimateServer({
      projectCategory: input.projectCategory,
      spaceSelectionMode: input.spaceSelectionMode,
      propertyType: input.propertyType,
      selectedSpaces: input.selectedSpaces as CustomSpaceId[] | undefined,
      interiorRoomQuantities: input.interiorRoomQuantities,
      interiorCustomDimensions: input.interiorCustomDimensions,
      projectType: input.projectType,
      exteriorType: input.exteriorType as any,
      exteriorScope: input.exteriorScope as any,
      finishLevel: input.finishLevel as any,
      exteriorService: input.exteriorService,
      exteriorPackageTier: input.exteriorPackageTier,
      exteriorTotalArea: input.exteriorTotalArea,
      exteriorSelectedRooms: input.exteriorSelectedRooms as any,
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
      email,
      idempotencyKey,
      projectCategory: input.projectCategory,
      spaceSelectionMode: input.spaceSelectionMode,
      propertyType: input.propertyType,
      selectedSpaces: input.selectedSpaces as CustomSpaceId[] | undefined,
      interiorRoomQuantities: input.interiorRoomQuantities,
      interiorSelectedRooms: pricing.breakdown?.interiorSelectedRooms || input.interiorSelectedRooms,
      interiorRoomInstances: pricing.breakdown?.interiorRoomInstances || input.interiorRoomInstances,
      interiorTotalArea: pricing.breakdown?.interiorTotalArea || input.interiorTotalArea,
      projectType: input.projectType,
      exteriorType: input.exteriorType as any,
      exteriorScope: input.exteriorScope as any,
      finishLevel: input.finishLevel,
      exteriorService: input.exteriorService,
      exteriorPackageTier: input.exteriorPackageTier,
      exteriorTotalArea: input.exteriorTotalArea,
      exteriorSelectedRooms: input.exteriorSelectedRooms as any,
      estimatedMinPrice: pricing.minPrice,
      estimatedMaxPrice: pricing.maxPrice,
      currency: pricing.currency,
      pricingConfigured: pricing.pricingConfigured,
      leadStatus: 'New',
      contactStatus: 'Pending',
      createdAt: now,
      updatedAt: now,
      source: 'SYLEN ENQUIRIES Web Platform',
      isDeleted: false,
      pricingSnapshot: pricing.snapshot,
      calculationBreakdown: pricing.breakdown,
      originalSubmission: {
        fullName: input.fullName,
        mobileNumber: input.mobileNumber,
        e164PhoneNumber: e164,
        email,
        projectCategory: input.projectCategory,
        spaceSelectionMode: input.spaceSelectionMode,
        propertyType: input.propertyType,
        selectedSpaces: input.selectedSpaces as CustomSpaceId[] | undefined,
        projectType: input.projectType,
        exteriorType: input.exteriorType as any,
        exteriorScope: input.exteriorScope as any,
        exteriorService: input.exteriorService,
        exteriorPackageTier: input.exteriorPackageTier,
        exteriorTotalArea: input.exteriorTotalArea,
        finishLevel: input.finishLevel as any,
        estimatedMinPrice: pricing.minPrice,
        estimatedMaxPrice: pricing.maxPrice,
      },
    }

    // Always cache recently calculated estimate in memory for resilient downstream retrieval (PDF view, quick reviews)
    cacheRecentEstimate(estimateRecord)

    // Persist to Cloud Firestore if configured
    let savedToDatabase = false
    if (db) {
      try {
        await db.collection('estimates').doc(estimateId).set(estimateRecord)
        savedToDatabase = true
        await syncLeadOnEstimateCreated(estimateRecord)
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
        email,
        projectCategory: input.projectCategory,
        spaceSelectionMode: input.spaceSelectionMode,
        propertyType: input.propertyType,
        selectedSpaces: input.selectedSpaces,
        interiorRoomQuantities: input.interiorRoomQuantities,
        interiorSelectedRooms: pricing.breakdown?.interiorSelectedRooms,
        interiorTotalArea: pricing.breakdown?.interiorTotalArea,
        projectType: input.projectType,
        exteriorType: input.exteriorType,
        exteriorScope: input.exteriorScope,
        finishLevel: input.finishLevel,
        exteriorService: input.exteriorService,
        exteriorPackageTier: input.exteriorPackageTier,
        exteriorTotalArea: input.exteriorTotalArea,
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
