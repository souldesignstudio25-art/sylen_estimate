import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getExteriorAreaSettingsServer, saveExteriorAreaSettingsServer } from '@/lib/exterior/service'
import type { AreaCalculationSettings } from '@/types/exterior'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const settings = await getExteriorAreaSettingsServer()
    return NextResponse.json({ success: true, data: settings })
  } catch (error) {
    console.error('Error fetching area settings:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve area calculation settings' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = (await request.json()) as Partial<AreaCalculationSettings>

    const allowance = Number(body.wallCirculationAllowancePercent)
    if (isNaN(allowance) || allowance < 10 || allowance > 30) {
      return NextResponse.json({ success: false, error: 'Wall and circulation allowance must be between 10% and 30%' }, { status: 400 })
    }

    const settings: AreaCalculationSettings = {
      wallCirculationAllowancePercent: allowance,
      openToSkyContributionPercent: Number(body.openToSkyContributionPercent ?? 0),
      partiallyCoveredContributionPercent: Number(body.partiallyCoveredContributionPercent ?? 50),
      coveredContributionPercent: Number(body.coveredContributionPercent ?? 100),
      enclosedContributionPercent: Number(body.enclosedContributionPercent ?? 100),
    }

    await saveExteriorAreaSettingsServer(settings, auth.admin?.email)
    return NextResponse.json({ success: true, data: settings })
  } catch (error) {
    console.error('Error updating area calculation settings:', error)
    return NextResponse.json({ success: false, error: 'Failed to update area calculation settings' }, { status: 500 })
  }
}
