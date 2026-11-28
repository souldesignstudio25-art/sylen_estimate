import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import type { AdminRole, AdminUser } from '@/types'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const snapshot = await db.collection('admins').get()
    const admins = snapshot.docs.map((doc: QueryDocumentSnapshot) => doc.data() as AdminUser)
    return NextResponse.json({ success: true, data: admins })
  } catch (error) {
    console.error('Error listing admins:', error)
    return NextResponse.json({ success: false, error: 'Failed to list administrators.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await authenticateAdminRequest(request, ['Super Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const adminAuth = getAdminAuth()
  const db = getAdminDb()
  if (!adminAuth || !db) {
    return NextResponse.json({ success: false, error: 'Firebase Admin is not initialized.' }, { status: 503 })
  }

  try {
    const { email, password, fullName, role } = await request.json()

    if (!email || !password || !fullName || !role) {
      return NextResponse.json({ success: false, error: 'Email, password, name and role are required.' }, { status: 400 })
    }

    const validRoles: AdminRole[] = ['Super Admin', 'Admin', 'Manager']
    if (!validRoles.includes(role)) {
      return NextResponse.json({ success: false, error: 'Invalid role assignment.' }, { status: 400 })
    }

    // Create user in Firebase Auth
    const userRecord = await adminAuth.createUser({
      email,
      password,
      displayName: fullName,
    })

    const newAdmin: AdminUser = {
      uid: userRecord.uid,
      email,
      fullName,
      role,
      isActive: true,
      createdAt: new Date().toISOString(),
    }

    await db.collection('admins').doc(userRecord.uid).set(newAdmin)

    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'CREATE_ADMIN_USER',
      collectionName: 'admins',
      documentId: userRecord.uid,
      updatedData: { email, fullName, role },
    })

    return NextResponse.json({ success: true, data: newAdmin, message: 'Administrator created successfully.' })
  } catch (error: unknown) {
    console.error('Error creating admin:', error)
    let errorMessage = error instanceof Error ? error.message : 'Failed to create administrator.'
    const errObj = error as { code?: string; message?: string }
    if (
      errObj?.code === 'auth/configuration-not-found' ||
      errObj?.message?.includes('CONFIGURATION_NOT_FOUND') ||
      errObj?.message?.includes('no configuration corresponding to the provided identifier')
    ) {
      errorMessage = 'Firebase Authentication is not yet enabled in your Firebase Console. Please open your Firebase Console (console.firebase.google.com) -> Build -> Authentication -> click "Get started" -> enable the "Email/Password" sign-in method.'
    }

    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    )
  }
}
