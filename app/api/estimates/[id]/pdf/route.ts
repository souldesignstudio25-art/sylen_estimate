import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { generateEstimatePdfHtml } from '@/lib/exterior/pdf-template'
import { getCachedEstimate } from '@/lib/exterior/service'
import type { EstimateRecord } from '@/types'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    let estimate: EstimateRecord | undefined

    const db = getAdminDb()
    if (db) {
      try {
        const doc = await db.collection('estimates').doc(id).get()
        if (doc.exists) {
          estimate = doc.data() as EstimateRecord
        }
      } catch (dbError) {
        console.warn('Firestore estimate fetch notice, checking cache fallback:', dbError)
      }
    }

    if (!estimate) {
      estimate = getCachedEstimate(id)
    }

    if (!estimate) {
      return new NextResponse('Estimate enquiry not found', { status: 404 })
    }

    const html = generateEstimatePdfHtml(estimate)

    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  } catch (error) {
    console.error('Error generating PDF view:', error)
    return new NextResponse('Failed to generate PDF view', { status: 500 })
  }
}
