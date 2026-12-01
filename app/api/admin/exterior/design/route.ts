import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getExteriorDesignPackagesServer, saveExteriorDesignPackageServer } from '@/lib/exterior/service'
import type { ExteriorDesignPackageConfig } from '@/types/exterior'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const packages = await getExteriorDesignPackagesServer()
    return NextResponse.json({ success: true, data: packages })
  } catch (error) {
    console.error('Error fetching design packages:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve design packages' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = (await request.json()) as Partial<ExteriorDesignPackageConfig>

    if (!body.packageTier || !['basic', 'standard', 'premium'].includes(body.packageTier)) {
      return NextResponse.json({ success: false, error: 'Valid package tier is required' }, { status: 400 })
    }

    const minRate = Number(body.minRate)
    const maxRate = Number(body.maxRate)

    if (isNaN(minRate) || isNaN(maxRate) || minRate <= 0 || maxRate <= 0) {
      return NextResponse.json({ success: false, error: 'Design rates must be positive numbers' }, { status: 400 })
    }

    if (minRate > maxRate) {
      return NextResponse.json({ success: false, error: 'Minimum design rate cannot exceed maximum design rate' }, { status: 400 })
    }

    const packageName = body.packageName?.trim()
    if (!packageName) {
      return NextResponse.json({ success: false, error: 'Package name is required' }, { status: 400 })
    }

    const displayOrder = Number(body.displayOrder)
    const pkgConfig: ExteriorDesignPackageConfig = {
      packageTier: body.packageTier,
      packageName,
      minRate,
      maxRate,
      deliverables: Array.isArray(body.deliverables) ? body.deliverables.filter(Boolean) : [],
      description: body.description?.trim() || '',
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      displayOrder: Number.isFinite(displayOrder) && displayOrder >= 1 ? displayOrder : 1,
    }

    await saveExteriorDesignPackageServer(pkgConfig, auth.admin?.email)
    return NextResponse.json({ success: true, data: pkgConfig })
  } catch (error) {
    console.error('Error updating design package:', error)
    return NextResponse.json({ success: false, error: 'Failed to update design package' }, { status: 500 })
  }
}
