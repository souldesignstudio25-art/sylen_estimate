import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import type { AdminRole, AdminUser } from '@/types'

export const dynamic = 'force-dynamic'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ uid: string }> }
) {
  const auth = await authenticateAdminRequest(request, ['Super Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { uid } = await params
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const docRef = db.collection('admins').doc(uid)
    const docSnap = await docRef.get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Administrator not found.' }, { status: 404 })
    }

    const previous = docSnap.data() as AdminUser
    const body = await request.json()
    const updates: Partial<AdminUser> = {}

    if (body.role !== undefined) {
      const validRoles: AdminRole[] = ['Super Admin', 'Admin', 'Manager']
      if (!validRoles.includes(body.role)) {
        return NextResponse.json({ success: false, error: 'Invalid role.' }, { status: 400 })
      }
      updates.role = body.role
    }

    if (body.isActive !== undefined) {
      updates.isActive = Boolean(body.isActive)
    }

    await docRef.update(updates)

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_ADMIN_USER',
      collectionName: 'admins',
      documentId: uid,
      previousData: { role: previous.role, isActive: previous.isActive },
      updatedData: updates as Record<string, unknown>,
    })

    const updated = (await docRef.get()).data()
    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Error updating admin:', error)
    return NextResponse.json({ success: false, error: 'Failed to update administrator.' }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ uid: string }> }
) {
  const auth = await authenticateAdminRequest(request, ['Super Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { uid } = await params
  if (uid === auth.admin!.uid) {
    return NextResponse.json({ success: false, error: 'You cannot delete your own account.' }, { status: 400 })
  }

  const adminAuth = getAdminAuth()
  const db = getAdminDb()
  if (!adminAuth || !db) {
    return NextResponse.json({ success: false, error: 'Firebase Admin is not initialized.' }, { status: 503 })
  }

  try {
    const docRef = db.collection('admins').doc(uid)
    const docSnap = await docRef.get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Administrator not found.' }, { status: 404 })
    }

    const data = docSnap.data() as AdminUser
    await docRef.delete()

    try {
      await adminAuth.deleteUser(uid)
    } catch (authErr) {
      console.warn('Could not delete user from Firebase Auth directly:', authErr)
    }

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'DELETE_ADMIN_USER',
      collectionName: 'admins',
      documentId: uid,
      previousData: data as unknown as Record<string, unknown>,
    })

    return NextResponse.json({ success: true, message: 'Administrator account deleted.' })
  } catch (error) {
    console.error('Error deleting admin:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete administrator.' }, { status: 500 })
  }
}
