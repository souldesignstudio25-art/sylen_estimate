import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_STUDIO_WHATSAPP_NUMBER, normalizeStudioWhatsAppNumber } from '@/lib/utils/phone'
import type { AppSettings } from '@/types'

export const dynamic = 'force-dynamic'

const defaultSettings: AppSettings = {
  studioName: 'SYLEN DESIGNS',
  whatsappNumber: DEFAULT_STUDIO_WHATSAPP_NUMBER,
  officialEmail: 'sylen@sdesign.co.in',
  defaultCurrency: 'INR',
  defaultCountry: 'India',
  defaultCountryCode: '+91',
  estimatorEnabled: true,
  fontFamily: 'Arial',
  updatedAt: new Date().toISOString(),
}

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: true, data: defaultSettings })
  }

  try {
    const docSnap = await db.collection('appSettings').doc('general').get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: true, data: defaultSettings })
    }

    const stored = docSnap.data() as Partial<AppSettings>
    const countryCode = stored.defaultCountryCode || defaultSettings.defaultCountryCode
    return NextResponse.json({
      success: true,
      data: {
        ...defaultSettings,
        ...stored,
        whatsappNumber: normalizeStudioWhatsAppNumber(stored.whatsappNumber, countryCode),
      },
    })
  } catch (error) {
    console.error('Error fetching settings:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve application settings.' }, { status: 500 })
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
    const body = await request.json()
    const docRef = db.collection('appSettings').doc('general')
    const docSnap = await docRef.get()
    const previous = docSnap.exists ? docSnap.data() : defaultSettings

    const countryCode = body.defaultCountryCode || previous?.defaultCountryCode || '+91'
    const updatedSettings: AppSettings = {
      studioName: body.studioName || previous?.studioName || 'SYLEN DESIGNS',
      whatsappNumber: normalizeStudioWhatsAppNumber(
        body.whatsappNumber || previous?.whatsappNumber,
        countryCode
      ),
      officialEmail: body.officialEmail || previous?.officialEmail || 'sylen@sdesign.co.in',
      defaultCurrency: body.defaultCurrency || previous?.defaultCurrency || 'INR',
      defaultCountry: body.defaultCountry || previous?.defaultCountry || 'India',
      defaultCountryCode: countryCode,
      estimatorEnabled: body.estimatorEnabled !== undefined ? Boolean(body.estimatorEnabled) : true,
      fontFamily: body.fontFamily || previous?.fontFamily || 'Arial',
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin!.email,
    }

    await docRef.set(updatedSettings, { merge: true })

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_APP_SETTINGS',
      collectionName: 'appSettings',
      documentId: 'general',
      previousData: previous as Record<string, unknown>,
      updatedData: updatedSettings as unknown as Record<string, unknown>,
    })

    return NextResponse.json({ success: true, data: updatedSettings, message: 'Settings saved successfully.' })
  } catch (error) {
    console.error('Error saving settings:', error)
    return NextResponse.json({ success: false, error: 'Failed to save application settings.' }, { status: 500 })
  }
}
