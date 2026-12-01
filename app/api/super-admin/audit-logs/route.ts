import { NextResponse } from 'next/server'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { authenticateSuperAdminRequest } from '@/lib/super-admin/auth-server'
import { getAdminDb } from '@/lib/firebase/admin'
import type { SuperAdminAuditEntry } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

// Intentionally GET-only: audit logs are append-only immutable security records.
export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'audit_logs:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const url = new URL(request.url)
    const scope = url.searchParams.get('scope') || 'all'
    const search = (url.searchParams.get('search') || '').trim().toLowerCase()
    const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 500)

    const snap = await db.collection('auditLogs').orderBy('timestamp', 'desc').limit(limit).get()
    let entries = snap.docs.map((d: QueryDocumentSnapshot) => {
      const data = d.data() as Record<string, unknown>
      return {
        id: d.id,
        adminUid: String(data.adminUid || ''),
        adminEmail: String(data.adminEmail || ''),
        actorRole: data.actorRole,
        scope: (data.scope as 'super_admin' | 'admin') || 'admin',
        action: String(data.action || ''),
        collectionName: String(data.collectionName || ''),
        documentId: String(data.documentId || ''),
        ipAddress: data.ipAddress ? String(data.ipAddress) : undefined,
        userAgent: data.userAgent ? String(data.userAgent) : undefined,
        previousData: (data.previousData as Record<string, unknown> | null) ?? null,
        updatedData: (data.updatedData as Record<string, unknown> | null) ?? null,
        timestamp: String(data.timestamp || ''),
      } as SuperAdminAuditEntry
    })

    if (scope !== 'all') {
      entries = entries.filter((e) => e.scope === scope)
    }

    if (search) {
      entries = entries.filter(
        (e) =>
          e.action.toLowerCase().includes(search) ||
          e.adminEmail.toLowerCase().includes(search) ||
          e.collectionName.toLowerCase().includes(search) ||
          e.documentId.toLowerCase().includes(search)
      )
    }

    return NextResponse.json({ success: true, data: entries })
  } catch (error) {
    console.error('Error reading audit logs:', error)
    return NextResponse.json({ success: false, error: 'Failed to load audit logs.' }, { status: 500 })
  }
}
