'use client'

import React, { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check, Search } from 'lucide-react'
import { COUNTRIES, type CountryInfo } from '@/lib/utils/phone'

interface CountrySelectorProps {
  selectedCountry: CountryInfo
  onSelect: (country: CountryInfo) => void
  disabled?: boolean
}

export function CountrySelector({
  selectedCountry,
  onSelect,
  disabled = false,
}: CountrySelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filteredCountries = COUNTRIES.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.dialCode.includes(search) ||
    c.code.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2 h-12 px-3.5 bg-[#ffffff] border border-[#dcd7cb] rounded-md text-sm text-[#1f231d] hover:border-[#736046] focus:outline-none focus:ring-2 focus:ring-[#736046]/20 transition disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="text-xl leading-none" role="img" aria-label={selectedCountry.name}>
          {selectedCountry.flag}
        </span>
        <span className="font-bold text-xs text-[#1f231d]">{selectedCountry.dialCode}</span>
        <ChevronDown className="w-4 h-4 text-[#575a4f]" />
      </button>

      {isOpen && (
        <div className="absolute z-50 left-0 mt-1 w-72 max-w-[calc(100vw-32px)] sm:w-80 max-h-80 bg-white border border-[#dcd7cb] rounded-lg shadow-xl overflow-hidden flex flex-col animate-in fade-in-50 zoom-in-95">
          <div className="p-2.5 border-b border-[#dedad0] bg-[#faf9f6]">
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#dcd7cb] rounded-md text-xs">
              <Search className="w-4 h-4 text-[#575a4f] shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country or dial code..."
                className="w-full bg-transparent focus:outline-none text-xs text-[#1f231d] placeholder-[#696c60]"
                autoFocus
              />
            </div>
          </div>

          <div className="overflow-y-auto py-1 max-h-60 divide-y divide-[#f7f5f0]" role="listbox">
            {filteredCountries.length === 0 ? (
              <div className="px-4 py-4 text-xs text-[#575a4f] text-center font-medium">No countries found</div>
            ) : (
              filteredCountries.map((c) => {
                const isSelected = c.code === selectedCountry.code
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onSelect(c)
                      setIsOpen(false)
                      setSearch('')
                    }}
                    role="option"
                    aria-selected={isSelected}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs transition hover:bg-[#f2eee3] ${
                      isSelected ? 'bg-[#eeeae0] font-bold text-[#1f231d]' : 'text-[#3d4137]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl leading-none">{c.flag}</span>
                      <span className="truncate max-w-[140px] font-medium">{c.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#575a4f] font-mono font-semibold">{c.dialCode}</span>
                      {isSelected && <Check className="w-4 h-4 text-[#1f231d]" />}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
