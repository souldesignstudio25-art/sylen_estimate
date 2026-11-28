'use client'

import { useState, useEffect } from 'react'
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth'
import { auth, isFirebaseClientConfigured } from '@/lib/firebase/client'
import type { AdminUser } from '@/types'

export interface AdminAuthState {
  user: User | null
  adminProfile: AdminUser | null
  token: string | null
  loading: boolean
  error: string | null
}

const PIN_TOKEN_KEY = 'sylen_admin_pin_token'
const PIN_PROFILE_KEY = 'sylen_admin_profile'

/**
 * Log in to the Admin Panel using the 6-digit PIN configured in .env
 */
export async function loginWithPin(pin: string): Promise<AdminUser> {
  const res = await fetch('/api/admin/auth/pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  })

  const data = await res.json()
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Incorrect 6-digit PIN code.')
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem(PIN_TOKEN_KEY, data.token)
    if (data.data) {
      localStorage.setItem(PIN_PROFILE_KEY, JSON.stringify(data.data))
    }
    window.dispatchEvent(new Event('sylen_auth_changed'))
  }

  return data.data as AdminUser
}

/**
 * Fallback login with Firebase Auth
 */
export async function loginAdmin(email: string, pass: string): Promise<User> {
  if (!auth) {
    throw new Error('Firebase Client Auth is not configured. Please use PIN login.')
  }
  const credential = await signInWithEmailAndPassword(auth, email, pass)
  return credential.user
}

/**
 * Log out from the Admin Panel
 */
export async function logoutAdmin(): Promise<void> {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(PIN_TOKEN_KEY)
    localStorage.removeItem(PIN_PROFILE_KEY)
    window.dispatchEvent(new Event('sylen_auth_changed'))
  }
  if (auth) {
    try {
      await signOut(auth)
    } catch {
      // Ignore client signOut error if auth wasn't active
    }
  }
}

/**
 * Retrieves the current admin ID token or PIN session token for API authorization
 */
export async function getAdminIdToken(): Promise<string | null> {
  if (typeof window !== 'undefined') {
    const pinToken = localStorage.getItem(PIN_TOKEN_KEY)
    if (pinToken) return pinToken
  }

  if (auth && auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken()
    } catch {
      return null
    }
  }

  return null
}

/**
 * React hook to observe and access the current administrator session
 */
export function useAdminAuth() {
  const [state, setState] = useState<AdminAuthState>({
    user: null,
    adminProfile: null,
    token: null,
    loading: true,
    error: null,
  })

  useEffect(() => {
    let isMounted = true

    async function checkAuth() {
      // 1. Check for 6-digit PIN session token first
      if (typeof window !== 'undefined') {
        const pinToken = localStorage.getItem(PIN_TOKEN_KEY)
        if (pinToken) {
          try {
            const res = await fetch('/api/admin/auth/verify', {
              headers: { Authorization: `Bearer ${pinToken}` },
            })
            const data = await res.json()
            if (isMounted) {
              if (data.success && data.data) {
                setState({
                  user: null,
                  adminProfile: data.data,
                  token: pinToken,
                  loading: false,
                  error: null,
                })
                return
              } else {
                localStorage.removeItem(PIN_TOKEN_KEY)
                localStorage.removeItem(PIN_PROFILE_KEY)
              }
            }
          } catch (err) {
            console.error('Error verifying PIN session:', err)
          }
        }
      }

      // 2. Fallback to Firebase client auth if configured
      if (!isFirebaseClientConfigured() || !auth) {
        if (isMounted) {
          setState({
            user: null,
            adminProfile: null,
            token: null,
            loading: false,
            error: null,
          })
        }
        return
      }

      const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
        if (!isMounted) return
        if (!currentUser) {
          setState({
            user: null,
            adminProfile: null,
            token: null,
            loading: false,
            error: null,
          })
          return
        }

        try {
          const token = await currentUser.getIdToken()
          const res = await fetch('/api/admin/auth/verify', {
            headers: { Authorization: `Bearer ${token}` },
          })

          const data = await res.json()
          if (!isMounted) return
          if (data.success && data.data) {
            setState({
              user: currentUser,
              adminProfile: data.data,
              token,
              loading: false,
              error: null,
            })
          } else {
            setState({
              user: currentUser,
              adminProfile: null,
              token,
              loading: false,
              error: data.error || 'Access denied: not an authorized administrator.',
            })
          }
        } catch (err: unknown) {
          if (!isMounted) return
          setState({
            user: currentUser,
            adminProfile: null,
            token: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Authentication verification failed.',
          })
        }
      })

      return () => unsubscribe()
    }

    checkAuth()

    const handleAuthChange = () => {
      checkAuth()
    }

    window.addEventListener('sylen_auth_changed', handleAuthChange)
    window.addEventListener('storage', handleAuthChange)

    return () => {
      isMounted = false
      window.removeEventListener('sylen_auth_changed', handleAuthChange)
      window.removeEventListener('storage', handleAuthChange)
    }
  }, [])

  return state
}
