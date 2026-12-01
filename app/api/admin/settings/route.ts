import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { getDefaultAppSettings } from '@/lib/settings/server'
import { DEFAULT_FONT_NAME, getFontByName, isSupportedFontName } from '@/lib/typography/fonts'
import { normalizeStudioWhatsAppNumber } from '@/lib/utils/phone'
import type { AppSettings } from '@/types'

export const dynamic = 'force-dynamic'

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
}

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const defaultSettings = getDefaultAppSettings()
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: true, data: defaultSettings }, { headers: NO_CACHE_HEADERS })
  }

  try {
    const docSnap = await db.collection('appSettings').doc('general').get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: true, data: defaultSettings }, { headers: NO_CACHE_HEADERS })
    }

    const stored = docSnap.data() as Partial<AppSettings>
    const countryCode = stored.defaultCountryCode || defaultSettings.defaultCountryCode
    return NextResponse.json(
      {
        success: true,
        data: {
          ...defaultSettings,
          ...stored,
          whatsappNumber: normalizeStudioWhatsAppNumber(stored.whatsappNumber, countryCode),
          fontFamily: getFontByName(stored.fontFamily || DEFAULT_FONT_NAME).name,
        },
      },
      { headers: NO_CACHE_HEADERS }
    )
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
    const defaultSettings = getDefaultAppSettings()
    const docRef = db.collection('appSettings').doc('general')
    const docSnap = await docRef.get()
    const previous = docSnap.exists ? (docSnap.data() as Partial<AppSettings>) : defaultSettings

    let resolvedFont = getFontByName(previous?.fontFamily || DEFAULT_FONT_NAME).name
    if (body.fontFamily !== undefined) {
      if (typeof body.fontFamily !== 'string' || !isSupportedFontName(body.fontFamily)) {
        return NextResponse.json(
          { success: false, error: 'Selected font family is not supported.' },
          { status: 400 }
        )
      }
      resolvedFont = getFontByName(body.fontFamily).name
    }

    const countryCode = body.defaultCountryCode || previous?.defaultCountryCode || defaultSettings.defaultCountryCode
    const updatedSettings: AppSettings = {
      studioName: body.studioName || previous?.studioName || defaultSettings.studioName,
      whatsappNumber: normalizeStudioWhatsAppNumber(
        body.whatsappNumber || previous?.whatsappNumber,
        countryCode
      ),
      officialEmail: body.officialEmail || previous?.officialEmail || defaultSettings.officialEmail,
      defaultCurrency: body.defaultCurrency || previous?.defaultCurrency || defaultSettings.defaultCurrency,
      defaultCountry: body.defaultCountry || previous?.defaultCountry || defaultSettings.defaultCountry,
      defaultCountryCode: countryCode,
      estimatorEnabled:
        body.estimatorEnabled !== undefined
          ? Boolean(body.estimatorEnabled)
          : (previous?.estimatorEnabled ?? true),
      fontFamily: resolvedFont,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin!.email,
    }

    await docRef.set(updatedSettings, { merge: true })

    // Invalidate cached SSR pages and layout so public site reflects updated font immediately
    revalidatePath('/', 'layout')
    revalidatePath('/admin/appearance')
    revalidatePath('/admin/settings')

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_APP_SETTINGS',
      collectionName: 'appSettings',
      documentId: 'general',
      previousData: previous as Record<string, unknown>,
      updatedData: updatedSettings as unknown as Record<string, unknown>,
    })

    return NextResponse.json(
      { success: true, data: updatedSettings, message: 'Settings saved successfully.' },
      { headers: NO_CACHE_HEADERS }
    )
  } catch (error) {
    console.error('Error saving settings:', error)
    return NextResponse.json({ success: false, error: 'Failed to save application settings.' }, { status: 500 })
  }
}
