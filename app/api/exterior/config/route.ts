import { NextResponse } from 'next/server'
import {
  getExteriorAreaSettingsServer,
  getExteriorConstructionRatesServer,
  getExteriorCustomizationRatesServer,
  getExteriorDesignPackagesServer,
  getExteriorRoomSpecsServer,
  getExteriorServicesServer,
} from '@/lib/exterior/service'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const [roomSpecs, constructionRates, customizationRates, designPackages, areaSettings, services] =
      await Promise.all([
        getExteriorRoomSpecsServer(),
        getExteriorConstructionRatesServer(),
        getExteriorCustomizationRatesServer(),
        getExteriorDesignPackagesServer(),
        getExteriorAreaSettingsServer(),
        getExteriorServicesServer(),
      ])

    return NextResponse.json({
      success: true,
      data: {
        roomSpecs,
        constructionRates,
        customizationRates,
        designPackages,
        areaSettings,
        services,
      },
    })
  } catch (error) {
    console.error('Error fetching exterior configuration:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve exterior configuration' },
      { status: 500 }
    )
  }
}
