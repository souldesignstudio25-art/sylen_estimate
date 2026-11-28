import { NextResponse } from 'next/server'
import { createPinSessionToken, getPinAdminUser, recordAuditLog } from '@/lib/auth/server'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const { pin } = body

    if (!pin || typeof pin !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Please enter the 6-digit access PIN.' },
        { status: 400 }
      )
    }

    const trimmedPin = pin.trim()
    const configuredPin = (process.env.ADMIN_PIN || '789123').trim()

    if (trimmedPin !== configuredPin) {
      await recordAuditLog({
        adminUid: 'unauthenticated',
        adminEmail: 'unknown_attempt',
        action: 'FAILED_ADMIN_PIN_LOGIN_ATTEMPT',
        collectionName: 'security',
        documentId: 'pin_login',
        updatedData: { timestamp: new Date().toISOString() },
      })

      return NextResponse.json(
        { success: false, error: 'Incorrect 6-digit PIN code. Access denied.' },
        { status: 401 }
      )
    }

    // Generate signed HMAC token
    const token = createPinSessionToken(configuredPin)
    const admin = getPinAdminUser()

    // Record successful admin authentication into audit logs
    await recordAuditLog({
      adminUid: admin.uid,
      adminEmail: admin.email,
      action: 'SUCCESSFUL_ADMIN_PIN_LOGIN',
      collectionName: 'security',
      documentId: 'pin_login',
      updatedData: { role: admin.role, loggedInAt: new Date().toISOString() },
    })

    return NextResponse.json({
      success: true,
      message: 'Access granted.',
      token,
      data: admin,
    })
  } catch (error) {
    console.error('PIN authentication error:', error)
    return NextResponse.json(
      { success: false, error: 'Server authentication error.' },
      { status: 500 }
    )
  }
}
