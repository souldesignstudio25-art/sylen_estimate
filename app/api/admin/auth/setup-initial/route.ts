import { NextResponse } from 'next/server'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import { recordAuditLog } from '@/lib/auth/server'
import type { AdminUser } from '@/types'

export const runtime = 'nodejs'

/**
 * Setup Initial Super Admin endpoint.
 * Only allowed if zero active admins exist in the database, or with a secure setup key.
 */
export async function POST(request: Request) {
  const adminAuth = getAdminAuth()
  const db = getAdminDb()

  if (!adminAuth || !db) {
    return NextResponse.json(
      { success: false, error: 'Firebase Admin SDK is not configured.' },
      { status: 503 }
    )
  }

  try {
    const { email, password, fullName, setupSecret } = await request.json()

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { success: false, error: 'Email, password and full name are required.' },
        { status: 400 }
      )
    }

    // Check existing admins count
    const existingAdmins = await db.collection('admins').limit(1).get()
    const isFirstAdmin = existingAdmins.empty

    // If not first admin, require setupSecret if configured, else forbid
    const expectedSecret = process.env.ADMIN_SETUP_SECRET
    if (!isFirstAdmin) {
      if (!expectedSecret || setupSecret !== expectedSecret) {
        return NextResponse.json(
          {
            success: false,
            error: 'An administrator account already exists. Use the Admin User Management panel to add new administrators.',
          },
          { status: 403 }
        )
      }
    }

    // Check if user already exists in Firebase Auth
    let userRecord
    try {
      userRecord = await adminAuth.getUserByEmail(email)
    } catch {
      // User doesn't exist, create it
      userRecord = await adminAuth.createUser({
        email,
        password,
        displayName: fullName,
      })
    }

    const now = new Date().toISOString()
    const adminData: AdminUser = {
      uid: userRecord.uid,
      email,
      fullName,
      role: 'Super Admin',
      isActive: true,
      createdAt: now,
    }

    await db.collection('admins').doc(userRecord.uid).set(adminData)

    await recordAuditLog({
      adminUid: userRecord.uid,
      adminEmail: email,
      action: 'INITIAL_SUPER_ADMIN_SETUP',
      collectionName: 'admins',
      documentId: userRecord.uid,
      updatedData: { email, fullName, role: 'Super Admin' },
    })

    return NextResponse.json({
      success: true,
      message: 'Super Admin account successfully provisioned.',
      data: { uid: userRecord.uid, email, fullName, role: 'Super Admin' },
    })
  } catch (error: unknown) {
    console.error('Setup initial admin error:', error)
    let errorMessage = error instanceof Error ? error.message : 'Failed to provision Super Admin.'
    
    // Catch Firebase Auth uninitialized error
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
