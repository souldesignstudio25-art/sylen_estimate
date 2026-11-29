'use client'

import React, { useEffect, useCallback } from 'react'
import Image from 'next/image'
import { X, ChevronLeft, ChevronRight, Layers } from 'lucide-react'
import type { FinishLevelImage } from '@/types'

interface FinishLightboxProps {
  isOpen: boolean
  onClose: () => void
  images: FinishLevelImage[]
  currentIndex: number
  onNavigate: (index: number) => void
  finishTitle: string
}

export function FinishLightbox({
  isOpen,
  onClose,
  images,
  currentIndex,
  onNavigate,
  finishTitle,
}: FinishLightboxProps) {
  // Handle keyboard events
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isOpen) return
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') onNavigate(Math.max(0, currentIndex - 1))
      if (e.key === 'ArrowRight') onNavigate(Math.min(images.length - 1, currentIndex + 1))
    },
    [isOpen, onClose, onNavigate, currentIndex, images.length]
  )

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      window.addEventListener('keydown', handleKeyDown)
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, handleKeyDown])

  if (!isOpen || images.length === 0) return null

  const currentImage = images[currentIndex] || images[0]!

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-black/95 backdrop-blur-md animate-in fade-in-50 duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={`${finishTitle} Gallery`}
    >
      {/* Top Bar with Safe Area Spacing */}
      <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 text-white border-b border-white/10 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#dcd7cb]" />
          <div>
            <h3 className="font-serif text-sm sm:text-base font-bold tracking-wider uppercase text-white">
              {finishTitle} Reference Gallery
            </h3>
            <p className="text-[11px] text-[#dedad0]">
              Image {currentIndex + 1} of {images.length}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          aria-label="Close fullscreen gallery"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Image Stage */}
      <div className="relative flex-1 flex items-center justify-center p-4 sm:p-8 overflow-hidden select-none">
        {/* Navigation Arrows */}
        {currentIndex > 0 && (
          <button
            type="button"
            onClick={() => onNavigate(currentIndex - 1)}
            className="absolute left-2 sm:left-6 z-10 min-w-[44px] min-h-[44px] flex items-center justify-center p-3 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition shadow-lg cursor-pointer"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {currentIndex < images.length - 1 && (
          <button
            type="button"
            onClick={() => onNavigate(currentIndex + 1)}
            className="absolute right-2 sm:right-6 z-10 min-w-[44px] min-h-[44px] flex items-center justify-center p-3 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 transition shadow-lg cursor-pointer"
            aria-label="Next image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* Scaled Responsive Image */}
        <div className="relative w-full max-w-4xl h-full max-h-[70vh] flex items-center justify-center">
          <Image
            src={currentImage.secureUrl || currentImage.imageUrl}
            alt={currentImage.altText || `${finishTitle} reference`}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 85vw, 1000px"
            className="object-contain"
            priority
            unoptimized={currentImage.imageUrl.startsWith('data:')}
          />
        </div>
      </div>

      {/* Bottom Bar: Caption and Thumbnails */}
      <div className="px-4 py-3 sm:px-6 sm:py-4 bg-black/80 border-t border-white/10 pb-[max(16px,env(safe-area-inset-bottom))] text-center">
        <p className="max-w-2xl mx-auto text-xs sm:text-sm text-[#dedad0] line-clamp-2 leading-relaxed">
          {currentImage.altText || `${finishTitle} architectural finish reference visual.`}
        </p>

        {/* Thumbnail Dots / Strip */}
        <div className="flex items-center justify-center gap-2 mt-3 overflow-x-auto py-1">
          {images.map((img, idx) => (
            <button
              key={img.id || idx}
              type="button"
              onClick={() => onNavigate(idx)}
              className={`relative min-w-[40px] h-9 rounded overflow-hidden border-2 transition cursor-pointer ${
                idx === currentIndex
                  ? 'border-white scale-110 shadow-md'
                  : 'border-white/30 opacity-60 hover:opacity-100'
              }`}
              aria-label={`View image ${idx + 1}`}
            >
              <Image
                src={img.imageUrl}
                alt=""
                fill
                sizes="40px"
                className="object-cover"
                unoptimized={img.imageUrl.startsWith('data:')}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
