import { NextResponse } from 'next/server'
import { getPublicAppSettingsServer } from '@/lib/settings/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const settings = await getPublicAppSettingsServer()
  return NextResponse.json(
    { success: true, data: settings },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  )
}
