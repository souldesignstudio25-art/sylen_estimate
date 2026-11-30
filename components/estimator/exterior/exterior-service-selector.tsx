'use client'

import React from 'react'
import { Ruler, Hammer, PenTool, CheckCircle2 } from 'lucide-react'
import type { ExteriorServiceType } from '@/types/exterior'

interface ExteriorServiceSelectorProps {
  selectedService: ExteriorServiceType | null
  onSelectService: (service: ExteriorServiceType) => void
}

const SERVICES: Array<{
  id: ExteriorServiceType
  title: string
  subtitle: string
  description: string
  icon: typeof Ruler
  badge: string
}> = [
  {
    id: 'customization-rooms',
    title: 'Customization Rooms',
    subtitle: 'To find sq.ft',
    description:
      'Configure residential rooms, customize dimensions, and calculate your approximate total residential built-up area.',
    icon: Ruler,
    badge: 'Area Planning',
  },
  {
    id: 'construction-cost',
    title: 'Construction Cost',
    subtitle: 'With full design',
    description:
      'Enter your required square footage, choose a package, and calculate your complete construction quotation including full architectural design.',
    icon: Hammer,
    badge: 'Turnkey Construction',
  },
  {
    id: 'design-cost',
    title: 'Design Cost',
    subtitle: 'Design services only',
    description:
      'Select a design package and calculate pure architectural design fees using administrator-assigned package areas.',
    icon: PenTool,
    badge: 'Architectural Design',
  },
]

export function ExteriorServiceSelector({
  selectedService,
  onSelectService,
}: ExteriorServiceSelectorProps) {
  return (
    <div className="space-y-4">
      <div className="text-center sm:text-left mb-6">
        <span className="text-xs font-semibold tracking-wider text-amber-500 uppercase">
          Exterior Estimation Services
        </span>
        <h2 className="text-2xl font-light text-stone-100 tracking-tight mt-1">
          Select Your Architectural Service
        </h2>
        <p className="text-sm text-stone-400 mt-1 max-w-xl">
          Three independent residential estimation journeys tailored for space planning, full construction execution, or pure design consultancy.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SERVICES.map((s) => {
          const isSelected = selectedService === s.id
          const IconComponent = s.icon

          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectService(s.id)}
              className={`relative text-left p-6 rounded-2xl border transition-all duration-200 flex flex-col justify-between group ${
                isSelected
                  ? 'border-amber-400 bg-gradient-to-b from-stone-900 to-stone-950 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/50'
                  : 'border-stone-800 bg-stone-900/60 hover:bg-stone-900 hover:border-stone-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-amber-400/10 text-amber-400'
                        : 'bg-stone-800 text-stone-400 group-hover:text-stone-200'
                    }`}
                  >
                    <IconComponent className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-medium tracking-wide uppercase px-2.5 py-1 rounded-full bg-stone-800/80 text-stone-300 border border-stone-700/50">
                    {s.badge}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-lg font-medium text-stone-100 tracking-tight group-hover:text-white">
                    {s.title}
                  </h3>
                  <p className="text-xs font-medium text-amber-400 tracking-wide">
                    {s.subtitle}
                  </p>
                </div>

                <p className="text-xs text-stone-400 leading-relaxed mt-3">
                  {s.description}
                </p>
              </div>

              <div className="pt-5 mt-5 border-t border-stone-800/80 flex items-center justify-between">
                <span className="text-xs text-stone-400 group-hover:text-stone-300 font-medium">
                  {isSelected ? 'Service Selected' : 'Select Service'}
                </span>
                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                    isSelected
                      ? 'bg-amber-400 border-amber-400 text-stone-950'
                      : 'border-stone-700 text-transparent'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 fill-current" />
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
