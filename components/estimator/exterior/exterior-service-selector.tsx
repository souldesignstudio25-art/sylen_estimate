'use client'

import React from 'react'
import { Ruler, Hammer, PenTool, Check, ArrowRight } from 'lucide-react'
import type { ExteriorServiceType } from '@/types/exterior'

interface ExteriorServiceSelectorProps {
  selectedService: ExteriorServiceType | null
  onSelectService: (service: ExteriorServiceType) => void
}

const SERVICES: Array<{
  id: ExteriorServiceType
  number: string
  title: string
  subtitle: string
  description: string
  icon: typeof Ruler
  badge: string
}> = [
  {
    id: 'customization-rooms',
    number: '01',
    title: 'Customization Rooms',
    subtitle: 'To find sq.ft',
    description:
      'Configure residential room quantities, specify custom dimensions, and calculate your approximate total residential built-up square footage.',
    icon: Ruler,
    badge: 'Space Planning',
  },
  {
    id: 'construction-cost',
    number: '02',
    title: 'Construction Cost',
    subtitle: 'With full design',
    description:
      'Enter your required construction square footage and calculate a turnkey residential quotation with complete architectural design bundled.',
    icon: Hammer,
    badge: 'Turnkey Execution',
  },
  {
    id: 'design-cost',
    number: '03',
    title: 'Design Cost',
    subtitle: 'Design services only',
    description:
      'Select an architectural design package and calculate pure design consultancy fees using administrator-assigned package areas.',
    icon: PenTool,
    badge: 'Pure Consultancy',
  },
]

export function ExteriorServiceSelector({
  selectedService,
  onSelectService,
}: ExteriorServiceSelectorProps) {
  return (
    <div className="space-y-4 pt-1" role="group" aria-label="Select exterior residential service">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {SERVICES.map((s) => {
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
              className={`relative rounded-xl border-2 p-5 sm:p-6 cursor-pointer transition-all duration-200 flex flex-col justify-between group ${
                isSelected
                  ? 'border-[#1f231d] bg-[#fbfaf7] shadow-md ring-1 ring-[#1f231d]'
                  : 'border-[#dcd7cb] bg-white hover:border-[#736046] hover:bg-[#faf9f6]'
              }`}
            >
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
                <div className="mb-2">
                  <span className="px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-[#ebe8df] text-[#1f231d] inline-block">
                    {s.subtitle}
                  </span>
                </div>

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
          )
        })}
      </div>
    </div>
  )
}
