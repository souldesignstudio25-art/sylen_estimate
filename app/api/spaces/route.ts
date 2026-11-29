import { NextResponse } from 'next/server'
import { getEstimatorOptions } from '@/lib/spaces/service'
import type { OptionCategory, CustomSpaceItem } from '@/types'

export const dynamic = 'force-dynamic'

/**
 * Public Customer-Facing Endpoint for Estimator Options
 * - GET /api/spaces -> returns active Interior Spaces (CustomSpaceItem[])
 * - GET /api/spaces?category=interior -> returns active Interior Spaces
 * - GET /api/spaces?category=exterior -> returns active Exterior Types & Scopes
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const category = (searchParams.get('category') || 'interior') as OptionCategory

    if (category === 'exterior') {
      const activeOptions = await getEstimatorOptions('exterior', {
        includeInactive: false,
        includeArchived: false,
      })

      const types = activeOptions.filter((o) => o.group === 'type')
      const scopes = activeOptions.filter((o) => o.group === 'scope')

      return NextResponse.json({
        success: true,
        data: {
          types: types.map((t) => ({
            value: t.slug,
            title: t.name,
            note: t.description,
            subtitle: t.subtitle,
            order: t.displayOrder,
            imageUrl: t.imageUrl,
          })),
          scopes: scopes.map((s) => ({
            value: s.slug,
            title: s.name,
            note: s.description,
            subtitle: s.subtitle,
            order: s.displayOrder,
            imageUrl: s.imageUrl,
          })),
          all: activeOptions,
        },
      })
    }

    // Default: Interior Spaces (formatted as CustomSpaceItem for exact client compatibility)
    const activeOptions = await getEstimatorOptions('interior', {
      includeInactive: false,
      includeArchived: false,
    })

    const spaces: CustomSpaceItem[] = activeOptions.map((o) => ({
      id: o.slug,
      name: o.name,
      subtitle: o.subtitle || '',
      description: o.description,
      order: o.displayOrder,
      isActive: o.isActive,
      baseMinPrice: o.baseMinPrice,
      baseMaxPrice: o.baseMaxPrice,
      imageUrl: o.imageUrl,
      updatedAt: o.updatedAt,
      updatedBy: o.updatedBy,
    }))

    return NextResponse.json({
      success: true,
      data: spaces,
    })
  } catch (error) {
    console.error('Error in public spaces API:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve options.' },
      { status: 500 }
    )
  }
}
