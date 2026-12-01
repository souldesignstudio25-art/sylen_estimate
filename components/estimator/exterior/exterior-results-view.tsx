'use client'

import React from 'react'
import {
  Download,
  FileText,
  Sparkles,
  MessageSquare,
  Mail,
  Copy,
  Plus,
  RefreshCw,
  Check,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'
import { normalizeStudioWhatsAppNumber } from '@/lib/utils/phone'
import type {
  CalculationBreakdown,
  ExteriorPackageTier,
  ExteriorServiceType,
  SelectedRoomItem,
} from '@/types'

interface ExteriorResultsViewProps {
  estimateId: string
  customerName: string
  mobileNumber: string
  e164PhoneNumber: string
  serviceType: ExteriorServiceType
  packageTier: ExteriorPackageTier
  breakdown?: CalculationBreakdown
  whatsappNumber?: string
  defaultCountryCode?: string
  onStartNew: () => void
  onDownloadPdf?: () => void
  onBack?: () => void
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Crore`
  }
  if (amount < 100_000) {
    return Math.round(amount).toLocaleString('en-IN')
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export function ExteriorResultsView({
  estimateId,
  customerName,
  mobileNumber,
  e164PhoneNumber,
  serviceType,
  packageTier,
  breakdown,
  whatsappNumber,
  defaultCountryCode,
  onStartNew,
  onDownloadPdf,
  onBack,
}: ExteriorResultsViewProps) {
  const isCustomization = serviceType === 'customization-rooms'
  const isConstruction = serviceType === 'construction-cost'
  const isDesign = serviceType === 'design-cost'

  const roomsCalc = breakdown?.customizationRooms
  const constructionCalc = breakdown?.constructionCost
  const designCalc = breakdown?.designCost
  const designArea = designCalc ? designCalc.totalSquareFootage || designCalc.assignedArea || 0 : 0

  const serviceLabel = isCustomization
    ? 'Residential Space Planning'
    : isConstruction
    ? 'Turnkey Construction'
    : 'Design Cost'

  const pdfUrl = `/api/estimates/${estimateId}/pdf`

  function handlePdfClick(e: React.MouseEvent) {
    if (onDownloadPdf) {
      e.preventDefault()
      onDownloadPdf()
    }
  }

  // Generate WhatsApp Message Link matching Interior style
  function getWhatsAppUrl(): string {
    const phone = normalizeStudioWhatsAppNumber(whatsappNumber, defaultCountryCode)
    const lines = [
      'Hello SYLEN DESIGNS,',
      '',
      `I have generated an estimate on SYLEN ENQUIRIES for Exterior Architecture (${serviceLabel}).`,
      '',
      'My project details:',
      `Enquiry ID: ${estimateId}`,
      `Name: ${customerName}`,
      `Mobile: ${e164PhoneNumber || mobileNumber}`,
      `Service: ${serviceLabel}`,
      `Package Tier: ${packageTier.toUpperCase()}`,
    ]

    if (isCustomization && roomsCalc) {
      lines.push(
        `Estimated Built-up Area: ${roomsCalc.estimatedBuiltUpArea} sq.ft (${roomsCalc.totalRoomsCount} rooms)`
      )
      if (roomsCalc.minCustomizationCost && roomsCalc.maxCustomizationCost) {
        lines.push(
          `Estimated Customization Cost: ₹${formatPriceINR(roomsCalc.minCustomizationCost)} to ₹${formatPriceINR(roomsCalc.maxCustomizationCost)}`
        )
      }
    } else if (isConstruction && constructionCalc) {
      lines.push(
        `Total Construction Area: ${constructionCalc.totalSquareFootage} sq.ft`,
        `Estimated Quotation: ₹${formatPriceINR(constructionCalc.minQuotation)} to ₹${formatPriceINR(constructionCalc.maxQuotation)}`
      )
    } else if (isDesign && designCalc) {
      lines.push(
        `Project Area: ${designArea.toLocaleString('en-IN')} sq.ft`,
        `Design Rate: ₹${designCalc.minRate.toLocaleString('en-IN')} to ₹${designCalc.maxRate.toLocaleString('en-IN')} / sq.ft`,
        `Estimated Design Fee: ₹${Math.round(designCalc.minDesignFee).toLocaleString('en-IN')} to ₹${Math.round(designCalc.maxDesignFee).toLocaleString('en-IN')}`
      )
    }

    lines.push(
      '',
      'I would like to discuss my project further with your studio team.',
      '',
      'Thank you.'
    )

    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`
  }

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Result Heading matching Interior result-heading */}
      <div className="question-heading result-heading">
        <span className="eyebrow">
          <Sparkles className="w-3.5 h-3.5" /> YOUR ESTIMATE, {customerName.toUpperCase()}
        </span>
        <h2>A considered beginning for your home.</h2>
        <p>
          Here is your personalized exterior {serviceLabel.toLowerCase()} calculation prepared by SYLEN DESIGNS.
        </p>
      </div>

      {/* Main Result Card matching Interior .result-card */}
      <div className="result-card">
        {/* Topline inside Result Card */}
        <div className="flex items-center justify-between">
          <span className="eyebrow text-[#6e5c43]">
            {isCustomization
              ? 'RESIDENTIAL BUILT-UP AREA ESTIMATE'
              : isConstruction
              ? 'TURNKEY CONSTRUCTION BALLPARK'
              : 'ARCHITECTURAL DESIGN BALLPARK'}
          </span>
          <span className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded bg-[#ebe8df] text-[#1f231d]">
            Exterior Architecture
          </span>
        </div>

        {/* Primary Metric in Georgia Serif Price Range font */}
        <div className="my-3">
          {isCustomization && roomsCalc && (
            <div>
              {roomsCalc.minCustomizationCost && roomsCalc.maxCustomizationCost ? (
                <div>
                  <p className="price-range">
                    ₹{formatPriceINR(roomsCalc.minCustomizationCost)} <span>to</span>{' '}
                    {formatPriceINR(roomsCalc.maxCustomizationCost)}
                  </p>
                  <p className="text-xs text-[#736046] font-bold uppercase tracking-wider -mt-2 mb-2">
                    Estimated Customization Cost ({roomsCalc.estimatedBuiltUpArea.toLocaleString('en-IN')} sq.ft Built-up Area)
                  </p>
                </div>
              ) : (
                <div>
                  <p className="price-range">
                    {roomsCalc.estimatedBuiltUpArea.toLocaleString('en-IN')} <span>sq.ft</span>
                  </p>
                  <p className="text-xs text-[#736046] font-bold uppercase tracking-wider -mt-2 mb-2">
                    Approximate Residential Built-up Area
                  </p>
                </div>
              )}
            </div>
          )}

          {isConstruction && constructionCalc && (
            <div>
              <p className="price-range">
                ₹{formatPriceINR(constructionCalc.minQuotation)} <span>to</span>{' '}
                {formatPriceINR(constructionCalc.maxQuotation)}
              </p>
              <p className="text-xs text-[#736046] font-bold uppercase tracking-wider -mt-2 mb-2">
                Complete Turnkey Construction Quotation
              </p>
            </div>
          )}

          {isDesign && designCalc && (
            <div>
              <p className="price-range">
                {designCalc.minDesignFee === designCalc.maxDesignFee ? (
                  `₹${Math.round(designCalc.minDesignFee).toLocaleString('en-IN')}`
                ) : (
                  <>
                    ₹{Math.round(designCalc.minDesignFee).toLocaleString('en-IN')} <span>to</span>{' '}
                    ₹{Math.round(designCalc.maxDesignFee).toLocaleString('en-IN')}
                  </>
                )}
              </p>
              <p className="text-xs text-[#736046] font-bold uppercase tracking-wider -mt-2 mb-2">
                Estimated Architectural Design Fee ({designCalc.packageName})
              </p>
            </div>
          )}
        </div>

        <div className="result-rule my-4" />

        {/* Parameter Badges matching Interior badge styling */}
        <div className="space-y-3 mb-4">
          <div className="flex flex-wrap gap-2 text-xs text-[#1f231d]">
            <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-bold uppercase">
              {packageTier} Package
            </span>
            <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
              {serviceLabel}
            </span>

            {isCustomization && roomsCalc && (
              <>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  {roomsCalc.totalRoomsCount} Rooms
                </span>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  Built-up: {roomsCalc.estimatedBuiltUpArea.toLocaleString('en-IN')} sq.ft
                </span>
                {roomsCalc.minRate && roomsCalc.maxRate ? (
                  <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-bold text-[#736046]">
                    Rate: ₹{roomsCalc.minRate.toLocaleString('en-IN')} – ₹{roomsCalc.maxRate.toLocaleString('en-IN')} / sq.ft
                  </span>
                ) : null}
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium text-[#736046]">
                  Wall Allowance: +{roomsCalc.wallCirculationAllowanceArea} sq.ft ({roomsCalc.allowancePercent}%)
                </span>
              </>
            )}

            {isConstruction && constructionCalc && (
              <>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  {constructionCalc.totalSquareFootage.toLocaleString('en-IN')} sq.ft Built-up Area
                </span>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  Rate: ₹{constructionCalc.minRate.toLocaleString('en-IN')} – ₹{constructionCalc.maxRate.toLocaleString('en-IN')} / sq.ft
                </span>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-semibold text-[#1f231d]">
                  Full Design Included
                </span>
              </>
            )}

            {isDesign && designCalc && (
              <>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  Project Area: {designArea.toLocaleString('en-IN')} sq.ft
                </span>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  Min Rate: ₹{designCalc.minRate.toLocaleString('en-IN')} / sq.ft
                </span>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                  Max Rate: ₹{designCalc.maxRate.toLocaleString('en-IN')} / sq.ft
                </span>
                <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-semibold text-[#736046]">
                  Design Consultancy Only
                </span>
              </>
            )}
          </div>

          {/* Detailed Room Specification Breakdown (for Customization Rooms) */}
          {isCustomization && roomsCalc && roomsCalc.selectedRooms.length > 0 && (
            <div className="p-4 bg-[#f7f5f0] border border-[#ebe8df] rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#736046] block">
                  Configured Room Specifications ({roomsCalc.selectedRooms.length} Types):
                </span>
                <span className="text-xs text-[#42463b] font-medium">
                  {roomsCalc.totalRoomsCount} total spaces
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {roomsCalc.selectedRooms.map((r: SelectedRoomItem, idx: number) => (
                  <div
                    key={idx}
                    className="p-2.5 bg-white border border-[#dcd7cb] rounded flex items-center justify-between"
                  >
                    <div>
                      <strong className="text-[#1f231d] block">
                        {r.name} <span className="text-[#736046] font-normal">× {r.quantity}</span>
                      </strong>
                      <span className="text-[10px] text-[#42463b]">
                        {r.isCustomDimension ? `${r.customLength}×${r.customWidth}ft (Custom)` : 'Package Default'} ·{' '}
                        <span className="capitalize">{(r.coverage || 'enclosed').replace(/_/g, ' ')}</span>
                      </span>
                    </div>
                    <span className="font-bold text-[#1f231d] font-mono text-xs">
                      {r.totalArea} sq.ft
                    </span>
                  </div>
                ))}
              </div>

              {/* Coverage summary pills */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#dcd7cb] text-[11px] text-[#42463b]">
                <span>Enclosed: <strong className="text-[#1f231d]">{roomsCalc.enclosedArea} sq.ft</strong></span>
                <span>•</span>
                <span>Covered: <strong className="text-[#1f231d]">{roomsCalc.coveredArea} sq.ft</strong></span>
                <span>•</span>
                <span>Open-to-sky: <strong className="text-[#1f231d]">{roomsCalc.openToSkyArea} sq.ft</strong> (non-chargeable)</span>
              </div>
            </div>
          )}

          {/* Included Deliverables List (for Design Cost) */}
          {isDesign && designCalc && designCalc.deliverables.length > 0 && (
            <div className="p-4 bg-[#f7f5f0] border border-[#ebe8df] rounded-lg space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#736046] block">
                Package Deliverables Included:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#42463b]">
                {designCalc.deliverables.map((item: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#736046] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Disclaimer matching Interior layout */}
        <p className="result-disclaimer italic border-l-2 border-[#736046] pl-3.5">
          &ldquo;This calculation presents an indicative architectural planning estimate. All quotations, specifications, and areas are subject to site topography, soil testing, statutory approvals, and structural engineering validation.&rdquo;
        </p>
      </div>

      {/* PROMINENT DETAILED PDF DOWNLOAD BUTTON */}
      <div className="pt-1">
        <a
          href={pdfUrl}
          target="_blank"
          rel="noreferrer"
          onClick={handlePdfClick}
          className="btn-admin-primary w-full flex items-center justify-between px-5 py-3.5 rounded-md text-sm transition shadow-sm cursor-pointer"
          aria-label="Download detailed architectural PDF specification document"
        >
          <div className="flex items-center gap-3">
            <FileText className="w-4 h-4 text-white" />
            <span className="font-bold tracking-wide">Download Detailed Architectural PDF Specification</span>
          </div>
          <Download className="w-4 h-4 text-white" />
        </a>
        <p className="text-[11px] text-[#736046] mt-1.5 px-1 text-center sm:text-left">
          Includes comprehensive room breakdowns, structural coverage specifications, and formal architectural disclaimers.
        </p>
      </div>

      {/* DUAL CONTACT OPTIONS (WCAG AA Compliant) matching Interior exactly */}
      <div className="space-y-3 pt-2">
        <p className="text-xs uppercase tracking-wider text-[#42463b] font-bold">
          Connect with our architectural studio
        </p>

        {/* Option A: WhatsApp Button */}
        <a
          href={getWhatsAppUrl()}
          target="_blank"
          rel="noreferrer"
          className="btn-whatsapp-accessible w-full flex items-center justify-between px-5 py-3.5 rounded-md text-sm transition shadow-sm"
          aria-label="Contact SYLEN DESIGNS studio through WhatsApp"
        >
          <div className="flex items-center gap-3">
            <MessageSquare className="w-4 h-4" />
            <span>Contact Through WhatsApp</span>
          </div>
          <ArrowRight className="w-4 h-4" />
        </a>

        {/* Option B: Email Contact */}
        <div className="space-y-1.5">
          <a
            href="mailto:sylen@sdesign.co.in?subject=Exterior%20Architecture%20Estimate%20Enquiry"
            className="w-full flex items-center justify-between px-5 py-3.5 bg-[#1f231d] text-white rounded-md text-sm font-semibold hover:bg-black transition shadow-sm cursor-pointer"
            aria-label="Contact SYLEN DESIGNS studio through Email"
          >
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-white" />
              <span>Contact Through Email</span>
            </div>
            <ArrowRight className="w-4 h-4 text-white" />
          </a>

          <div className="flex items-center justify-between px-1 text-[11px] text-[#736046]">
            <span>
              Official email: <strong className="text-[#1f231d] font-semibold">sylen@sdesign.co.in</strong>
            </span>
            <span className="text-[#42463b]">Reference ID: {estimateId}</span>
          </div>
        </div>
      </div>

      {/* Navigation Actions matching Interior */}
      <div className="pt-2 flex flex-wrap items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onStartNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#1f231d] text-white hover:bg-[#343a30] transition font-sans text-xs font-semibold tracking-wider uppercase shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Submit Another Enquiry</span>
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#42463b] hover:text-[#1f231d] transition underline"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Change answers &amp; recalculate</span>
          </button>
        )}
      </div>
    </div>
  )
}
