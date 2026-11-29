import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_CUSTOM_SPACES } from '@/lib/spaces/defaults'
import type { CustomSpaceItem } from '@/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({
      success: true,
      data: DEFAULT_CUSTOM_SPACES.filter((s) => s.isActive),
    })
  }

  try {
    const snapshot = await db.collection('customSpaces').orderBy('order', 'asc').get()

    if (snapshot.empty) {
      return NextResponse.json({
        success: true,
        data: DEFAULT_CUSTOM_SPACES.filter((s) => s.isActive),
      })
    }

    const spaces: CustomSpaceItem[] = []
    snapshot.forEach((doc) => {
      const data = doc.data() as CustomSpaceItem
      if (data.isActive !== false) {
        spaces.push({ ...data, id: (data.id || doc.id) as CustomSpaceItem['id'] })
      }
    })

    // If spaces exist, ensure all 13 are represented or merge with defaults
    const spaceMap = new Map(spaces.map((s) => [s.id, s]))
    const merged = DEFAULT_CUSTOM_SPACES.map((def) => {
      const existing = spaceMap.get(def.id)
      return existing || def
    }).filter((s) => s.isActive)

    return NextResponse.json({ success: true, data: merged })
  } catch (error) {
    console.error('Error fetching custom spaces:', error)
    return NextResponse.json({
      success: true,
      data: DEFAULT_CUSTOM_SPACES.filter((s) => s.isActive),
    })
  }
}
