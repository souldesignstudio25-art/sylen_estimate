import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import {
  isBootstrapEligible,
  recordSuperAdminAuditLog,
  verifyBootstrapSecret,
} from '@/lib/super-admin/auth-server'
import type { SuperAdminUser } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const bootstrapSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters long.')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter.')
    .regex(/[a-z]/, 'Password must contain a lowercase letter.')
    .regex(/[0-9]/, 'Password must contain a number.'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  bootstrapSecret: z.string().min(12, 'Valid bootstrap secret is required.'),
})

export async function GET() {
  const status = await isBootstrapEligible()
  return NextResponse.json({
    success: true,
    data: {
      eligible: status.eligible,
      secretConfigured: status.secretConfigured,
      firebaseConfigured: status.firebaseConfigured,
      hasSuperAdmin: status.existingSuperAdmins > 0,
    },
  })
}

export async function POST(request: Request) {
  const adminAuth = getAdminAuth()
  const db = getAdminDb()

  if (!adminAuth || !db) {
    return NextResponse.json(
      { success: false, error: 'Firebase Admin SDK is not initialized.' },
      { status: 503 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request payload.' }, { status: 400 })
  }

  const parsed = bootstrapSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  // Constant-time secret check BEFORE reading/leaking whether Super Admin exists?
  // Wait: status GET already indicates eligibility cleanly without leaking emails,
  // but check existence first or secret first: if already bootstrapped, permanently reject 403!
  const existingSnap = await db
    .collection('superAdminUsers')
    .where('role', '==', 'Super Admin')
    .limit(1)
    .get()

  if (!existingSnap.empty) {
    return NextResponse.json(
      {
        success: false,
        error: 'Super Admin bootstrap is permanently locked because a Super Admin already exists.',
      },
      { status: 403 }
    )
  }

  if (!verifyBootstrapSecret(parsed.data.bootstrapSecret)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Invalid or unconfigured SUPER_ADMIN_BOOTSTRAP_SECRET.',
      },
      { status: 403 }
    )
  }

  const email = parsed.data.email.toLowerCase()
  const now = new Date().toISOString()

  try {
    let createdUid: string
    try {
      const existingAuthUser = await adminAuth.getUserByEmail(email)
      // Only permit linking if this account is not currently active in normal admins as non-owner, OR update password cleanly
      const updatedUser = await adminAuth.updateUser(existingAuthUser.uid, {
        displayName: parsed.data.fullName,
        password: parsed.data.password,
        emailVerified: true,
        disabled: false,
      })
      createdUid = updatedUser.uid
    } catch {
      const userRecord = await adminAuth.createUser({
        email,
        password: parsed.data.password,
        displayName: parsed.data.fullName,
        emailVerified: true,
      })
      createdUid = userRecord.uid
    }

    await adminAuth.setCustomUserClaims(createdUid, {
      superAdminAccess: true,
      superAdminRole: 'Super Admin',
    })

    const profile: SuperAdminUser = {
      uid: createdUid,
      email,
      fullName: parsed.data.fullName,
      role: 'Super Admin',
      isActive: true,
      bootstrapped: true,
      createdAt: now,
      updatedAt: now,
      createdBy: 'bootstrap',
    }

    // Double check transactionally so concurrent bootstrap requests cannot create two bootstrapped super admins
    await db.runTransaction(async (tx) => {
      const lockSnap = await tx.get(
        db.collection('superAdminUsers').where('role', '==', 'Super Admin').limit(1)
      )
      if (!lockSnap.empty) {
        throw new Error('ALREADY_BOOTSTRAPPED')
      }
      tx.set(db.collection('superAdminUsers').doc(createdUid), profile)
    })

    await recordSuperAdminAuditLog({
      actorUid: createdUid,
      actorEmail: email,
      actorRole: 'Super Admin',
      action: 'SUPER_ADMIN_BOOTSTRAP',
      collectionName: 'superAdminUsers',
      documentId: createdUid,
      updatedData: { email, role: 'Super Admin', bootstrapped: true },
      request,
    })

    return NextResponse.json({ success: true, data: profile }, { status: 201 })
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'ALREADY_BOOTSTRAPPED') {
      return NextResponse.json(
        { success: false, error: 'Bootstrap already completed.' },
        { status: 403 }
      )
    }
    console.error('Super Admin bootstrap failed:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create initial Super Admin account.' },
      { status: 500 }
    )
  }
}
