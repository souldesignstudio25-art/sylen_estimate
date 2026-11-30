'use client'

import React from 'react'
import Image from 'next/image'
import { Ruler, Hammer, PenTool, Check, ChevronRight } from 'lucide-react'
import type { ExteriorServiceConfig, ExteriorServiceType } from '@/types/exterior'

interface ExteriorServiceSelectorProps {
  selectedService: ExteriorServiceType | null
  onSelectService: (service: ExteriorServiceType) => void
  servicesConfig?: ExteriorServiceConfig[]
}

const DEFAULT_SERVICES_META: Record<
  ExteriorServiceType,
  {
    number: string
    title: string
    subtitle: string
    description: string
    icon: typeof Ruler
    badge: string
    popular?: boolean
  }
> = {
  'customization-rooms': {
    number: '01',
    title: 'Customization Cost',
    subtitle: 'To find sq.ft',
    description:
      'Configure residential spaces, room quantities, dimensions and area calculations.',
    icon: Ruler,
    badge: 'Space Planning',
  },
  'construction-cost': {
    number: '02',
    title: 'Construction Cost',
    subtitle: 'With full design',
    description:
      'Estimate residential construction costs based on total square footage and selected package.',
    icon: Hammer,
    badge: 'Turnkey Execution',
    popular: true,
  },
  'design-cost': {
    number: '03',
    title: 'Design Cost',
    subtitle: 'Design services only',
    description:
      'Estimate architectural design fees using administrator-assigned package areas and design rates.',
    icon: PenTool,
    badge: 'Pure Consultancy',
  },
}

export function ExteriorServiceSelector({
  selectedService,
  onSelectService,
  servicesConfig,
}: ExteriorServiceSelectorProps) {
  // Use passed servicesConfig if available (filtered by isActive), or fall back to defaults
  const activeServices = React.useMemo(() => {
    if (servicesConfig && servicesConfig.length > 0) {
      return servicesConfig
        .filter((s) => s.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((s, idx) => {
          const meta = DEFAULT_SERVICES_META[s.id] || {
            number: String(idx + 1).padStart(2, '0'),
            title: s.name,
            subtitle: s.subtitle,
            description: s.description,
            icon: Ruler,
            badge: s.badge || 'Service',
            popular: s.id === 'construction-cost',
          }
          return {
            id: s.id,
            number: String(idx + 1).padStart(2, '0'),
            title: s.name || meta.title,
            subtitle: s.subtitle || meta.subtitle,
            description: s.description || meta.description,
            badge: s.badge || meta.badge,
            icon: meta.icon,
            popular: s.id === 'construction-cost' || Boolean(meta.popular),
            imageUrl: s.imageUrl || null,
            altText: s.altText || null,
          }
        })
    }

    // Default 3 services
    return [
      DEFAULT_SERVICES_META['customization-rooms'],
      DEFAULT_SERVICES_META['construction-cost'],
      DEFAULT_SERVICES_META['design-cost'],
    ].map((meta, idx) => ({
      id: (idx === 0
        ? 'customization-rooms'
        : idx === 1
        ? 'construction-cost'
        : 'design-cost') as ExteriorServiceType,
      ...meta,
      imageUrl: null as string | null,
      altText: null as string | null,
    }))
  }, [servicesConfig])

  return (
    <div
      className={`grid grid-cols-1 ${
        activeServices.length === 1
          ? 'max-w-md mx-auto'
          : activeServices.length === 2
          ? 'md:grid-cols-2 max-w-2xl mx-auto'
          : 'md:grid-cols-3'
      } gap-5 lg:gap-7 pt-2`}
      role="group"
      aria-label="Select exterior residential service"
    >
      {activeServices.map((s, idx) => {
        const isSelected = selectedService === s.id
        const IconComponent = s.icon

        return (
          <div
            key={s.id}
            data-service={s.id}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onClick={() => onSelectService(s.id)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                onSelectService(s.id)
              }
            }}
            className={`group relative flex flex-col justify-between bg-white border-2 rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shadow-sm ${
              isSelected
                ? 'border-[#1f231d] bg-[#fbfaf7] ring-1 ring-[#1f231d] shadow-md'
                : 'border-[#dcd7cb] hover:border-[#736046] hover:bg-[#faf9f6]'
            }`}
          >
            {/* Popular Tag (matches FinishCard) */}
            {s.popular && (
              <span className="popular-tag absolute top-3 right-3 z-20">
                MOST POPULAR
              </span>
            )}

            {/* Service Image Area (matches FinishCard aspect-[16/10]) */}
            {s.imageUrl ? (
              <div className="relative aspect-[16/10] bg-[#eae7de] overflow-hidden select-none">
                <Image
                  src={s.imageUrl}
                  alt={s.altText || `${s.title} visual reference`}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-102"
                  priority={idx === 0}
                />
                {/* Gradient Overlays for contrast (matches FinishCard) */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
              </div>
            ) : (
              /* Fallback architectural palette placeholder (matches FinishCard empty state) */
              <div className="relative aspect-[16/10] bg-[#f5f2ea] border-b border-[#dedad0] flex flex-col items-center justify-center p-6 text-center select-none">
                <div className="w-10 h-10 rounded-full bg-[#eae5d8] flex items-center justify-center mb-2">
                  <IconComponent className="w-5 h-5 text-[#736046]" />
                </div>
                <span className="text-xs font-bold text-[#1f231d]">
                  {s.title}
                </span>
                <span className="text-[11px] text-[#5a5e52] mt-0.5 max-w-[220px]">
                  {s.subtitle || 'Architectural exterior service'}
                </span>
              </div>
            )}

            {/* Text Details & Select Indicator (matches FinishCard layout & typography) */}
            <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-widest font-bold text-[#736046]">
                    {s.number} · {s.badge}
                  </span>
                  <span
                    className={`select-mark shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition ${
                      isSelected
                        ? 'bg-[#1f231d] text-white shadow-sm'
                        : 'bg-[#f0ece1] text-[#77786e]'
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>

                <h3 className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#1f231d]">
                  {s.title}
                </h3>

                <p className="text-xs sm:text-sm text-[#42463b] mt-1.5 leading-relaxed">
                  {s.description}
                </p>
              </div>

              {/* Quick Select Bar (matches FinishCard) */}
              <div className="pt-2 border-t border-[#dedad0] flex items-center justify-between text-xs">
                <span
                  className={`font-bold transition ${
                    isSelected ? 'text-[#1f231d]' : 'text-[#736046]'
                  }`}
                >
                  {isSelected ? '✓ Selected for Estimate' : 'Tap to Select'}
                </span>

                {s.subtitle && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#736046]">
                    <span>{s.subtitle}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
