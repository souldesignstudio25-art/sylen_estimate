import { toast as sonnerToast } from 'sonner'
import React from 'react'

export interface ToastOptions {
  description?: string
  id?: string | number
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
}

// Track active toasts to prevent duplicate rapid spamming
const recentToasts = new Map<string, number>()

function shouldThrottle(key: string, cooldownMs = 1500): boolean {
  const now = Date.now()
  const last = recentToasts.get(key)
  if (last && now - last < cooldownMs) {
    return true
  }
  recentToasts.set(key, now)
  return false
}

export const toast = {
  /**
   * Success notification (3.5s default)
   */
  success(message: string, options?: ToastOptions) {
    const key = `success:${message}:${options?.description || ''}`
    if (shouldThrottle(key)) return options?.id || key
    return sonnerToast.success(message, {
      duration: options?.duration ?? 3500,
      description: options?.description,
      id: options?.id,
      action: options?.action,
    })
  },

  /**
   * Error notification (5.5s default)
   */
  error(message: string, options?: ToastOptions) {
    const key = `error:${message}:${options?.description || ''}`
    if (shouldThrottle(key)) return options?.id || key
    return sonnerToast.error(message, {
      duration: options?.duration ?? 5500,
      description: options?.description,
      id: options?.id,
      action: options?.action,
    })
  },

  /**
   * Warning notification (4.5s default)
   */
  warning(message: string, options?: ToastOptions) {
    const key = `warning:${message}:${options?.description || ''}`
    if (shouldThrottle(key)) return options?.id || key
    return sonnerToast.warning(message, {
      duration: options?.duration ?? 4500,
      description: options?.description,
      id: options?.id,
      action: options?.action,
    })
  },

  /**
   * Informational notification (3.5s default)
   */
  info(message: string, options?: ToastOptions) {
    const key = `info:${message}:${options?.description || ''}`
    if (shouldThrottle(key)) return options?.id || key
    return sonnerToast.info(message, {
      duration: options?.duration ?? 3500,
      description: options?.description,
      id: options?.id,
      action: options?.action,
    })
  },

  /**
   * Loading notification (remains visible until resolved or dismissed)
   */
  loading(message: string, options?: Omit<ToastOptions, 'duration'>) {
    return sonnerToast.loading(message, {
      description: options?.description,
      id: options?.id,
    })
  },

  /**
   * Dismiss a specific toast by ID, or all toasts if no ID is passed
   */
  dismiss(id?: string | number) {
    return sonnerToast.dismiss(id)
  },

  /**
   * Wrap an asynchronous promise with auto loading, success, and error states
   */
  promise<T>(
    promise: Promise<T>,
    data: {
      loading: string
      success: string | ((data: T) => string)
      error: string | ((error: unknown) => string)
      description?: string
    }
  ) {
    return sonnerToast.promise(promise, data)
  },
}
