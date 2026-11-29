import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import {
  getEstimatorOptions,
  createEstimatorOption,
  updateEstimatorOption,
  deleteEstimatorOption,
  seedEstimatorOptions,
} from '@/lib/spaces/service'
import type { OptionCategory, ExteriorOptionGroup } from '@/types'

export const dynamic = 'force-dynamic'

/**
 * GET: Retrieve Options for Admin Panel (Interior or Exterior)
 */
export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const category = (searchParams.get('category') || 'interior') as OptionCategory
    const group = (searchParams.get('group') as ExteriorOptionGroup) || undefined
    const status = searchParams.get('status') || 'all'

    const includeInactive = status === 'all' || status === 'inactive'
    const items = await getEstimatorOptions(category, {
      group,
      includeInactive,
      includeArchived: false,
    })

    const filtered = status === 'inactive' ? items.filter((i) => !i.isActive) : items

    return NextResponse.json({ success: true, data: filtered })
  } catch (error) {
    console.error('Error fetching admin spaces/options:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve options.' },
      { status: 500 }
    )
  }
}

/**
 * POST: Create a New Option or Trigger Category Seeding
 */
export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = await request.json()

    // Bulk Seed Action
    if (body.action === 'seed') {
      const category = (body.category || 'interior') as OptionCategory
      const result = await seedEstimatorOptions(category, auth.admin!.email, auth.admin!.uid)
      return NextResponse.json({
        success: true,
        message: `Successfully synchronized ${result.count} standard ${category} options.`,
      })
    }

    // Create New Option
    const {
      category,
      name,
      slug,
      group,
      subtitle,
      description,
      imageUrl,
      displayOrder,
      baseMinPrice,
      baseMaxPrice,
      isActive,
    } = body

    if (!category || !name || !description) {
      return NextResponse.json(
        { success: false, error: 'Category, name, and description are required fields.' },
        { status: 400 }
      )
    }

    if (category === 'exterior' && !group) {
      return NextResponse.json(
        { success: false, error: 'Exterior options must specify a group ("type" or "scope").' },
        { status: 400 }
      )
    }

    const created = await createEstimatorOption(
      {
        category,
        name,
        slug,
        group,
        subtitle,
        description,
        imageUrl,
        displayOrder: Number(displayOrder) || 1,
        baseMinPrice: baseMinPrice !== undefined ? Number(baseMinPrice) : undefined,
        baseMaxPrice: baseMaxPrice !== undefined ? Number(baseMaxPrice) : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      auth.admin!.email,
      auth.admin!.uid
    )

    return NextResponse.json({
      success: true,
      data: created,
      message: `${category === 'interior' ? 'Interior space' : 'Exterior option'} created successfully.`,
    })
  } catch (error: unknown) {
    console.error('Error creating space/option:', error)
    const msg = error instanceof Error ? error.message : 'Failed to create option.'
    return NextResponse.json({ success: false, error: msg }, { status: 400 })
  }
}

/**
 * PUT: Update an Existing Option
 */
export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = await request.json()
    const { id, spaceId, updates } = body
    const targetId = id || spaceId

    if (!targetId || typeof targetId !== 'string') {
      return NextResponse.json({ success: false, error: 'Option ID is required.' }, { status: 400 })
    }

    if (!updates || typeof updates !== 'object') {
      return NextResponse.json({ success: false, error: 'Updates object is required.' }, { status: 400 })
    }

    await updateEstimatorOption(targetId, updates, auth.admin!.email, auth.admin!.uid)

    return NextResponse.json({ success: true, message: 'Option updated successfully.' })
  } catch (error: unknown) {
    console.error('Error updating space/option:', error)
    const msg = error instanceof Error ? error.message : 'Failed to update option.'
    return NextResponse.json({ success: false, error: msg }, { status: 400 })
  }
}

/**
 * DELETE: Delete or Archive an Option (with Reference Safeguards)
 */
export async function DELETE(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ success: false, error: 'Option ID is required.' }, { status: 400 })
    }

    const result = await deleteEstimatorOption(id, auth.admin!.email, auth.admin!.uid)

    return NextResponse.json({
      success: true,
      archived: result.archived,
      message: result.message,
    })
  } catch (error: unknown) {
    console.error('Error deleting space/option:', error)
    const msg = error instanceof Error ? error.message : 'Failed to delete option.'
    return NextResponse.json({ success: false, error: msg }, { status: 400 })
  }
}
