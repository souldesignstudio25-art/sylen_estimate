import { NextResponse } from 'next/server'
import { authenticateAdminRequest } from '@/lib/auth/server'
import { getExteriorRoomSpecsServer, saveExteriorRoomSpecServer } from '@/lib/exterior/service'
import { getAdminDb } from '@/lib/firebase/admin'
import type { ExteriorRoomSpec } from '@/types/exterior'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const rooms = await getExteriorRoomSpecsServer()
    return NextResponse.json({ success: true, data: rooms })
  } catch (error) {
    console.error('Error fetching exterior room specs:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve room specs' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const body = (await request.json()) as Partial<ExteriorRoomSpec>

    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ success: false, error: 'Room name is required' }, { status: 400 })
    }

    if (!body.basicArea || body.basicArea <= 0 || !body.standardArea || body.standardArea <= 0 || !body.premiumArea || body.premiumArea <= 0) {
      return NextResponse.json({ success: false, error: 'All package square footages must be positive numbers' }, { status: 400 })
    }

    const id = body.id || `room_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
    const spec: ExteriorRoomSpec = {
      id,
      name: body.name.trim(),
      description: body.description?.trim() || '',
      displayOrder: Number(body.displayOrder) || 99,
      basicArea: Number(body.basicArea),
      standardArea: Number(body.standardArea),
      premiumArea: Number(body.premiumArea),
      defaultCoverage: body.defaultCoverage || 'enclosed',
      supportsCoverageToggle: Boolean(body.supportsCoverageToggle),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      isSystem: Boolean(body.isSystem),
    }

    await saveExteriorRoomSpecServer(spec, auth.admin?.email)
    return NextResponse.json({ success: true, data: spec })
  } catch (error) {
    console.error('Error saving exterior room spec:', error)
    return NextResponse.json({ success: false, error: 'Failed to save room specification' }, { status: 500 })
  }
}

export const PUT = POST

export async function DELETE(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ success: false, error: 'Room ID is required' }, { status: 400 })
    }

    const db = getAdminDb()
    if (!db) return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 500 })

    // Check if system room
    const doc = await db.collection('exteriorRoomSpecs').doc(id).get()
    if (doc.exists && doc.data()?.isSystem) {
      return NextResponse.json({ success: false, error: 'Core default room types cannot be deleted. You can deactivate them instead.' }, { status: 400 })
    }

    await db.collection('exteriorRoomSpecs').doc(id).delete()
    return NextResponse.json({ success: true, message: 'Room type deleted' })
  } catch (error) {
    console.error('Error deleting exterior room spec:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete room' }, { status: 500 })
  }
}
