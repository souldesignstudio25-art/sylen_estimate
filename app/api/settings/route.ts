import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { AppSettings } from '@/types'

export const dynamic = 'force-dynamic'

const defaultSettings: AppSettings = {
  studioName: process.env.NEXT_PUBLIC_STUDIO_NAME || 'SYLEN DESIGNS',
  whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '919876543210',
  officialEmail: process.env.NEXT_PUBLIC_OFFICIAL_EMAIL || 'sylen@sdesign.co.in',
  defaultCurrency: process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || 'INR',
  defaultCountry: process.env.NEXT_PUBLIC_DEFAULT_COUNTRY || 'India',
  defaultCountryCode: process.env.NEXT_PUBLIC_DEFAULT_COUNTRY_CODE || '+91',
  estimatorEnabled: true,
  fontFamily: 'Arial',
  updatedAt: new Date().toISOString(),
}

export async function GET() {
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: true, data: defaultSettings })
  }

  try {
    const docRef = db.collection('appSettings').doc('general')
    const docSnap = await docRef.get()

    if (!docSnap.exists) {
      return NextResponse.json({ success: true, data: defaultSettings })
    }

    const settings = { ...defaultSettings, ...docSnap.data() } as AppSettings
    return NextResponse.json({ success: true, data: settings })
  } catch (err) {
    console.error('Error fetching public settings:', err)
    return NextResponse.json({ success: true, data: defaultSettings })
  }
}
