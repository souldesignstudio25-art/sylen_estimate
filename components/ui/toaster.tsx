'use client'

import React from 'react'
import { Toaster as Sonner } from 'sonner'
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Loader2,
} from 'lucide-react'

export function Toaster() {
  return (
    <Sonner
      position="top-right"
      richColors={false}
      expand={false}
      closeButton
      icons={{
        success: <CheckCircle2 className="w-4 h-4 text-[#15803d]" />,
        error: <AlertCircle className="w-4 h-4 text-[#b91c1c]" />,
        warning: <AlertTriangle className="w-4 h-4 text-[#b45309]" />,
        info: <Info className="w-4 h-4 text-[#736046]" />,
        loading: <Loader2 className="w-4 h-4 text-[#736046] animate-spin" />,
      }}
      toastOptions={{
        className: 'sylen-toast',
        classNames: {
          toast: 'sylen-toast',
          title: 'sylen-toast-title',
          description: 'sylen-toast-description',
          actionButton: 'sylen-toast-action',
          cancelButton: 'sylen-toast-cancel',
          closeButton: 'sylen-toast-close',
        },
      }}
    />
  )
}
