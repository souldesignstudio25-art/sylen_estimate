'use client'

import React from 'react'
import Image from 'next/image'
import { Ruler, Hammer, PenTool, Check, ArrowRight } from 'lucide-react'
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
          }
          return {
            id: s.id,
            number: String(idx + 1).padStart(2, '0'),
            title: s.name || meta.title,
            subtitle: s.subtitle || meta.subtitle,
            description: s.description || meta.description,
            badge: s.badge || meta.badge,
            icon: meta.icon,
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
    <div className="space-y-4 pt-1" role="group" aria-label="Select exterior residential service">
      <div className={`grid grid-cols-1 ${activeServices.length === 1 ? 'max-w-md mx-auto' : activeServices.length === 2 ? 'md:grid-cols-2 max-w-2xl mx-auto' : 'md:grid-cols-3'} gap-5`}>
        {activeServices.map((s) => {
          const isSelected = selectedService === s.id
          const IconComponent = s.icon

          return (
            <div
              key={s.id}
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
              className={`relative rounded-xl border-2 overflow-hidden cursor-pointer transition-all duration-200 flex flex-col justify-between group ${
                isSelected
                  ? 'border-[#1f231d] bg-[#fbfaf7] shadow-md ring-1 ring-[#1f231d]'
                  : 'border-[#dcd7cb] bg-white hover:border-[#736046] hover:bg-[#faf9f6]'
              }`}
            >
              {/* Optional Service Cover Image */}
              {s.imageUrl && (
                <div className="relative w-full h-44 overflow-hidden bg-[#ebe8df]">
                  <Image
                    src={s.imageUrl}
                    alt={s.altText || s.title}
                    fill
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent pointer-events-none" />
                  <span className="absolute bottom-2.5 left-3 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-black/60 text-white backdrop-blur-xs">
                    {s.badge}
                  </span>
                </div>
              )}

              <div className="p-5 sm:p-6 flex flex-col justify-between flex-1">
                {/* Top row: Icon + Number + Selection Mark */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-[#1f231d] text-white'
                            : 'bg-[#ebe8df] text-[#1f231d] group-hover:bg-[#dcd7cb]'
                        }`}
                      >
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-bold tracking-widest text-[#736046] uppercase">
                        {s.number} · {s.badge}
                      </span>
                    </div>

                    {/* Circular selection mark */}
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                        isSelected
                          ? 'bg-[#1f231d] text-white shadow-xs'
                          : 'border border-[#dcd7cb] bg-white group-hover:border-[#736046]'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </div>

                  {/* Subtitle badge */}
                  {s.subtitle && (
                    <div className="mb-2">
                      <span className="px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-[#ebe8df] text-[#1f231d] inline-block">
                        {s.subtitle}
                      </span>
                    </div>
                  )}

                  {/* Title */}
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#1f231d] tracking-tight">
                    {s.title}
                  </h3>

                  {/* Description */}
                  <p className="text-xs text-[#42463b] leading-relaxed mt-2.5">
                    {s.description}
                  </p>
                </div>

                {/* Bottom action indicator */}
                <div className="mt-5 pt-3.5 border-t border-[#ebe8df] flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#1f231d] group-hover:text-[#736046] transition-colors">
                  <span>Select {s.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
