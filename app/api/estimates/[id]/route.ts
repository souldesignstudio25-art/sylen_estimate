import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  if (!id) {
    return NextResponse.json({ success: false, error: 'Missing estimate ID.' }, { status: 400 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json(
      { success: false, error: 'Database is not initialized.' },
      { status: 503 }
    )
  }

  try {
    const docSnap = await db.collection('estimates').doc(id).get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Estimate not found.' }, { status: 404 })
    }

    const data = docSnap.data()
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('Error fetching estimate by id:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve estimate.' },
      { status: 500 }
    )
  }
}
