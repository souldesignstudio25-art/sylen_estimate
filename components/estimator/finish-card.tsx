'use client'

import React, { useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import {
  Check,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Sparkles,
  Layers,
} from 'lucide-react'
import { FinishLightbox } from './finish-lightbox'
import type { FinishLevelGallery } from '@/types'

interface FinishCardProps {
  gallery: FinishLevelGallery
  isSelected: boolean
  onSelect: () => void
}

export function FinishCard({ gallery, isSelected, onSelect }: FinishCardProps) {
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)

  // Touch gesture handling
  const touchStartX = useRef<number | null>(null)
  const touchEndX = useRef<number | null>(null)

  const activeImages = (gallery.images || []).filter((img) => img.isActive !== false)
  const hasImages = activeImages.length > 0

  // Ensure index remains strictly within bounds whenever images change
  useEffect(() => {
    if (activeImages.length === 0) {
      setActiveImageIndex(0)
    } else if (activeImageIndex >= activeImages.length) {
      setActiveImageIndex(Math.max(0, activeImages.length - 1))
    }
  }, [activeImages.length, activeImageIndex])

  const currentImage = hasImages ? activeImages[activeImageIndex] || activeImages[0]! : null

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.targetTouches[0]?.clientX || null
  }

  function handleTouchMove(e: React.TouchEvent) {
    touchEndX.current = e.targetTouches[0]?.clientX || null
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (!touchStartX.current || !touchEndX.current) return
    const diff = touchStartX.current - touchEndX.current
    const swipeThreshold = 40 // min 40px delta for swipe

    if (diff > swipeThreshold) {
      // Swiped Left -> Next image
      e.stopPropagation()
      if (activeImageIndex < activeImages.length - 1) {
        setActiveImageIndex((prev) => prev + 1)
      }
    } else if (diff < -swipeThreshold) {
      // Swiped Right -> Previous image
      e.stopPropagation()
      if (activeImageIndex > 0) {
        setActiveImageIndex((prev) => prev - 1)
      }
    }

    touchStartX.current = null
    touchEndX.current = null
  }

  function handlePrev(e: React.MouseEvent) {
    e.stopPropagation()
    setActiveImageIndex((prev) => Math.max(0, prev - 1))
  }

  function handleNext(e: React.MouseEvent) {
    e.stopPropagation()
    setActiveImageIndex((prev) => Math.min(activeImages.length - 1, prev + 1))
  }

  function openLightbox(e: React.MouseEvent) {
    e.stopPropagation()
    setIsLightboxOpen(true)
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={isSelected}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault()
            onSelect()
          }
        }}
        className={`group relative flex flex-col justify-between bg-white border-2 rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shadow-sm ${
          isSelected
            ? 'border-[#1f231d] bg-[#fbfaf7] ring-1 ring-[#1f231d] shadow-md'
            : 'border-[#dcd7cb] hover:border-[#736046] hover:bg-[#faf9f6]'
        }`}
      >
        {/* Popular Tag */}
        {gallery.popular && (
          <span className="popular-tag absolute top-3 right-3 z-20">
            MOST POPULAR
          </span>
        )}

        {/* Swipeable Carousel / Image Gallery Area */}
        {hasImages && currentImage && (
          <div
            className="relative aspect-[16/10] bg-[#eae7de] overflow-hidden select-none"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <Image
              src={currentImage.secureUrl || currentImage.imageUrl}
              alt={currentImage.altText || `${gallery.name} reference`}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-102"
              priority={activeImageIndex === 0}
              unoptimized={currentImage.imageUrl.startsWith('data:')}
            />

            {/* Gradient Overlays for contrast */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

            {/* Left/Right Carousel Arrows (Touch-Friendly min 44x44px touch area) */}
            {activeImages.length > 1 && (
              <>
                {activeImageIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="absolute left-2 top-1/2 -translate-y-1/2 z-10 min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-full bg-black/60 hover:bg-black/85 text-white transition shadow cursor-pointer active:scale-95"
                    aria-label="Previous finish photo"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                {activeImageIndex < activeImages.length - 1 && (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="absolute right-2 top-1/2 -translate-y-1/2 z-10 min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-full bg-black/60 hover:bg-black/85 text-white transition shadow cursor-pointer active:scale-95"
                    aria-label="Next finish photo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </>
            )}

            {/* Bottom Controls: Pagination Dots + Lightbox Trigger */}
            <div className="absolute bottom-2 left-3 right-3 z-10 flex items-center justify-between pointer-events-auto">
              {/* Pagination Dots */}
              {activeImages.length > 1 && (
                <div className="flex items-center gap-1.5 bg-black/50 backdrop-blur-xs px-2 py-1 rounded-full">
                  {activeImages.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setActiveImageIndex(idx)
                      }}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === activeImageIndex
                          ? 'w-4 bg-white'
                          : 'w-1.5 bg-white/50 hover:bg-white/80'
                      }`}
                      aria-label={`Jump to image ${idx + 1}`}
                    />
                  ))}
                </div>
              )}

              {/* View Full Gallery Pill */}
              <button
                type="button"
                onClick={openLightbox}
                className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/85 text-white text-[11px] font-bold backdrop-blur-xs transition shadow-sm cursor-pointer active:scale-95"
                aria-label={`View full gallery of ${activeImages.length} images`}
              >
                <Maximize2 className="w-3 h-3 text-[#dedad0]" />
                <span>{activeImages.length} Photos</span>
              </button>
            </div>
          </div>
        )}

        {/* Empty gallery architectural fallback */}
        {(!hasImages || !currentImage) && (
          <div className="relative aspect-[16/10] bg-[#f5f2ea] border-b border-[#dedad0] flex flex-col items-center justify-center p-6 text-center select-none">
            <div className="w-10 h-10 rounded-full bg-[#eae5d8] flex items-center justify-center mb-2">
              <Layers className="w-5 h-5 text-[#736046]" />
            </div>
            <span className="text-xs font-bold text-[#1f231d]">
              Curated Architectural Palette
            </span>
            <span className="text-[11px] text-[#5a5e52] mt-0.5 max-w-[220px]">
              Bespoke finish references tailored during studio consultation.
            </span>
          </div>
        )}

        {/* Text Details & Select Button */}
        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] sm:text-[11px] uppercase tracking-widest font-bold text-[#736046]">
                {gallery.eyebrow}
              </span>
              <span
                className={`select-mark shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition ${
                  isSelected
                    ? 'bg-[#1f231d] text-white shadow-sm'
                    : 'bg-[#f0ece1] text-[#77786e]'
                }`}
                aria-hidden="true"
              >
                {isSelected ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </span>
            </div>

            <h3 className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#1f231d]">
              {gallery.name}
            </h3>

            <p className="text-xs sm:text-sm text-[#42463b] mt-1.5 leading-relaxed">
              {gallery.description}
            </p>
          </div>

          {/* Quick Select Bar */}
          <div className="pt-2 border-t border-[#dedad0] flex items-center justify-between text-xs">
            <span
              className={`font-bold transition ${
                isSelected ? 'text-[#1f231d]' : 'text-[#736046]'
              }`}
            >
              {isSelected ? '✓ Selected for Estimate' : 'Tap to Select'}
            </span>

            {hasImages && (
              <button
                type="button"
                onClick={openLightbox}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#42463b] hover:text-[#1f231d] transition underline"
              >
                <Layers className="w-3 h-3 text-[#736046]" />
                <span>Browse Gallery</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {hasImages && (
        <FinishLightbox
          isOpen={isLightboxOpen}
          onClose={() => setIsLightboxOpen(false)}
          images={activeImages}
          currentIndex={activeImageIndex}
          onNavigate={(idx) => setActiveImageIndex(idx)}
          finishTitle={gallery.name}
        />
      )}
    </>
  )
}
