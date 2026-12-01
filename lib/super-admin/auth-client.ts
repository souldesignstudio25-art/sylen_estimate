'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth'
import { auth, isFirebaseClientConfigured } from '@/lib/firebase/client'
import type { SuperAdminUser } from '@/types/super-admin'

export async function loginSuperAdminWithEmail(
  email: string,
  password: string
): Promise<SuperAdminUser> {
  if (!auth || !isFirebaseClientConfigured()) {
    throw new Error(
      'Firebase Authentication is not configured in client environment variables.'
    )
  }

  const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
  const idToken = await credential.user.getIdToken(true)

  const response = await fetch('/api/super-admin/auth/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({}),
  })

  const data = await response.json()
  if (!response.ok || !data.success || !data.user) {
    await signOut(auth).catch(() => {})
    throw new Error(data.error || 'Access denied for Super Admin platform.')
  }

  return data.user as SuperAdminUser
}

export async function bootstrapFirstSuperAdmin(params: {
  email: string
  password: string
  fullName: string
  bootstrapSecret: string
}): Promise<SuperAdminUser> {
  const response = await fetch('/api/super-admin/auth/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })

  const data = await response.json()
  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Bootstrap failed.')
  }

  // Immediately sign in with Firebase Auth to acquire ID token + HttpOnly session cookie
  return loginSuperAdminWithEmail(params.email, params.password)
}

export async function logoutSuperAdmin(): Promise<void> {
  try {
    await fetch('/api/super-admin/auth/logout', { method: 'POST' })
  } catch {
    // ignore network errors on logout
  }

  if (auth) {
    try {
      await signOut(auth)
    } catch {
      // ignore firebase signout error
    }
  }
}

export async function getSuperAdminIdToken(): Promise<string | null> {
  if (!auth?.currentUser) return null
  try {
    return await auth.currentUser.getIdToken()
  } catch {
    return null
  }
}

export async function superAdminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  const idToken = await getSuperAdminIdToken()
  if (idToken) {
    headers.set('Authorization', `Bearer ${idToken}`)
  }
  return fetch(input, {
    ...init,
    credentials: 'same-origin',
    headers,
  })
}

export function useSuperAdminAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<SuperAdminUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const verifySession = useCallback(async (firebaseUser: User | null) => {
    try {
      const headers: HeadersInit = {}
      if (firebaseUser) {
        const token = await firebaseUser.getIdToken()
        headers['Authorization'] = `Bearer ${token}`
      }

      const res = await fetch('/api/super-admin/auth/verify', {
        credentials: 'same-origin',
        headers,
      })

      if (res.ok) {
        const data = await res.json()
        if (data.authenticated && data.user) {
          setProfile(data.user as SuperAdminUser)
          setError(null)
          return
        }
      }

      const data = await res.json().catch(() => ({}))
      setProfile(null)
      setError(data.error || null)
    } catch {
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!auth) {
      verifySession(null)
      return
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser)
      verifySession(firebaseUser)
    })

    return () => unsubscribe()
  }, [verifySession])

  return {
    user,
    profile,
    loading,
    error,
    refresh: () => verifySession(auth?.currentUser ?? null),
  }
}
