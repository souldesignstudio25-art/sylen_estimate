import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import type { SuperAdminUser } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const updateMemberSchema = z.object({
  role: z
    .enum([
      'Super Admin',
      'Business Manager',
      'Sales Manager',
      'Sales Executive',
      'Read-only Analyst',
    ])
    .optional(),
  isActive: z.boolean().optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
})

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ uid: string }> }
) {
  const auth = await authenticateSuperAdminRequest(request, 'team:manage')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  if (auth.user.role !== 'Super Admin') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Only Super Admin can modify team permissions.' },
      { status: 403 }
    )
  }

  const { uid } = await params
  const adminAuth = getAdminAuth()
  const db = getAdminDb()
  if (!adminAuth || !db) {
    return NextResponse.json({ success: false, error: 'Services unavailable.' }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const parsed = updateMemberSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    const docRef = db.collection('superAdminUsers').doc(uid)
    const snap = await docRef.get()
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Team member not found.' }, { status: 404 })
    }

    const previous = snap.data() as SuperAdminUser

    // Zero-self-demotion / self-lockout / self-promotion safeguard
    if (uid === auth.user.uid) {
      if (parsed.data.role !== undefined && parsed.data.role !== previous.role) {
        return NextResponse.json(
          { success: false, error: 'Self-role modification is prohibited.' },
          { status: 400 }
        )
      }
      if (parsed.data.isActive === false) {
        return NextResponse.json(
          { success: false, error: 'You cannot deactivate your own Super Admin account.' },
          { status: 400 }
        )
      }
    }

    // Ensure at least one active Super Admin remains
    if (
      previous.role === 'Super Admin' &&
      (parsed.data.isActive === false ||
        (parsed.data.role && parsed.data.role !== 'Super Admin'))
    ) {
      const otherOwners = await db
        .collection('superAdminUsers')
        .where('role', '==', 'Super Admin')
        .where('isActive', '==', true)
        .get()
      const remainingActive = otherOwners.docs.filter((d) => d.id !== uid)
      if (remainingActive.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Cannot remove the last active Super Admin.' },
          { status: 400 }
        )
      }
    }

    const now = new Date().toISOString()
    const updates: Partial<SuperAdminUser> = { updatedAt: now }
    if (parsed.data.role !== undefined) updates.role = parsed.data.role
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive
    if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName

    await docRef.update(updates)

    const nextRole = updates.role || previous.role
    const nextActive = updates.isActive !== undefined ? updates.isActive : previous.isActive

    await adminAuth
      .setCustomUserClaims(uid, {
        superAdminAccess: nextActive,
        superAdminRole: nextRole,
      })
      .catch(() => {})

    if (!nextActive) {
      await adminAuth.revokeRefreshTokens(uid).catch(() => {})
    }

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_TEAM_MEMBER',
      collectionName: 'superAdminUsers',
      documentId: uid,
      previousData: { role: previous.role, isActive: previous.isActive },
      updatedData: updates as Record<string, unknown>,
      request,
    })

    const updated = (await docRef.get()).data()
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Error updating team member:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update team member.' },
      { status: 500 }
    )
  }
}
