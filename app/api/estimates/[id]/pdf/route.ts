import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { generateEstimatePdfBuffer } from '@/lib/exterior/pdf-engine'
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

    // Generate PDF using exact BEIGE.pdf letterhead template
    const pdfBytes = await generateEstimatePdfBuffer(estimate)

    const filename = `SYLEN_DESIGNS_${estimate.estimateId || 'Estimate'}.pdf`

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${filename}"`,
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  } catch (error) {
    console.error('Error generating PDF view:', error)
    return new NextResponse('Failed to generate PDF view', { status: 500 })
  }
}
