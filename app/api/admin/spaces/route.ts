import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_CUSTOM_SPACES } from '@/lib/spaces/defaults'
import type { CustomSpaceItem } from '@/types'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: true, data: DEFAULT_CUSTOM_SPACES })
  }

  try {
    const snapshot = await db.collection('customSpaces').orderBy('order', 'asc').get()

    if (snapshot.empty) {
      return NextResponse.json({ success: true, data: DEFAULT_CUSTOM_SPACES })
    }

    const fetched: CustomSpaceItem[] = []
    snapshot.forEach((doc) => {
      const data = doc.data() as CustomSpaceItem
      fetched.push({ ...data, id: (data.id || doc.id) as CustomSpaceItem['id'] })
    })

    const fetchedMap = new Map(fetched.map((s) => [s.id, s]))
    const fullList = DEFAULT_CUSTOM_SPACES.map((def) => {
      const existing = fetchedMap.get(def.id)
      return existing || def
    })

    return NextResponse.json({ success: true, data: fullList })
  } catch (error) {
    console.error('Error fetching admin spaces:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve custom spaces.' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const body = await request.json()
    const { spaceId, updates } = body

    if (!spaceId || typeof spaceId !== 'string') {
      return NextResponse.json({ success: false, error: 'spaceId is required.' }, { status: 400 })
    }

    const docRef = db.collection('customSpaces').doc(spaceId)
    const docSnap = await docRef.get()
    const previousData = docSnap.exists ? docSnap.data() : null

    const payload: Partial<CustomSpaceItem> = {
      ...updates,
      id: spaceId as CustomSpaceItem['id'],
      updatedAt: new Date().toISOString(),
      updatedBy: auth.admin!.email,
    }

    await docRef.set(payload, { merge: true })

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_CUSTOM_SPACE',
      collectionName: 'customSpaces',
      documentId: spaceId,
      previousData,
      updatedData: payload as Record<string, unknown>,
    })

    return NextResponse.json({ success: true, message: 'Custom space updated successfully.' })
  } catch (error) {
    console.error('Error updating custom space:', error)
    return NextResponse.json({ success: false, error: 'Failed to update custom space.' }, { status: 500 })
  }
}

/**
 * Seed or Reset the 13 Custom Spaces to architectural standards
 */
export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database not initialized.' }, { status: 503 })
  }

  try {
    const batch = db.batch()
    const now = new Date().toISOString()

    for (const space of DEFAULT_CUSTOM_SPACES) {
      const docRef = db.collection('customSpaces').doc(space.id)
      batch.set(
        docRef,
        {
          ...space,
          updatedAt: now,
          updatedBy: auth.admin!.email,
        },
        { merge: true }
      )
    }

    await batch.commit()

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'SEED_DEFAULT_CUSTOM_SPACES',
      collectionName: 'customSpaces',
      documentId: 'bulk_13_spaces',
    })

    return NextResponse.json({
      success: true,
      message: 'All 13 custom spaces seeded and synchronized in Firestore.',
    })
  } catch (error) {
    console.error('Error seeding spaces:', error)
    return NextResponse.json({ success: false, error: 'Failed to seed spaces.' }, { status: 500 })
  }
}
