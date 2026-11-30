import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getExteriorServicesServer, saveExteriorServiceServer } from '@/lib/exterior/service'
import type { ExteriorServiceConfig, ExteriorServiceType } from '@/types/exterior'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const services = await getExteriorServicesServer()
    return NextResponse.json({ success: true, data: services })
  } catch (error) {
    console.error('Error fetching exterior services:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve exterior services.' },
      { status: 500 }
    )
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = (await request.json()) as Partial<ExteriorServiceConfig>

    const validIds: ExteriorServiceType[] = [
      'customization-rooms',
      'construction-cost',
      'design-cost',
    ]

    if (!body.id || !validIds.includes(body.id)) {
      return NextResponse.json(
        { success: false, error: 'Valid exterior service identifier is required.' },
        { status: 400 }
      )
    }

    if (!body.name || !body.description) {
      return NextResponse.json(
        { success: false, error: 'Service name and description are required.' },
        { status: 400 }
      )
    }

    // Safety check: ensure at least one service remains active
    if (body.isActive === false) {
      const allServices = await getExteriorServicesServer()
      const remainingActive = allServices.filter(
        (s) => s.id !== body.id && s.isActive
      )
      if (remainingActive.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Cannot disable all three services simultaneously. At least one Exterior service must remain active.',
          },
          { status: 400 }
        )
      }
    }

    const serviceConfig: ExteriorServiceConfig = {
      id: body.id,
      name: body.name.trim(),
      subtitle: body.subtitle?.trim() || '',
      description: body.description.trim(),
      badge: body.badge?.trim() || 'Service',
      displayOrder: Number(body.displayOrder) || 1,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      imageUrl: body.imageUrl !== undefined ? body.imageUrl : undefined,
      cloudinaryPublicId: body.cloudinaryPublicId !== undefined ? body.cloudinaryPublicId : undefined,
      altText: body.altText !== undefined ? body.altText?.trim() : undefined,
      imageWidth: body.imageWidth !== undefined ? Number(body.imageWidth) : undefined,
      imageHeight: body.imageHeight !== undefined ? Number(body.imageHeight) : undefined,
      imageBytes: body.imageBytes !== undefined ? Number(body.imageBytes) : undefined,
    }

    await saveExteriorServiceServer(serviceConfig, auth.admin?.email)
    return NextResponse.json({ success: true, data: serviceConfig })
  } catch (error) {
    console.error('Error saving exterior service:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update exterior service.' },
      { status: 500 }
    )
  }
}
