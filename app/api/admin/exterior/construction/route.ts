import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getExteriorConstructionRatesServer, saveExteriorConstructionRateServer } from '@/lib/exterior/service'
import type { ExteriorConstructionRateConfig } from '@/types/exterior'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const rates = await getExteriorConstructionRatesServer()
    return NextResponse.json({ success: true, data: rates })
  } catch (error) {
    console.error('Error fetching construction rates:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve construction rates' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = (await request.json()) as Partial<ExteriorConstructionRateConfig>

    if (!body.packageTier || !['basic', 'standard', 'premium'].includes(body.packageTier)) {
      return NextResponse.json({ success: false, error: 'Valid package tier is required' }, { status: 400 })
    }

    const minRate = Number(body.minRate)
    const maxRate = Number(body.maxRate)

    if (isNaN(minRate) || isNaN(maxRate) || minRate <= 0 || maxRate <= 0) {
      return NextResponse.json({ success: false, error: 'Rates must be positive numbers' }, { status: 400 })
    }

    if (minRate > maxRate) {
      return NextResponse.json({ success: false, error: 'Minimum quotation rate cannot exceed maximum quotation rate' }, { status: 400 })
    }

    const rateConfig: ExteriorConstructionRateConfig = {
      packageTier: body.packageTier,
      packageName: body.packageName || body.packageTier.toUpperCase(),
      minRate,
      maxRate,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    }

    await saveExteriorConstructionRateServer(rateConfig, auth.admin?.email)
    return NextResponse.json({ success: true, data: rateConfig })
  } catch (error) {
    console.error('Error updating construction rate:', error)
    return NextResponse.json({ success: false, error: 'Failed to update construction rate' }, { status: 500 })
  }
}
