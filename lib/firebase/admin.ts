if (typeof window !== 'undefined') {
  throw new Error('Firebase Admin SDK cannot be executed on the client side.')
}

import { initializeApp, getApps, getApp, cert, type App } from 'firebase-admin/app'
import { getAuth, type Auth } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'

interface ServiceAccountCredentials {
  projectId: string
  clientEmail: string
  privateKey: string
}

function getServiceAccountCredentials(): ServiceAccountCredentials | null {
  const base64Key = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64

  if (base64Key) {
    try {
      const decoded = Buffer.from(base64Key, 'base64').toString('utf8')
      const parsed = JSON.parse(decoded)

      const projectId = parsed.project_id || parsed.projectId
      const clientEmail = parsed.client_email || parsed.clientEmail
      let privateKey = parsed.private_key || parsed.privateKey

      if (privateKey && typeof privateKey === 'string') {
        privateKey = privateKey.replace(/\\n/g, '\n')
      }

      if (!projectId || !clientEmail || !privateKey) {
        console.error('Firebase Admin service account JSON is missing project_id, client_email or private_key.')
        return null
      }

      return {
        projectId,
        clientEmail,
        privateKey,
      }
    } catch {
      console.error('Failed to decode or parse FIREBASE_SERVICE_ACCOUNT_BASE64 JSON.')
      return null
    }
  }

  // Fallback to separate environment variables if configured
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  let privateKey = process.env.FIREBASE_PRIVATE_KEY

  if (privateKey && typeof privateKey === 'string') {
    privateKey = privateKey.replace(/\\n/g, '\n')
  }

  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      clientEmail,
      privateKey,
    }
  }

  return null
}

export function isFirebaseAdminConfigured(): boolean {
  return getServiceAccountCredentials() !== null
}

export function getAdminApp(): App | null {
  if (getApps().length > 0) {
    return getApp()
  }

  const creds = getServiceAccountCredentials()
  if (!creds) {
    return null
  }

  try {
    return initializeApp({
      credential: cert(creds),
      projectId: creds.projectId,
    })
  } catch (error) {
    console.error('Firebase Admin initialization error occurred.')
    return null
  }
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp()
  return app ? getAuth(app) : null
}

export function getAdminDb(): Firestore | null {
  const app = getAdminApp()
  if (!app) return null
  const db = getFirestore(app)
  try {
    db.settings({ ignoreUndefinedProperties: true })
  } catch {
    // ignore if settings already applied
  }
  return db
}
