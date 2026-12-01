import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { isValidSuperAdminRole } from '@/lib/super-admin/rbac'
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin'
import type { SuperAdminUser } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const createMemberSchema = z.object({
  email: z.string().trim().email('Valid email address required.'),
  fullName: z.string().trim().min(2).max(120),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters.')
    .regex(/[A-Z]/, 'Password requires uppercase character.')
    .regex(/[a-z]/, 'Password requires lowercase character.')
    .regex(/[0-9]/, 'Password requires numeric digit.'),
  role: z.enum([
    'Super Admin',
    'Business Manager',
    'Sales Manager',
    'Sales Executive',
    'Read-only Analyst',
  ]),
})

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'team:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const snap = await db.collection('superAdminUsers').get()
    const users = snap.docs
      .map((d: QueryDocumentSnapshot) => d.data() as SuperAdminUser)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

    return NextResponse.json({ success: true, data: users })
  } catch (error) {
    console.error('Error listing Super Admin team:', error)
    return NextResponse.json({ success: false, error: 'Failed to load team list.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'team:manage')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  // Defense-in-depth: strictly owner Super Admin creates/promotes Super Admin platform accounts
  if (auth.user.role !== 'Super Admin') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Only Super Admin can manage team roles.' },
      { status: 403 }
    )
  }

  const adminAuth = getAdminAuth()
  const db = getAdminDb()
  if (!adminAuth || !db) {
    return NextResponse.json(
      { success: false, error: 'Firebase Admin infrastructure is not initialized.' },
      { status: 503 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const parsed = createMemberSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  const email = parsed.data.email.toLowerCase()
  if (!isValidSuperAdminRole(parsed.data.role)) {
    return NextResponse.json({ success: false, error: 'Invalid role.' }, { status: 400 })
  }

  try {
    let uid: string
    try {
      const existingAuth = await adminAuth.getUserByEmail(email)
      const existingDoc = await db.collection('superAdminUsers').doc(existingAuth.uid).get()
      if (existingDoc.exists) {
        return NextResponse.json(
          { success: false, error: 'A team member with this email already exists.' },
          { status: 409 }
        )
      }
      uid = existingAuth.uid
    } catch {
      const created = await adminAuth.createUser({
        email,
        password: parsed.data.password,
        displayName: parsed.data.fullName,
        emailVerified: true,
      })
      uid = created.uid
    }

    await adminAuth.setCustomUserClaims(uid, {
      superAdminAccess: true,
      superAdminRole: parsed.data.role,
    })

    const now = new Date().toISOString()
    const profile: SuperAdminUser = {
      uid,
      email,
      fullName: parsed.data.fullName,
      role: parsed.data.role,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: auth.user.email,
    }

    await db.collection('superAdminUsers').doc(uid).set(profile)

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_CREATE_TEAM_MEMBER',
      collectionName: 'superAdminUsers',
      documentId: uid,
      updatedData: { email, role: profile.role, fullName: profile.fullName },
      request,
    })

    return NextResponse.json({ success: true, data: profile }, { status: 201 })
  } catch (error) {
    console.error('Error creating Super Admin team member:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create team member.' },
      { status: 500 }
    )
  }
}
