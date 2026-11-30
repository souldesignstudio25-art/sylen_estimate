import { NextResponse } from 'next/server'
import {
  getExteriorAreaSettingsServer,
  getExteriorConstructionRatesServer,
  getExteriorDesignPackagesServer,
  getExteriorRoomSpecsServer,
} from '@/lib/exterior/service'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const [roomSpecs, constructionRates, designPackages, areaSettings] = await Promise.all([
      getExteriorRoomSpecsServer(),
      getExteriorConstructionRatesServer(),
      getExteriorDesignPackagesServer(),
      getExteriorAreaSettingsServer(),
    ])

    return NextResponse.json({
      success: true,
      data: {
        roomSpecs,
        constructionRates,
        designPackages,
        areaSettings,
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
