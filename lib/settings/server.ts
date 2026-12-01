import { unstable_noStore as noStore } from 'next/cache'
import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_FONT_NAME, getFontByName } from '@/lib/typography/fonts'
import { normalizeStudioWhatsAppNumber } from '@/lib/utils/phone'
import type { AppSettings } from '@/types'

export function getDefaultAppSettings(): AppSettings {
  const defaultCountryCode = process.env.NEXT_PUBLIC_DEFAULT_COUNTRY_CODE || '+91'
  return {
    studioName: process.env.NEXT_PUBLIC_STUDIO_NAME || 'SYLEN DESIGNS',
    whatsappNumber: normalizeStudioWhatsAppNumber(
      process.env.NEXT_PUBLIC_WHATSAPP_NUMBER,
      defaultCountryCode
    ),
    officialEmail: process.env.NEXT_PUBLIC_OFFICIAL_EMAIL || 'sylen@sdesign.co.in',
    defaultCurrency: process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || 'INR',
    defaultCountry: process.env.NEXT_PUBLIC_DEFAULT_COUNTRY || 'India',
    defaultCountryCode,
    estimatorEnabled: true,
    fontFamily: DEFAULT_FONT_NAME,
    updatedAt: new Date().toISOString(),
  }
}

export async function getPublicAppSettingsServer(): Promise<AppSettings> {
  noStore()
  const defaults = getDefaultAppSettings()
  const db = getAdminDb()
  if (!db) {
    return defaults
  }

  try {
    const docSnap = await db.collection('appSettings').doc('general').get()
    if (!docSnap.exists) {
      return defaults
    }

    const stored = docSnap.data() as Partial<AppSettings>
    const resolvedCountryCode = stored.defaultCountryCode || defaults.defaultCountryCode
    const resolvedFont = getFontByName(stored.fontFamily || defaults.fontFamily).name

    return {
      ...defaults,
      ...stored,
      whatsappNumber: normalizeStudioWhatsAppNumber(
        stored.whatsappNumber || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER,
        resolvedCountryCode
      ),
      fontFamily: resolvedFont,
    }
  } catch (err) {
    console.warn('Error fetching appSettings from Firestore, using defaults:', err)
    return defaults
  }
}
