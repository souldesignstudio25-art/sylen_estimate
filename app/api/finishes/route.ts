import { NextResponse } from 'next/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_FINISH_GALLERIES } from '@/lib/finishes/defaults'
import type { FinishLevel, FinishLevelGallery } from '@/types'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const db = getAdminDb()
    const galleries: Record<FinishLevel, FinishLevelGallery> = {
      essential: { ...DEFAULT_FINISH_GALLERIES.essential },
      premium: { ...DEFAULT_FINISH_GALLERIES.premium },
      luxury: { ...DEFAULT_FINISH_GALLERIES.luxury },
    }

    if (db) {
      try {
        const snap = await db.collection('finishLevels').get()
        if (!snap.empty) {
          snap.forEach((doc) => {
            const data = doc.data() as Partial<FinishLevelGallery>
            const key = doc.id as FinishLevel
            if (galleries[key] && data) {
              // Respect administrator-saved images:
              // If data.images is an array (even if empty after deletions), use the active ones.
              // NEVER resurrect deleted default images if the administrator configured this gallery.
              const activeImages = Array.isArray(data.images)
                ? data.images
                    .filter((img) => img.isActive !== false)
                    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
                : galleries[key].images

              galleries[key] = {
                ...galleries[key],
                ...data,
                finishLevel: key,
                images: activeImages,
              }
            }
          })
        }
      } catch (firestoreError) {
        console.warn('Firestore fetch for finishLevels failed, using curated defaults:', firestoreError)
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: galleries,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
          'CDN-Cache-Control': 'no-store',
          'Vercel-CDN-Cache-Control': 'no-store',
          Pragma: 'no-cache',
          Expires: '0',
        },
      }
    )
  } catch (error) {
    console.error('Error fetching finish level galleries:', error)
    return NextResponse.json(
      {
        success: true,
        data: DEFAULT_FINISH_GALLERIES,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
        },
      }
    )
  }
}
