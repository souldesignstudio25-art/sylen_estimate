import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getExteriorCustomizationRatesServer, saveExteriorCustomizationRateServer } from '@/lib/exterior/service'
import type { ExteriorCustomizationRateConfig } from '@/types/exterior'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const rates = await getExteriorCustomizationRatesServer()
    return NextResponse.json({ success: true, data: rates })
  } catch (error) {
    console.error('Error fetching customization rates:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve customization rates' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = (await request.json()) as Partial<ExteriorCustomizationRateConfig>

    if (!body.packageTier || !['basic', 'standard', 'premium'].includes(body.packageTier)) {
      return NextResponse.json({ success: false, error: 'Valid package tier is required' }, { status: 400 })
    }

    const minRate = Number(body.minRate)
    const maxRate = Number(body.maxRate)

    if (isNaN(minRate) || isNaN(maxRate) || minRate <= 0 || maxRate <= 0) {
      return NextResponse.json({ success: false, error: 'Rates must be positive numbers' }, { status: 400 })
    }

    if (minRate > maxRate) {
      return NextResponse.json({ success: false, error: 'Minimum rate cannot exceed maximum rate' }, { status: 400 })
    }

    const rateConfig: ExteriorCustomizationRateConfig = {
      packageTier: body.packageTier,
      packageName: body.packageName || `${body.packageTier.toUpperCase()} Customization`,
      minRate,
      maxRate,
      description: body.description?.trim(),
      displayOrder: body.displayOrder || (body.packageTier === 'basic' ? 1 : body.packageTier === 'standard' ? 2 : 3),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    }

    await saveExteriorCustomizationRateServer(rateConfig, auth.admin?.email)
    return NextResponse.json({ success: true, data: rateConfig })
  } catch (error) {
    console.error('Error updating customization rate:', error)
    return NextResponse.json({ success: false, error: 'Failed to update customization rate' }, { status: 500 })
  }
}
