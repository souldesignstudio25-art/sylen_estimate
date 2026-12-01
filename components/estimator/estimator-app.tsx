'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Image from 'next/image'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  LoaderCircle,
  MessageSquare,
  Mail,
  Copy,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Home,
  Building,
  CheckSquare,
  Square,
  Layers,
  Sliders,
  Plus,
  Minus,
  Download,
  FileText,
} from 'lucide-react'
import { getInteriorSpaceArea } from '@/lib/spaces/defaults'
import { CountrySelector } from './country-selector'
import { FinishCard } from './finish-card'
import { EmailContactModal } from './email-contact-modal'
import { ExteriorServiceSelector } from './exterior/exterior-service-selector'
import { CustomizationRoomsView } from './exterior/customization-rooms-view'
import { ConstructionAreaInputView } from './exterior/construction-area-input-view'
import { ExteriorPackageSelector } from './exterior/exterior-package-selector'
import { ExteriorResultsView } from './exterior/exterior-results-view'
import {
  DEFAULT_AREA_CALCULATION_SETTINGS,
  DEFAULT_CONSTRUCTION_RATES,
  DEFAULT_DESIGN_PACKAGES,
  DEFAULT_EXTERIOR_ROOM_SPECS,
  DEFAULT_EXTERIOR_SERVICES,
} from '@/lib/exterior/defaults'
import {
  COUNTRIES,
  type CountryInfo,
  normalizeStudioWhatsAppNumber,
  validatePhoneNumber,
} from '@/lib/utils/phone'
import { DEFAULT_FINISH_GALLERIES, DEFAULT_EXTERIOR_FINISH_GALLERIES } from '@/lib/finishes/defaults'
import { DEFAULT_CUSTOM_SPACES } from '@/lib/spaces/defaults'
import { toast } from '@/lib/notifications/toast'
import type {
  AppSettings,
  AreaCalculationSettings,
  CalculationBreakdown,
  CustomSpaceId,
  CustomSpaceItem,
  ExteriorConstructionRateConfig,
  ExteriorDesignPackageConfig,
  ExteriorPackageTier,
  ExteriorProjectType,
  ExteriorRoomSpec,
  ExteriorScope,
  ExteriorServiceConfig,
  ExteriorServiceType,
  FinishLevel,
  FinishLevelGallery,
  ProjectCategory,
  ProjectType,
  PropertyType,
  SpaceCoverageClassification,
  SpaceSelectionMode,
} from '@/types'

interface QuestionnaireAnswers {
  projectCategory: ProjectCategory
  spaceSelectionMode: SpaceSelectionMode
  propertyType: PropertyType | ''
  selectedSpaces: CustomSpaceId[]
  interiorRoomQuantities: Record<string, number>
  projectType: ProjectType | ''
  exteriorType: ExteriorProjectType | ''
  exteriorScope: ExteriorScope | ''
  finishLevel: FinishLevel | ''
  fullName: string
  country: CountryInfo
  mobileNumber: string
  email?: string
}

interface EstimateResult {
  estimateId: string
  customerName: string
  country: string
  countryCode: string
  mobileNumber: string
  e164PhoneNumber: string
  email?: string
  projectCategory: ProjectCategory
  spaceSelectionMode?: SpaceSelectionMode
  propertyType?: PropertyType
  selectedSpaces?: CustomSpaceId[]
  interiorRoomQuantities?: Record<string, number>
  interiorSelectedRooms?: import('@/types').InteriorRoomSelection[]
  interiorTotalArea?: number
  projectType?: ProjectType
  exteriorType?: ExteriorProjectType
  exteriorScope?: ExteriorScope
  finishLevel: FinishLevel
  minPrice: number
  maxPrice: number
  currency: string
  pricingConfigured: boolean
  message?: string
  breakdown?: CalculationBreakdown
}

const initialAnswers: QuestionnaireAnswers = {
  projectCategory: 'interior',
  spaceSelectionMode: 'standard',
  propertyType: '2 BHK',
  selectedSpaces: [],
  interiorRoomQuantities: {},
  projectType: 'whole-renovation',
  exteriorType: 'villa-exterior',
  exteriorScope: 'comprehensive-renovation',
  finishLevel: 'premium',
  fullName: '',
  country: COUNTRIES[0]!, // India (+91)
  mobileNumber: '',
  email: '',
}

const PROPERTY_OPTIONS: { value: PropertyType; title: string; note: string }[] = [
  { value: '1 BHK', title: '1 BHK', note: 'A considered home for one or two' },
  { value: '2 BHK', title: '2 BHK', note: 'Room to settle into your own rhythm' },
  { value: '3 BHK', title: '3 BHK', note: 'Space for the whole household' },
  { value: '4 BHK+', title: '4 BHK+', note: 'A larger home, shaped around you' },
]

const PROJECT_OPTIONS: { value: ProjectType; title: string; note: string }[] = [
  {
    value: 'new-space',
    title: 'Designing a new space',
    note: 'Fresh possession, nothing in it yet, everything to be designed from scratch.',
  },
  {
    value: 'whole-renovation',
    title: 'Renovating the whole space',
    note: 'In use for a while and the whole place is due a rework, room by room.',
  },
  {
    value: 'partial-renovation',
    title: 'Renovating part of it',
    note: 'One or two areas only, not the whole place.',
  },
]

const EXTERIOR_TYPE_OPTIONS: { value: ExteriorProjectType; title: string; note: string }[] = [
  {
    value: 'facade-elevation',
    title: 'Facade & Elevation Redesign',
    note: 'Architectural facelift, front elevation, exterior cladding, louvers & lighting.',
  },
  {
    value: 'villa-exterior',
    title: 'Complete Villa / House Exterior',
    note: 'Comprehensive exterior architecture, civil modifications, terraces & balconies.',
  },
  {
    value: 'landscape-outdoor',
    title: 'Landscape, Compound & Outdoor Spaces',
    note: 'Curated gardens, entry gateways, boundary walls, walkways & outdoor seating.',
  },
  {
    value: 'structural-extension',
    title: 'Structural Extension & Addition',
    note: 'Floor additions, cantilevered canopy architecture, porch & balcony enclosures.',
  },
]

const EXTERIOR_SCOPE_OPTIONS: { value: ExteriorScope; title: string; note: string }[] = [
  {
    value: 'elevation-aesthetic',
    title: 'Elevation & Surface Aesthetics Only',
    note: 'Surface treatments, textured paint, cladding, architectural louvers & illumination.',
  },
  {
    value: 'comprehensive-renovation',
    title: 'Comprehensive Architectural Renovation',
    note: 'Facade remodeling, civil modifications, waterproofing, window re-sizing & hardscaping.',
  },
  {
    value: 'full-construction',
    title: 'Ground-up / Full Exterior Construction',
    note: 'Complete architectural execution from structural base to final handover.',
  },
]

const FINISH_OPTIONS: {
  value: FinishLevel
  eyebrow: string
  title: string
  note: string
  popular?: boolean
}[] = [
  {
    value: 'essential',
    eyebrow: 'Everyday Quality',
    title: 'ESSENTIAL',
    note: 'Functional design on a sensible budget, with solid materials and nothing extra.',
  },
  {
    value: 'premium',
    eyebrow: 'Refined Finishes',
    title: 'PREMIUM',
    note: 'Better materials, refined detailing and a noticeably upgraded everyday space.',
    popular: true,
  },
  {
    value: 'luxury',
    eyebrow: 'Full Customisation',
    title: 'LUXURY',
    note: 'Luxury finishes, full customisation and craftsmanship through every last detail.',
  },
]

const PROJECT_DISPLAY_NAMES: Record<ProjectType, string> = {
  'new-space': 'Designing a new space',
  'whole-renovation': 'Renovating the whole space',
  'partial-renovation': 'Renovating part of it',
}

const EXTERIOR_TYPE_DISPLAY: Record<ExteriorProjectType, string> = {
  'facade-elevation': 'Facade & Elevation Redesign',
  'villa-exterior': 'Complete Villa / House Exterior',
  'landscape-outdoor': 'Landscape & Outdoor Living',
  'structural-extension': 'Structural Extension',
}

const EXTERIOR_SCOPE_DISPLAY: Record<ExteriorScope, string> = {
  'elevation-aesthetic': 'Elevation & Surface Aesthetics',
  'comprehensive-renovation': 'Comprehensive Renovation',
  'full-construction': 'Full Exterior Construction',
}

function formatPriceINR(amount: number): string {
  if (!amount || isNaN(amount)) return '0'
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000
    return `${Number.isInteger(cr) ? cr : cr.toFixed(2)} Crore`
  }
  const lakhs = amount / 100_000
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} Lakhs`
}

export function EstimatorApp() {
  const [step, setStep] = useState(1)
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(initialAnswers)
  const [estimate, setEstimate] = useState<EstimateResult | null>(null)
  const [error, setError] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(false)
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false)
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null)
  const [finishGalleries, setFinishGalleries] = useState<Record<FinishLevel, FinishLevelGallery>>(DEFAULT_FINISH_GALLERIES)
  const [availableSpaces, setAvailableSpaces] = useState<CustomSpaceItem[]>(DEFAULT_CUSTOM_SPACES)
  const [exteriorTypeOptions, setExteriorTypeOptions] = useState<{ value: ExteriorProjectType; title: string; note: string }[]>(EXTERIOR_TYPE_OPTIONS)
  const [exteriorScopeOptions, setExteriorScopeOptions] = useState<{ value: ExteriorScope; title: string; note: string }[]>(EXTERIOR_SCOPE_OPTIONS)
  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [isMobileDevice, setIsMobileDevice] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState<string>(
    () => 'idemp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9)
  )

  // Exterior Three-Service System State
  const [exteriorService, setExteriorService] = useState<ExteriorServiceType>('customization-rooms')
  const [exteriorServicesConfig, setExteriorServicesConfig] = useState<ExteriorServiceConfig[]>(DEFAULT_EXTERIOR_SERVICES)
  const [exteriorPackageTier, setExteriorPackageTier] = useState<ExteriorPackageTier>('standard')
  const [exteriorTotalArea, setExteriorTotalArea] = useState<number>(1500)
  const [exteriorRoomSpecs, setExteriorRoomSpecs] = useState<ExteriorRoomSpec[]>(DEFAULT_EXTERIOR_ROOM_SPECS)
  const [exteriorConstructionRates, setExteriorConstructionRates] = useState<ExteriorConstructionRateConfig[]>(DEFAULT_CONSTRUCTION_RATES)
  const [exteriorDesignPackages, setExteriorDesignPackages] = useState<ExteriorDesignPackageConfig[]>(DEFAULT_DESIGN_PACKAGES)
  const [exteriorAreaSettings, setExteriorAreaSettings] = useState<AreaCalculationSettings>(DEFAULT_AREA_CALCULATION_SETTINGS)
  const [exteriorRoomSelections, setExteriorRoomSelections] = useState<
    Record<
      string,
      {
        quantity: number
        coverage?: SpaceCoverageClassification
        isCustomDimension?: boolean
        customLength?: number
        customWidth?: number
      }
    >
  >({
    living_room: { quantity: 1 },
    dining_room: { quantity: 1 },
    master_bedroom: { quantity: 1 },
    other_bedroom: { quantity: 1 },
    kitchen: { quantity: 1 },
    bathroom: { quantity: 2 },
    sitout_porch: { quantity: 1, coverage: 'covered' },
  })
  const [exteriorCustomRooms, setExteriorCustomRooms] = useState<
    Array<{
      id: string
      name: string
      quantity: number
      length: number
      width: number
      coverage: SpaceCoverageClassification
    }>
  >([])

  function handleUpdateRoomSelection(
    roomId: string,
    updates: Partial<{
      quantity: number
      coverage: SpaceCoverageClassification
      isCustomDimension: boolean
      customLength: number
      customWidth: number
    }>
  ) {
    setExteriorRoomSelections((prev) => ({
      ...prev,
      [roomId]: {
        ...(prev[roomId] || { quantity: 0 }),
        ...updates,
      },
    }))
    setError('')
  }

  function handleAddCustomRoom(room: {
    name: string
    quantity: number
    length: number
    width: number
    coverage: SpaceCoverageClassification
  }) {
    const id = `custom_${Date.now()}`
    setExteriorCustomRooms((prev) => [...prev, { id, ...room }])
  }

  function handleRemoveCustomRoom(id: string) {
    setExteriorCustomRooms((prev) => prev.filter((r) => r.id !== id))
  }

  function handleStartNewEnquiry() {
    setEstimate(null)
    setStep(1)
    setIdempotencyKey('idemp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9))
    setError('')
    toast.info('Starting New Enquiry', {
      description: 'You can calculate another project with the same or different details.',
    })
  }

  // Mobile detection
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isTouch = window.matchMedia('(pointer: coarse)').matches
      const isMobileUA = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
      setIsMobileDevice(isTouch || isMobileUA)
    }
  }, [])

  // Load settings, custom spaces, exterior options, finish galleries & exterior 3-service config
  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch('/api/settings')
        const data = await res.json()
        if (data.success && data.data) {
          setAppSettings(data.data)
        }
      } catch (err) {
        console.error('Failed to load application settings:', err)
      }
    }

    async function loadGalleries() {
      try {
        const res = await fetch(`/api/finishes?t=${Date.now()}`, {
          cache: 'no-store',
        })
        const data = await res.json()
        if (data.success && data.data) {
          setFinishGalleries(data.data)
        }
      } catch (err) {
        console.warn('Could not load dynamic finish galleries, using defaults:', err)
      }
    }

    async function loadSpaces() {
      try {
        const res = await fetch('/api/spaces?category=interior')
        const data = await res.json()
        if (data.success && Array.isArray(data.data) && data.data.length > 0) {
          setAvailableSpaces(data.data as CustomSpaceItem[])
        }
      } catch (err) {
        console.warn('Could not load dynamic spaces, using standard defaults:', err)
      }
    }

    async function loadExteriorOptions() {
      try {
        const res = await fetch('/api/spaces?category=exterior')
        const data = await res.json()
        if (data.success && data.data) {
          if (Array.isArray(data.data.types) && data.data.types.length > 0) {
            setExteriorTypeOptions(data.data.types as { value: ExteriorProjectType; title: string; note: string }[])
          }
          if (Array.isArray(data.data.scopes) && data.data.scopes.length > 0) {
            setExteriorScopeOptions(data.data.scopes as { value: ExteriorScope; title: string; note: string }[])
          }
        }
      } catch (err) {
        console.warn('Could not load dynamic exterior options, using standard defaults:', err)
      }
    }

    async function loadExteriorThreeServiceConfig() {
      try {
        const res = await fetch('/api/exterior/config')
        const data = await res.json()
        if (data.success && data.data) {
          if (Array.isArray(data.data.roomSpecs) && data.data.roomSpecs.length > 0) {
            setExteriorRoomSpecs(data.data.roomSpecs)
          }
          if (Array.isArray(data.data.constructionRates) && data.data.constructionRates.length > 0) {
            setExteriorConstructionRates(data.data.constructionRates)
          }
          if (Array.isArray(data.data.designPackages) && data.data.designPackages.length > 0) {
            setExteriorDesignPackages(data.data.designPackages)
          }
          if (data.data.areaSettings) {
            setExteriorAreaSettings(data.data.areaSettings)
          }
          if (Array.isArray(data.data.services) && data.data.services.length > 0) {
            setExteriorServicesConfig(data.data.services)
          }
        }
      } catch (err) {
        console.warn('Could not load exterior 3-service config, using defaults:', err)
      }
    }

    loadSettings()
    loadGalleries()
    loadSpaces()
    loadExteriorOptions()
    loadExteriorThreeServiceConfig()
  }, [])

  // Step Titles and Progress calculation
  const totalSteps = useMemo(() => {
    if (answers.projectCategory === 'interior') return 6
    if (exteriorService === 'design-cost') return 5
    return 6
  }, [answers.projectCategory, exteriorService])

  const progress = useMemo(() => (step / totalSteps) * 100, [step, totalSteps])

  const stepTitles = useMemo(() => {
    if (answers.projectCategory === 'interior') {
      return ['Category', 'Space Type', 'Project Scope', 'Finish Level', 'Your Name', 'Your Phone']
    }
    if (exteriorService === 'customization-rooms') {
      return ['Category', 'Service', 'Configure Rooms', 'Select Package', 'Your Name', 'Your Phone']
    }
    if (exteriorService === 'construction-cost') {
      return ['Category', 'Service', 'Square Footage', 'Select Package', 'Your Name', 'Your Phone']
    }
    // design-cost (5 steps)
    return ['Category', 'Service', 'Select Package', 'Your Name', 'Your Phone']
  }, [answers.projectCategory, exteriorService])

  const stepHeadings = useMemo(() => {
    if (answers.projectCategory === 'interior') {
      return [
        'What are you looking to design?',
        answers.spaceSelectionMode === 'custom' ? 'Select your spaces' : 'What kind of space is it?',
        'What are you planning?',
        'What level of finish?',
        'Who should we address it to?',
        'And your number?',
      ]
    }
    if (exteriorService === 'customization-rooms') {
      return [
        'What are you looking to design?',
        'Select your exterior service',
        'Configure residential spaces',
        'Choose your construction package',
        'Who should we address it to?',
        'And your number?',
      ]
    }
    if (exteriorService === 'construction-cost') {
      return [
        'What are you looking to design?',
        'Select your exterior service',
        'What is your required construction area?',
        'Choose your construction package',
        'Who should we address it to?',
        'And your number?',
      ]
    }
    // design-cost (5 steps)
    return [
      'What are you looking to design?',
      'Select your exterior service',
      'Choose your design package',
      'Who should we address it to?',
      'And your number?',
    ]
  }, [answers.projectCategory, answers.spaceSelectionMode, exteriorService])

  const stepSubtitles = useMemo(() => {
    if (answers.projectCategory === 'interior') {
      return [
        'Choose the architectural path that aligns with your vision.',
        answers.spaceSelectionMode === 'custom'
          ? 'Select any combination of the 13 architectural spaces below.'
          : 'Select your overall property configuration.',
        'This defines the structural focus and scale of your home.',
        'Material craftsmanship and detailing dictate the character of the space.',
        'Please enter the name we should use for your personal proposal.',
        'We will share your ballpark estimate immediately.',
      ]
    }
    if (exteriorService === 'customization-rooms') {
      return [
        'Choose the architectural path that aligns with your vision.',
        'Three independent residential services tailored to your project goals.',
        'Select room quantities and customize dimensions to calculate residential built-up square footage.',
        'Select a package to calibrate area standards across your configured spaces.',
        'Please enter the name we should use for your personal proposal.',
        'We will share your area calculation immediately.',
      ]
    }
    if (exteriorService === 'construction-cost') {
      return [
        'Choose the architectural path that aligns with your vision.',
        'Three independent residential services tailored to your project goals.',
        'Enter your planned total residential square footage for turnkey construction.',
        'Each package includes full architectural design and complete structural execution.',
        'Please enter the name we should use for your personal proposal.',
        'We will share your construction quotation immediately.',
      ]
    }
    // design-cost
    return [
      'Choose the architectural path that aligns with your vision.',
      'Three independent residential services tailored to your project goals.',
      'Architectural design services based on administrator-assigned package areas.',
      'Please enter the name we should use for your personal proposal.',
      'We will share your design fee calculation immediately.',
    ]
  }, [answers.projectCategory, exteriorService])

  function updateAnswer<K extends keyof QuestionnaireAnswers>(key: K, value: QuestionnaireAnswers[K]) {
    setAnswers((prev) => ({ ...prev, [key]: value }))
    setError('')
  }

  // Toggle space selection for the 13 custom spaces
  function toggleSpace(spaceId: CustomSpaceId) {
    setAnswers((prev) => {
      const exists = prev.selectedSpaces.includes(spaceId)
      const newSpaces = exists
        ? prev.selectedSpaces.filter((id) => id !== spaceId)
        : [...prev.selectedSpaces, spaceId]
      const newQuantities = { ...prev.interiorRoomQuantities }
      if (exists) {
        delete newQuantities[spaceId]
      } else {
        newQuantities[spaceId] = 1
      }
      return { ...prev, selectedSpaces: newSpaces, interiorRoomQuantities: newQuantities }
    })
    setError('')
  }

  function handleSpaceQuantityChange(spaceId: CustomSpaceId, newQty: number) {
    setAnswers((prev) => {
      if (newQty <= 0) {
        const newSpaces = prev.selectedSpaces.filter((id) => id !== spaceId)
        const newQuantities = { ...prev.interiorRoomQuantities }
        delete newQuantities[spaceId]
        return { ...prev, selectedSpaces: newSpaces, interiorRoomQuantities: newQuantities }
      }
      const newSpaces = prev.selectedSpaces.includes(spaceId)
        ? prev.selectedSpaces
        : [...prev.selectedSpaces, spaceId]
      return {
        ...prev,
        selectedSpaces: newSpaces,
        interiorRoomQuantities: {
          ...prev.interiorRoomQuantities,
          [spaceId]: newQty,
        },
      }
    })
    setError('')
  }

  function handleSelectAllSpaces() {
    const allIds = availableSpaces.map((s) => s.id as CustomSpaceId)
    if (answers.selectedSpaces.length === allIds.length) {
      setAnswers((prev) => ({
        ...prev,
        selectedSpaces: [],
        interiorRoomQuantities: {},
      }))
    } else {
      const newQuantities: Record<string, number> = {}
      allIds.forEach((id) => {
        newQuantities[id] = answers.interiorRoomQuantities[id] || 1
      })
      setAnswers((prev) => ({
        ...prev,
        selectedSpaces: allIds,
        interiorRoomQuantities: newQuantities,
      }))
    }
  }

  const totalInteriorRoomsCount = useMemo(() => {
    return answers.selectedSpaces.reduce((acc, spaceId) => {
      const q = answers.interiorRoomQuantities[spaceId] || 1
      return acc + q
    }, 0)
  }, [answers.selectedSpaces, answers.interiorRoomQuantities])

  const totalInteriorEstimatedArea = useMemo(() => {
    return answers.selectedSpaces.reduce((acc, spaceId) => {
      const q = answers.interiorRoomQuantities[spaceId] || 1
      const unitArea = getInteriorSpaceArea(spaceId, answers.finishLevel || 'premium')
      return acc + q * unitArea
    }, 0)
  }, [answers.selectedSpaces, answers.interiorRoomQuantities, answers.finishLevel])

  async function handleDownloadInteriorPdf() {
    if (!estimate || downloadingPdf) return
    setDownloadingPdf(true)
    try {
      const url = `/api/estimates/${estimate.estimateId}/pdf`
      const win = window.open(url, '_blank')
      if (!win) {
        window.location.href = url
      }
      toast.success('Estimate PDF Ready', {
        description: 'Your official SYLEN DESIGNS estimate PDF is downloading.',
      })
    } catch (err) {
      console.error('PDF download error:', err)
      toast.error('Download Failed', {
        description: 'Unable to generate PDF at this time. Please try again.',
      })
    } finally {
      setDownloadingPdf(false)
    }
  }

  function handleBack() {
    setError('')
    if (estimate) {
      toast.info('Adjusting specifications', {
        description: 'You can update your answers and generate a recalculated ballpark.',
      })
      setEstimate(null)
      setStep(totalSteps)
      return
    }
    setStep((prev) => Math.max(1, prev - 1))
  }

  function handleContinue() {
    setError('')

    // Step 1: Category validation
    if (step === 1 && !answers.projectCategory) {
      const msg = 'Please choose Interior or Exterior architecture.'
      setError(msg)
      toast.warning(msg)
      return
    }

    // Step 2:
    if (step === 2) {
      if (answers.projectCategory === 'interior') {
        if (answers.spaceSelectionMode === 'custom' && answers.selectedSpaces.length === 0) {
          const msg = 'Please select at least one space to customize.'
          setError(msg)
          toast.warning(msg)
          return
        }
        if (answers.spaceSelectionMode === 'standard' && !answers.propertyType) {
          const msg = 'Please select a property configuration.'
          setError(msg)
          toast.warning(msg)
          return
        }
      } else {
        if (!exteriorService) {
          const msg = 'Please choose an exterior service.'
          setError(msg)
          toast.warning(msg)
          return
        }
      }
    }

    // Step 3:
    if (step === 3) {
      if (answers.projectCategory === 'interior') {
        if (!answers.projectType) {
          const msg = 'Please select your project scope.'
          setError(msg)
          toast.warning(msg)
          return
        }
      } else {
        if (exteriorService === 'customization-rooms') {
          const totalQty =
            Object.values(exteriorRoomSelections).reduce((acc, r) => acc + (r.quantity || 0), 0) +
            exteriorCustomRooms.reduce((acc, r) => acc + (r.quantity || 0), 0)
          if (totalQty <= 0) {
            const msg = 'Please configure at least one room with quantity greater than zero.'
            setError(msg)
            toast.warning(msg)
            return
          }
        } else if (exteriorService === 'construction-cost') {
          if (!exteriorTotalArea || exteriorTotalArea <= 0) {
            const msg = 'Please enter a valid construction square footage greater than zero.'
            setError(msg)
            toast.warning(msg)
            return
          }
        } else if (exteriorService === 'design-cost') {
          if (!exteriorPackageTier) {
            const msg = 'Please select a design package.'
            setError(msg)
            toast.warning(msg)
            return
          }
        }
      }
    }

    // Step 4:
    if (step === 4) {
      if (answers.projectCategory === 'interior') {
        if (!answers.finishLevel) {
          const msg = 'Please select your preferred finish level.'
          setError(msg)
          toast.warning(msg)
          return
        }
      } else {
        if (exteriorService === 'design-cost') {
          // For Design Cost (5 steps), Step 4 is Customer Name!
          const trimmed = answers.fullName.trim()
          if (trimmed.length < 2) {
            const msg = 'Please enter your full name (at least 2 characters).'
            setError(msg)
            toast.warning(msg)
            return
          }
        } else {
          // For Customization Rooms and Construction Cost, Step 4 is Package Tier!
          if (!exteriorPackageTier) {
            const msg = 'Please select a package tier.'
            setError(msg)
            toast.warning(msg)
            return
          }
        }
      }
    }

    // Step 5:
    if (step === 5) {
      if (answers.projectCategory === 'interior') {
        const trimmed = answers.fullName.trim()
        if (trimmed.length < 2) {
          const msg = 'Please enter your full name (at least 2 characters).'
          setError(msg)
          toast.warning(msg)
          return
        }
      } else {
        // For Customization Rooms and Construction Cost, Step 5 is Customer Name!
        if (exteriorService !== 'design-cost') {
          const trimmed = answers.fullName.trim()
          if (trimmed.length < 2) {
            const msg = 'Please enter your full name (at least 2 characters).'
            setError(msg)
            toast.warning(msg)
            return
          }
        }
      }
    }

    setStep((prev) => Math.min(totalSteps, prev + 1))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setError('')

    const phoneValidation = validatePhoneNumber(answers.mobileNumber, answers.country.code)
    if (!phoneValidation.isValid) {
      const msg = phoneValidation.error || 'Please enter a valid mobile number for your country.'
      setError(msg)
      toast.error('Invalid Phone Number', { description: msg })
      return
    }

    const toastId = toast.loading('Calculating your architectural ballpark estimate...')
    setLoading(true)
    try {
      const allProcessedRooms: Array<{
        roomId: string
        quantity: number
        coverage?: SpaceCoverageClassification
        isCustomDimension?: boolean
        customLength?: number
        customWidth?: number
      }> = []

      Object.entries(exteriorRoomSelections).forEach(([roomId, sel]) => {
        if (sel.quantity > 0) {
          allProcessedRooms.push({
            roomId,
            quantity: sel.quantity,
            coverage: sel.coverage,
            isCustomDimension: sel.isCustomDimension,
            customLength: sel.customLength,
            customWidth: sel.customWidth,
          })
        }
      })

      exteriorCustomRooms.forEach((c) => {
        if (c.quantity > 0) {
          allProcessedRooms.push({
            roomId: c.id,
            quantity: c.quantity,
            coverage: c.coverage,
            isCustomDimension: true,
            customLength: c.length,
            customWidth: c.width,
          })
        }
      })

      const payload = {
        fullName: answers.fullName.trim(),
        country: answers.country.name,
        countryCode: answers.country.code,
        mobileNumber: answers.mobileNumber.trim(),
        email: answers.email?.trim() || undefined,
        idempotencyKey,
        projectCategory: answers.projectCategory,
        // Interior parameters
        spaceSelectionMode: answers.projectCategory === 'interior' ? answers.spaceSelectionMode : undefined,
        propertyType: answers.projectCategory === 'interior' && answers.spaceSelectionMode === 'standard' ? answers.propertyType : undefined,
        selectedSpaces: answers.projectCategory === 'interior' && answers.spaceSelectionMode === 'custom' ? answers.selectedSpaces : undefined,
        interiorRoomQuantities:
          answers.projectCategory === 'interior' && answers.spaceSelectionMode === 'custom'
            ? answers.interiorRoomQuantities
            : undefined,
        interiorTotalArea:
          answers.projectCategory === 'interior' && answers.spaceSelectionMode === 'custom'
            ? totalInteriorEstimatedArea
            : undefined,
        projectType: answers.projectCategory === 'interior' ? answers.projectType : undefined,
        finishLevel: answers.projectCategory === 'interior' ? answers.finishLevel : undefined,
        // Exterior Three-Service parameters
        exteriorService: answers.projectCategory === 'exterior' ? exteriorService : undefined,
        exteriorPackageTier: answers.projectCategory === 'exterior' ? exteriorPackageTier : undefined,
        exteriorTotalArea:
          answers.projectCategory === 'exterior' && exteriorService === 'construction-cost'
            ? exteriorTotalArea
            : undefined,
        exteriorSelectedRooms:
          answers.projectCategory === 'exterior' && exteriorService === 'customization-rooms'
            ? allProcessedRooms
            : undefined,
      }

      const response = await fetch('/api/estimates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const result = await response.json()
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to generate your estimate. Please try again.')
      }

      toast.dismiss(toastId)
      if (result.data.pricingConfigured) {
        toast.success('Estimate generated successfully', {
          description: `Ballpark computed for your ${answers.projectCategory} project.`,
        })
      } else {
        toast.info('Bespoke Curation in Progress', {
          description: 'Our senior architects will curate tailored pricing for this combination.',
        })
      }

      setEstimate(result.data)
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'An unexpected error occurred. Please try again.'
      toast.dismiss(toastId)
      toast.error('Estimate Generation Failed', { description: errMsg })
      setError(errMsg)
    } finally {
      setLoading(false)
    }
  }

  // Pre-filled WhatsApp Link Generator
  function getWhatsAppUrl(): string {
    const studioPhone = normalizeStudioWhatsAppNumber(
      appSettings?.whatsappNumber,
      appSettings?.defaultCountryCode
    )
    if (!estimate) return `https://wa.me/${studioPhone}`

    const budgetText = estimate.pricingConfigured
      ? `₹${formatPriceINR(estimate.minPrice)} to ₹${formatPriceINR(estimate.maxPrice)}`
      : 'Estimate pending studio consultation'

    const lines: string[] = [
      'Hello SYLEN DESIGNS,',
      '',
      `I have submitted an enquiry through SYLEN ENQUIRIES for ${estimate.projectCategory === 'exterior' ? 'Exterior Architecture' : 'Interior Design'}.`,
      '',
      'My project details:',
      `Enquiry ID: ${estimate.estimateId}`,
      `Name: ${estimate.customerName}`,
      `Mobile: ${estimate.country} (${estimate.countryCode}) ${estimate.mobileNumber}`,
      `Category: ${estimate.projectCategory === 'exterior' ? 'Exterior Architecture' : 'Interior Design'}`,
    ]

    if (estimate.projectCategory === 'interior') {
      if (estimate.spaceSelectionMode === 'custom' && estimate.selectedSpaces && estimate.selectedSpaces.length > 0) {
        const rooms = estimate.interiorSelectedRooms || estimate.breakdown?.interiorSelectedRooms
        if (rooms && rooms.length > 0) {
          const totalQty = rooms.reduce((acc, r) => acc + r.quantity, 0)
          const roomSummaries = rooms.map((r) => `${r.name}${r.quantity > 1 ? ` (×${r.quantity})` : ''}`).join(', ')
          lines.push(`Configured Spaces (${totalQty} Rooms total): ${roomSummaries}`)
        } else {
          const spaceNames = estimate.selectedSpaces
            .map((id) => availableSpaces.find((s) => s.id === id)?.name || id)
            .join(', ')
          lines.push(`Spaces (${estimate.selectedSpaces.length} Rooms): ${spaceNames}`)
        }
      } else if (estimate.propertyType) {
        lines.push(`Property: ${estimate.propertyType}`)
      }
      if (estimate.projectType) {
        lines.push(`Project Scope: ${PROJECT_DISPLAY_NAMES[estimate.projectType]}`)
      }
    } else {
      if (estimate.exteriorType) {
        const typeTitle =
          exteriorTypeOptions.find((t) => t.value === estimate.exteriorType)?.title ||
          EXTERIOR_TYPE_DISPLAY[estimate.exteriorType] ||
          estimate.exteriorType
        lines.push(`Exterior Type: ${typeTitle}`)
      }
      if (estimate.exteriorScope) {
        const scopeTitle =
          exteriorScopeOptions.find((s) => s.value === estimate.exteriorScope)?.title ||
          EXTERIOR_SCOPE_DISPLAY[estimate.exteriorScope] ||
          estimate.exteriorScope
        lines.push(`Exterior Scope: ${scopeTitle}`)
      }
    }

    lines.push(
      `Finish Level: ${FINISH_OPTIONS.find((f) => f.value === estimate.finishLevel)?.title || estimate.finishLevel}`,
      '',
      `Estimated Ballpark: ${budgetText}`,
      '',
      'I would like to discuss my project further.',
      '',
      'Thank you.'
    )

    return `https://wa.me/${studioPhone}?text=${encodeURIComponent(lines.join('\n'))}`
  }

  // Pre-filled Email Details & Generator
  function getEmailDetails() {
    const recipient = appSettings?.officialEmail || 'sylen@sdesign.co.in'
    const categoryTitle = estimate?.projectCategory === 'exterior' ? 'Exterior Architecture' : 'Interior Design'
    const subject = `${categoryTitle} Estimate Enquiry — SYLEN ENQUIRIES`

    if (!estimate) {
      return {
        recipient,
        subject,
        body: '',
        mailtoUrl: `mailto:${recipient}?subject=${encodeURIComponent(subject)}`,
        gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}`,
      }
    }

    const phoneText =
      estimate.countryCode && estimate.mobileNumber
        ? `${estimate.countryCode} ${estimate.mobileNumber}`
        : estimate.mobileNumber || ''

    const finishTitle = FINISH_OPTIONS.find((f) => f.value === estimate.finishLevel)?.title || estimate.finishLevel || ''
    const budgetRange =
      estimate.pricingConfigured && estimate.minPrice && estimate.maxPrice
        ? `₹${formatPriceINR(estimate.minPrice)} to ₹${formatPriceINR(estimate.maxPrice)}`
        : 'Pricing curation in progress (Consultation pending)'

    const lines: string[] = [
      'Hello SYLEN DESIGNS,',
      '',
      `I have submitted an enquiry through the SYLEN ENQUIRIES application.`,
      '',
      'Enquiry Details:',
      `- Enquiry Reference: ${estimate.estimateId}`,
      `- Customer Name: ${estimate.customerName}`,
      `- Phone Number: ${phoneText}`,
      `- Project Category: ${categoryTitle}`,
    ]

    if (estimate.projectCategory === 'interior') {
      if (estimate.spaceSelectionMode === 'custom' && estimate.selectedSpaces && estimate.selectedSpaces.length > 0) {
        const rooms = estimate.interiorSelectedRooms || estimate.breakdown?.interiorSelectedRooms
        if (rooms && rooms.length > 0) {
          const totalQty = rooms.reduce((acc, r) => acc + r.quantity, 0)
          const roomSummaries = rooms.map((r) => `${r.name}${r.quantity > 1 ? ` (×${r.quantity})` : ''}`).join(', ')
          lines.push(`- Custom Spaces (${totalQty} Rooms total): ${roomSummaries}`)
        } else {
          const spaceNames = estimate.selectedSpaces
            .map((id) => availableSpaces.find((s) => s.id === id)?.name || id)
            .join(', ')
          lines.push(`- Custom Spaces (${estimate.selectedSpaces.length} Rooms): ${spaceNames}`)
        }
      } else if (estimate.propertyType) {
        lines.push(`- Property Configuration: ${estimate.propertyType}`)
      }
      if (estimate.projectType) {
        lines.push(`- Project Scope: ${PROJECT_DISPLAY_NAMES[estimate.projectType]}`)
      }
    } else {
      if (estimate.exteriorType) {
        const typeTitle =
          exteriorTypeOptions.find((t) => t.value === estimate.exteriorType)?.title ||
          EXTERIOR_TYPE_DISPLAY[estimate.exteriorType] ||
          estimate.exteriorType
        lines.push(`- Exterior Type: ${typeTitle}`)
      }
      if (estimate.exteriorScope) {
        const scopeTitle =
          exteriorScopeOptions.find((s) => s.value === estimate.exteriorScope)?.title ||
          EXTERIOR_SCOPE_DISPLAY[estimate.exteriorScope] ||
          estimate.exteriorScope
        lines.push(`- Exterior Scope: ${scopeTitle}`)
      }
    }

    lines.push(
      `- Finish Level: ${finishTitle}`,
      `- Estimated Budget Range: ${budgetRange}`,
      '',
      'I would like to discuss my architectural requirements with your studio team.',
      '',
      'Thank you.'
    )

    const body = lines.join('\n')
    const mailtoUrl = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

    return { recipient, subject, body, mailtoUrl, gmailUrl }
  }

  async function copyStudioEmail(emailToCopy = 'sylen@sdesign.co.in') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(emailToCopy)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = emailToCopy
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        document.execCommand('copy')
        textArea.remove()
      }
      toast.success('Email Address Copied', {
        description: `${emailToCopy} copied to clipboard.`,
      })
    } catch {
      toast.info('Studio Email Address', {
        description: `Please email us at: ${emailToCopy}`,
      })
    }
  }

  function handleEmailClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (isMobileDevice) {
      toast.info('Opening mail application...', {
        description: 'If your mail app did not open, you can copy our studio email.',
        duration: 5000,
        action: {
          label: 'Copy Email',
          onClick: () => copyStudioEmail(emailDetails.recipient),
        },
      })
      return
    }
    e.preventDefault()
    setEmailModalOpen(true)
  }

  const emailDetails = getEmailDetails()

  // Compute intentional container max-width per step for balanced full-width layout and typography
  const contentMaxWidth = estimate
    ? 'max-w-5xl'
    : step === 1
      ? 'max-w-5xl'
      : step === 2
        ? answers.projectCategory === 'interior' && answers.spaceSelectionMode === 'custom'
          ? 'max-w-7xl'
          : 'max-w-5xl'
        : step === 3
          ? answers.projectCategory === 'interior'
            ? 'max-w-4xl'
            : exteriorService === 'customization-rooms'
              ? 'max-w-7xl'
              : exteriorService === 'construction-cost'
                ? 'max-w-xl'
                : 'max-w-6xl'
          : step === 4
            ? answers.projectCategory === 'interior'
              ? 'max-w-7xl'
              : exteriorService === 'design-cost'
                ? 'max-w-xl'
                : 'max-w-6xl'
            : 'max-w-xl' // steps 5 and 6 (Customer Name and Phone)

  // Active finish galleries based on category
  const activeGalleries =
    answers.projectCategory === 'exterior'
      ? DEFAULT_EXTERIOR_FINISH_GALLERIES
      : finishGalleries || DEFAULT_FINISH_GALLERIES

  return (
    <main className="estimator-shell">
      {/* Main Questionnaire / Result Panel (Full Width Across All Steps) */}
      <section className="form-panel" aria-label="SYLEN ENQUIRIES Form">
        <header className="panel-topline">
          <div className="flex items-center gap-3">
            <a
              href="https://sylendesign.com"
              target="_blank"
              rel="noreferrer"
              className="text-sm font-bold tracking-[0.2em] uppercase text-[#1f231d] hover:text-[#736046] transition-colors"
            >
              SYLEN<span className="font-light tracking-[0.25em]">DESIGNS</span>
            </a>
            <span className="hidden sm:inline-block text-[#dcd7cb]">|</span>
            <span className="hidden sm:inline-block text-[11px] uppercase tracking-wider text-[#736046] font-medium">
              Architecture &amp; Spatial Practice · Kerala
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-[11px] font-bold tracking-widest uppercase text-[#736046] hidden md:inline-block">
              SYLEN ENQUIRIES
            </span>
            <a
              href="https://sylendesign.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1f231d] hover:text-[#736046] transition-colors"
            >
              VISIT STUDIO <ArrowRight className="w-3 h-3" />
            </a>
          </div>
        </header>

        {!estimate && (
          <div className="progress-wrap" aria-label={`Question ${step} of ${totalSteps}`}>
            <div className="progress-caption">
              <span>{stepTitles[step - 1]?.toUpperCase()}</span>
              <span>
                {String(step).padStart(2, '0')} <i>/</i> {String(totalSteps).padStart(2, '0')}
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="step-labels">
              {stepTitles.map((t, idx) => (
                <span key={t} className={`step-label ${idx + 1 <= step ? 'active' : ''}`}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        <div
          className={`question-content ${contentMaxWidth}`}
          key={estimate ? 'result' : step}
        >
          {estimate ? (
            estimate.breakdown?.exteriorService ? (
              <ExteriorResultsView
                estimateId={estimate.estimateId}
                customerName={estimate.customerName}
                mobileNumber={estimate.mobileNumber}
                e164PhoneNumber={estimate.e164PhoneNumber}
                serviceType={estimate.breakdown.exteriorService}
                packageTier={estimate.breakdown.exteriorPackageTier || 'standard'}
                breakdown={estimate.breakdown}
                whatsappNumber={appSettings?.whatsappNumber}
                defaultCountryCode={appSettings?.defaultCountryCode}
                onStartNew={handleStartNewEnquiry}
                onBack={handleBack}
                onDownloadPdf={() => window.open(`/api/estimates/${estimate.estimateId}/pdf`, '_blank')}
              />
            ) : (
            /* FINAL ESTIMATE RESULT SCREEN */
            <div className="space-y-6 animate-in fade-in-50">
              <div className="question-heading result-heading">
                <span className="eyebrow">
                  <Sparkles className="w-3.5 h-3.5" /> YOUR ESTIMATE, {estimate.customerName.toUpperCase()}
                </span>
                <h2>A considered beginning for your home.</h2>
                <p>
                  Here is your personalized {estimate.projectCategory === 'exterior' ? 'exterior' : 'interior'}{' '}
                  ballpark calculation.
                </p>
              </div>

              <div className="result-card">
                <div className="flex items-center justify-between">
                  <span className="eyebrow text-[#6e5c43]">YOUR BALLPARK ESTIMATE</span>
                  <span className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded bg-[#ebe8df] text-[#1f231d]">
                    {estimate.projectCategory === 'exterior' ? 'Exterior Architecture' : 'Interior Design'}
                  </span>
                </div>

                {estimate.pricingConfigured ? (
                  <div className="my-3">
                    <p className="price-range">
                      ₹{formatPriceINR(estimate.minPrice)} <span>to</span> {formatPriceINR(estimate.maxPrice)}
                    </p>
                  </div>
                ) : (
                  <div className="my-4 p-5 bg-[#faf9f6] border border-[#dcd7cb] rounded-lg text-xs text-[#2e312a] space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Pricing Curation in Progress</span>
                    </div>
                    <p className="leading-relaxed text-[#42463b]">
                      {estimate.message ||
                        'Our senior architects calibrate bespoke specifications for this specific architectural combination. Connect with our studio directly via WhatsApp or Email below for an immediate consultation.'}
                    </p>
                  </div>
                )}

                <div className="result-rule my-4" />

                {/* Badges of selected parameters */}
                <div className="space-y-3 mb-4">
                  <div className="flex flex-wrap gap-2 text-xs text-[#1f231d]">
                    {estimate.projectCategory === 'interior' ? (
                      <>
                        {estimate.spaceSelectionMode === 'custom' && estimate.selectedSpaces ? (
                          <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-bold">
                            Custom Assembly ({estimate.interiorSelectedRooms?.reduce((acc, r) => acc + r.quantity, 0) || estimate.selectedSpaces.length} Rooms)
                          </span>
                        ) : (
                          <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-bold">
                            {estimate.propertyType}
                          </span>
                        )}
                        {estimate.projectType && (
                          <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                            {PROJECT_DISPLAY_NAMES[estimate.projectType]}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        {estimate.exteriorType && (
                          <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-bold">
                            {exteriorTypeOptions.find((t) => t.value === estimate.exteriorType)?.title ||
                              EXTERIOR_TYPE_DISPLAY[estimate.exteriorType] ||
                              estimate.exteriorType}
                          </span>
                        )}
                        {estimate.exteriorScope && (
                          <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium">
                            {exteriorScopeOptions.find((s) => s.value === estimate.exteriorScope)?.title ||
                              EXTERIOR_SCOPE_DISPLAY[estimate.exteriorScope] ||
                              estimate.exteriorScope}
                          </span>
                        )}
                      </>
                    )}
                    <span className="px-3 py-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded font-medium uppercase">
                      {estimate.finishLevel} Finish
                    </span>
                  </div>

                  {/* Detailed Room Breakdown Table for Custom Assembly */}
                  {estimate.spaceSelectionMode === 'custom' &&
                    estimate.selectedSpaces &&
                    estimate.selectedSpaces.length > 0 && (() => {
                      const rooms: Array<{
                        spaceId: string
                        name: string
                        quantity: number
                        areaPerUnit: number
                        totalArea: number
                      }> = estimate.interiorSelectedRooms && estimate.interiorSelectedRooms.length > 0
                        ? estimate.interiorSelectedRooms
                        : estimate.selectedSpaces.map((id) => {
                            const q = estimate.interiorRoomQuantities?.[id] || 1
                            const u = getInteriorSpaceArea(id, estimate.finishLevel)
                            return {
                              spaceId: id,
                              name: availableSpaces.find((s) => s.id === id)?.name || id,
                              quantity: q,
                              areaPerUnit: u,
                              totalArea: q * u,
                            }
                          })

                      const totalQty = rooms.reduce((acc, r) => acc + r.quantity, 0)
                      const totalArea = rooms.reduce((acc, r) => acc + r.totalArea, 0)

                      return (
                        <div className="pt-2 space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold uppercase tracking-wider text-[#736046]">
                              Configured Rooms Schedule ({totalQty} Rooms)
                            </span>
                            <span className="font-bold text-[#1f231d]">
                              Footprint: ~{totalArea} sq.ft
                            </span>
                          </div>

                          <div className="border border-[#ebe8df] rounded-xl overflow-hidden bg-white shadow-xs">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#f7f5f0] text-[#736046] uppercase tracking-wider text-[10px] font-bold border-b border-[#ebe8df]">
                                  <th className="py-2.5 px-3.5">Space</th>
                                  <th className="py-2.5 px-3.5 text-center">Quantity</th>
                                  <th className="py-2.5 px-3.5 text-right">Calculated Area</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#ebe8df] text-[#1f231d]">
                                {rooms.map((room) => (
                                  <tr key={room.spaceId} className="hover:bg-[#faf9f6]/70 transition-colors">
                                    <td className="py-2.5 px-3.5 font-semibold">
                                      {room.name}
                                    </td>
                                    <td className="py-2.5 px-3.5 text-center font-bold text-[#736046]">
                                      {room.quantity}
                                    </td>
                                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-700">
                                      {room.totalArea} sq.ft
                                      {room.quantity > 1 && (
                                        <span className="text-[10px] text-[#736046] block font-sans">
                                          ({room.areaPerUnit} sq.ft × {room.quantity})
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot className="bg-[#f7f5f0] font-bold border-t border-[#ebe8df] text-[#1f231d]">
                                <tr>
                                  <td className="py-2.5 px-3.5 text-[11px] uppercase tracking-wider">
                                    Total Spatial Assembly
                                  </td>
                                  <td className="py-2.5 px-3.5 text-center text-xs font-bold text-[#1f231d]">
                                    {totalQty} Rooms
                                  </td>
                                  <td className="py-2.5 px-3.5 text-right font-mono text-xs">
                                    {totalArea} sq.ft
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>
                      )
                    })()}
                </div>

                <p className="result-disclaimer italic border-l-2 border-[#736046] pl-3.5">
                  &ldquo;This is an indicative architectural ballpark. We will refine an accurate quote as soon as you
                  connect with our studio.&rdquo;
                </p>
              </div>

              {/* PDF DOWNLOAD ACTION CARD */}
              <div className="p-4 bg-gradient-to-r from-[#f7f5f0] via-white to-[#faf9f6] border border-[#dcd7cb] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#736046]">
                    <FileText className="w-3.5 h-3.5 text-amber-700" />
                    <span>Official Estimate Document</span>
                  </div>
                  <p className="text-xs text-[#42463b]">
                    Download your comprehensive architectural estimate with official SYLEN DESIGNS stationery.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadInteriorPdf}
                  disabled={downloadingPdf}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1f231d] text-white hover:bg-black transition text-xs font-bold tracking-wider uppercase shadow-xs shrink-0 disabled:opacity-60 cursor-pointer"
                >
                  {downloadingPdf ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Estimate PDF</span>
                    </>
                  )}
                </button>
              </div>

              {/* DUAL CONTACT OPTIONS (WCAG AA Compliant) */}
              <div className="space-y-3 pt-2">
                <p className="text-xs uppercase tracking-wider text-[#42463b] font-bold">
                  Connect with the studio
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

                {/* Option B: Email Button with Desktop/Mobile Fallback */}
                <div className="space-y-1.5">
                  <a
                    href={emailDetails.mailtoUrl}
                    onClick={handleEmailClick}
                    className="w-full flex items-center justify-between px-5 py-3.5 bg-[#1f231d] text-white rounded-md text-sm font-semibold hover:bg-black transition shadow-sm cursor-pointer"
                    aria-label="Contact SYLEN DESIGNS studio through Email"
                  >
                    <div className="flex items-center gap-3">
                      <Mail className="w-4 h-4 text-white" />
                      <span>Contact Through Email</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white" />
                  </a>

                  {/* Studio Email info */}
                  <div className="flex items-center justify-between px-1 text-[11px] text-[#736046]">
                    <span>
                      Official email:{' '}
                      <strong className="text-[#1f231d] font-semibold">{emailDetails.recipient}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEmailModalOpen(true)}
                        className="underline hover:text-[#1f231d] font-semibold transition"
                      >
                        Email options
                      </button>
                      <span aria-hidden="true">•</span>
                      <button
                        type="button"
                        onClick={() => copyStudioEmail(emailDetails.recipient)}
                        className="underline hover:text-[#1f231d] font-semibold flex items-center gap-1 transition"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={handleDownloadInteriorPdf}
                  disabled={downloadingPdf}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#1f231d] text-white hover:bg-black transition font-sans text-xs font-semibold tracking-wider uppercase shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {downloadingPdf ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStartNewEnquiry}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#f7f5f0] text-[#1f231d] border border-[#dcd7cb] hover:bg-[#ebe8df] transition font-sans text-xs font-semibold tracking-wider uppercase shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Submit Another Enquiry</span>
                </button>
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#42463b] hover:text-[#1f231d] transition underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Change answers &amp; recalculate</span>
                </button>
              </div>
            </div>
            )
          ) : (
            /* QUESTIONNAIRE FLOW (STEPS 1-6) */
            <>
              <div className="question-heading">
                <span className="eyebrow">{stepTitles[step - 1]?.toUpperCase()}</span>
                <h2>{stepHeadings[step - 1]}</h2>
                <p>{stepSubtitles[step - 1]}</p>
              </div>

              {/* ========================================================== */}
              {/* STEP 1: INTERIOR OR EXTERIOR CATEGORY SELECTION */}
              {/* ========================================================== */}
              {step === 1 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2" role="group" aria-label="Select project category">
                  {/* Option 1: Interior */}
                  <div
                    data-category="interior"
                    role="button"
                    tabIndex={0}
                    onClick={() => updateAnswer('projectCategory', 'interior')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        updateAnswer('projectCategory', 'interior')
                      }
                    }}
                    className={`relative rounded-xl border-2 overflow-hidden cursor-pointer transition-all duration-300 group ${
                      answers.projectCategory === 'interior'
                        ? 'border-[#1f231d] bg-white shadow-lg ring-1 ring-[#1f231d]'
                        : 'border-[#dcd7cb] bg-white hover:border-[#736046] hover:shadow-md'
                    }`}
                  >
                    <div className="relative h-48 sm:h-56 w-full overflow-hidden bg-[#ebe8df]">
                      <Image
                        src="/images/sylen-editorial-room.png"
                        alt="Interior architecture by SYLEN DESIGNS"
                        fill
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <div className="absolute top-3 right-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                            answers.projectCategory === 'interior'
                              ? 'bg-[#1f231d] text-white'
                              : 'bg-white/80 text-transparent border border-black/20'
                          }`}
                        >
                          {answers.projectCategory === 'interior' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div className="absolute bottom-3 left-4 right-4 text-white">
                        <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#e0ded6]">
                          01 · SPATIAL RESIDENCE
                        </span>
                        <h3 className="text-xl font-serif font-bold text-white mt-0.5">Interior</h3>
                      </div>
                    </div>

                    <div className="p-5">
                      <p className="text-xs text-[#42463b] leading-relaxed">
                        Interior design and renovation. Includes standard property configurations or bespoke
                        individual space assembly across living, bedrooms, kitchen and private sanctums.
                      </p>
                      <div className="mt-4 flex items-center text-xs font-bold uppercase tracking-wider text-[#1f231d] group-hover:text-[#736046]">
                        <span>Configure Interior</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-1 transition-transform group-hover:translate-x-1" />
                      </div>
                    </div>
                  </div>

                  {/* Option 2: Exterior */}
                  <div
                    data-category="exterior"
                    role="button"
                    tabIndex={0}
                    onClick={() => updateAnswer('projectCategory', 'exterior')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        updateAnswer('projectCategory', 'exterior')
                      }
                    }}
                    className={`relative rounded-xl border-2 overflow-hidden cursor-pointer transition-all duration-300 group ${
                      answers.projectCategory === 'exterior'
                        ? 'border-[#1f231d] bg-white shadow-lg ring-1 ring-[#1f231d]'
                        : 'border-[#dcd7cb] bg-white hover:border-[#736046] hover:shadow-md'
                    }`}
                  >
                    <div className="relative h-48 sm:h-56 w-full overflow-hidden bg-[#ebe8df]">
                      <Image
                        src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"
                        alt="Exterior architecture by SYLEN DESIGNS"
                        fill
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <div className="absolute top-3 right-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                            answers.projectCategory === 'exterior'
                              ? 'bg-[#1f231d] text-white'
                              : 'bg-white/80 text-transparent border border-black/20'
                          }`}
                        >
                          {answers.projectCategory === 'exterior' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </div>
                      <div className="absolute bottom-3 left-4 right-4 text-white">
                        <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#e0ded6]">
                          02 · MONOLITHIC ELEVATION
                        </span>
                        <h3 className="text-xl font-serif font-bold text-white mt-0.5">Exterior</h3>
                      </div>
                    </div>

                    <div className="p-5">
                      <p className="text-xs text-[#42463b] leading-relaxed">
                        Exterior architecture and design. Covers front elevations, complete villa architecture,
                        landscaping, outdoor pavilions, compound walls and structural additions.
                      </p>
                      <div className="mt-4 flex items-center text-xs font-bold uppercase tracking-wider text-[#1f231d] group-hover:text-[#736046]">
                        <span>Configure Exterior</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-1 transition-transform group-hover:translate-x-1" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 2: INTERIOR SPACE SELECTION OR EXTERIOR TYPE */}
              {/* ========================================================== */}
              {step === 2 && answers.projectCategory === 'interior' && (
                <div className="space-y-5 pt-1">
                  {/* Mode Selector Toggle: Standard vs Customize */}
                  <div className="flex items-center justify-center">
                    <div className="inline-flex p-1 bg-[#ebe8df] rounded-xl border border-[#dcd7cb]">
                      <button
                        type="button"
                        onClick={() => updateAnswer('spaceSelectionMode', 'standard')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                          answers.spaceSelectionMode === 'standard'
                            ? 'bg-[#1f231d] text-white shadow-xs'
                            : 'text-[#42463b] hover:text-[#1f231d]'
                        }`}
                      >
                        Standard Property Type
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAnswer('spaceSelectionMode', 'custom')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                          answers.spaceSelectionMode === 'custom'
                            ? 'bg-[#1f231d] text-white shadow-xs'
                            : 'text-[#42463b] hover:text-[#1f231d]'
                        }`}
                      >
                        <Sparkles className="w-3 h-3 text-[#736046]" />
                        <span>Customize (13 Spaces)</span>
                      </button>
                    </div>
                  </div>

                  {/* Mode A: Standard Property Options */}
                  {answers.spaceSelectionMode === 'standard' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" role="group" aria-label="Select property type">
                      {PROPERTY_OPTIONS.map((opt, idx) => {
                        const isSelected = answers.propertyType === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => updateAnswer('propertyType', opt.value)}
                            className={`option-card property-card ${isSelected ? 'selected' : ''}`}
                          >
                            <span className="option-index">0{idx + 1}</span>
                            <span className="property-title">{opt.title}</span>
                            <span className="property-note">{opt.note}</span>
                            <span className="select-mark" aria-hidden="true">
                              {isSelected ? <Check /> : <ChevronRight />}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Mode B: Customize — 13 Spaces in Exact Order */}
                  {answers.spaceSelectionMode === 'custom' && (
                    <div className="space-y-4">
                      {/* Space selection toolbar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#1f231d]">
                              Selected Spaces:
                            </span>
                            <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-[#1f231d] text-white">
                              {answers.selectedSpaces.length} Spaces ({totalInteriorRoomsCount} Rooms)
                            </span>
                          </div>
                          {totalInteriorEstimatedArea > 0 && (
                            <span className="text-xs font-bold text-[#736046] bg-[#ebe8df] px-2.5 py-0.5 rounded-full">
                              Footprint: ~{totalInteriorEstimatedArea} sq.ft
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleSelectAllSpaces}
                          className="btn-admin-secondary px-3 py-1 text-xs rounded-md font-bold uppercase tracking-wider inline-flex items-center gap-1.5 self-start sm:self-auto"
                        >
                          {answers.selectedSpaces.length === availableSpaces.length ? (
                            <>
                              <Square className="w-3.5 h-3.5" />
                              <span>Deselect All</span>
                            </>
                          ) : (
                            <>
                              <CheckSquare className="w-3.5 h-3.5" />
                              <span>Select All 13 Spaces</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* 13 Custom Space Cards Grid with Interactive Quantity Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                        {availableSpaces.map((space) => {
                          const isSelected = answers.selectedSpaces.includes(space.id as CustomSpaceId)
                          const quantity = answers.interiorRoomQuantities[space.id] || (isSelected ? 1 : 0)
                          const unitArea = getInteriorSpaceArea(space.id as CustomSpaceId, answers.finishLevel || 'premium')
                          const totalRoomArea = quantity * unitArea

                          return (
                            <div
                              key={space.id}
                              onClick={() => toggleSpace(space.id as CustomSpaceId)}
                              className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${
                                isSelected
                                  ? 'border-[#1f231d] bg-white shadow-sm ring-1 ring-[#1f231d]'
                                  : 'border-[#dcd7cb] bg-white hover:border-[#736046]'
                              }`}
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-[#ebe8df] text-[#1f231d] text-[10px] font-bold flex items-center justify-center shrink-0">
                                      {space.order}
                                    </span>
                                    <h4 className="font-bold text-sm text-[#1f231d]">{space.name}</h4>
                                  </div>
                                  <div
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                      isSelected ? 'bg-[#1f231d] border-[#1f231d] text-white' : 'border-[#dcd7cb] bg-white'
                                    }`}
                                  >
                                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                  </div>
                                </div>
                                <p className="text-[11px] text-[#736046] font-medium mt-1">{space.subtitle}</p>
                                <p className="text-[11px] text-[#42463b] mt-1.5 line-clamp-2 leading-relaxed">
                                  {space.description}
                                </p>
                              </div>

                              {/* Interactive Quantity Control & Area Breakdown */}
                              <div className="mt-3.5 pt-3 border-t border-[#ebe8df] flex items-center justify-between gap-2">
                                <div className="text-[11px] font-mono text-[#736046]">
                                  {isSelected ? (
                                    <span>
                                      {totalRoomArea} sq.ft
                                      {quantity > 1 ? ` (${quantity}×${unitArea})` : ''}
                                    </span>
                                  ) : (
                                    <span>~{unitArea} sq.ft/unit</span>
                                  )}
                                </div>

                                {isSelected ? (
                                  <div
                                    className="flex items-center gap-1.5 bg-[#f7f5f0] border border-[#dcd7cb] rounded-lg p-0.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleSpaceQuantityChange(space.id as CustomSpaceId, quantity - 1)}
                                      className="w-6 h-6 rounded flex items-center justify-center bg-white hover:bg-[#ebe8df] text-[#1f231d] text-xs font-bold border border-[#dcd7cb] shadow-2xs transition cursor-pointer"
                                      aria-label={`Decrease quantity of ${space.name}`}
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="w-6 text-center text-xs font-bold text-[#1f231d]">
                                      {quantity}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleSpaceQuantityChange(space.id as CustomSpaceId, quantity + 1)}
                                      className="w-6 h-6 rounded flex items-center justify-center bg-white hover:bg-[#ebe8df] text-[#1f231d] text-xs font-bold border border-[#dcd7cb] shadow-2xs transition cursor-pointer"
                                      aria-label={`Increase quantity of ${space.name}`}
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] font-bold text-[#736046] uppercase tracking-wider">
                                    Click to add
                                  </span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: EXTERIOR SERVICE SELECTION */}
              {step === 2 && answers.projectCategory === 'exterior' && (
                <ExteriorServiceSelector
                  selectedService={exteriorService}
                  onSelectService={(s) => setExteriorService(s)}
                  servicesConfig={exteriorServicesConfig}
                />
              )}

              {/* ========================================================== */}
              {/* STEP 3: INTERIOR PROJECT SCOPE OR EXTERIOR SPECIFICATIONS */}
              {/* ========================================================== */}
              {step === 3 && answers.projectCategory === 'interior' && (
                <div className="option-stack" role="group" aria-label="Select interior project scope">
                  {PROJECT_OPTIONS.map((opt, idx) => {
                    const isSelected = answers.projectType === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateAnswer('projectType', opt.value)}
                        className={`option-card project-card ${isSelected ? 'selected' : ''}`}
                      >
                        <span className="option-index">0{idx + 1}</span>
                        <span className="project-copy">
                          <strong>{opt.title}</strong>
                          <span>{opt.note}</span>
                        </span>
                        <span className="select-mark" aria-hidden="true">
                          {isSelected ? <Check /> : <ChevronRight />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {step === 3 && answers.projectCategory === 'exterior' && (
                <div className="pt-1">
                  {exteriorService === 'customization-rooms' && (
                    <CustomizationRoomsView
                      roomSpecs={exteriorRoomSpecs}
                      roomSelections={exteriorRoomSelections}
                      onUpdateRoom={handleUpdateRoomSelection}
                      customRooms={exteriorCustomRooms}
                      onAddCustomRoom={handleAddCustomRoom}
                      onRemoveCustomRoom={handleRemoveCustomRoom}
                    />
                  )}
                  {exteriorService === 'construction-cost' && (
                    <ConstructionAreaInputView
                      totalSquareFootage={exteriorTotalArea}
                      onSquareFootageChange={setExteriorTotalArea}
                    />
                  )}
                  {exteriorService === 'design-cost' && (
                    <ExteriorPackageSelector
                      serviceType="design-cost"
                      packageTier={exteriorPackageTier}
                      onPackageChange={setExteriorPackageTier}
                      designPackages={exteriorDesignPackages}
                    />
                  )}
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 4: INTERIOR FINISH LEVEL OR EXTERIOR PACKAGE / DETAILS */}
              {/* ========================================================== */}
              {step === 4 && answers.projectCategory === 'interior' && (
                <div
                  className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-7 pt-2"
                  role="group"
                  aria-label="Select finish level"
                >
                  {(['essential', 'premium', 'luxury'] as FinishLevel[]).map((level) => {
                    const gallery = activeGalleries[level]
                    const isSelected = answers.finishLevel === level
                    return (
                      <FinishCard
                        key={level}
                        gallery={gallery}
                        isSelected={isSelected}
                        onSelect={() => updateAnswer('finishLevel', level)}
                      />
                    )
                  })}
                </div>
              )}

              {/* STEP 4 FOR EXTERIOR: */}
              {step === 4 && answers.projectCategory === 'exterior' && (
                <>
                  {exteriorService === 'customization-rooms' && (
                    <div className="pt-1">
                      <ExteriorPackageSelector
                        serviceType="customization-rooms"
                        packageTier={exteriorPackageTier}
                        onPackageChange={setExteriorPackageTier}
                        roomSelections={exteriorRoomSelections}
                        roomSpecs={exteriorRoomSpecs}
                        customRooms={exteriorCustomRooms}
                        areaSettings={exteriorAreaSettings}
                      />
                    </div>
                  )}

                  {exteriorService === 'construction-cost' && (
                    <div className="pt-1">
                      <ExteriorPackageSelector
                        serviceType="construction-cost"
                        packageTier={exteriorPackageTier}
                        onPackageChange={setExteriorPackageTier}
                        totalSquareFootage={exteriorTotalArea}
                        constructionRates={exteriorConstructionRates}
                      />
                    </div>
                  )}

                  {exteriorService === 'design-cost' && (
                    <form
                      className="details-form space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault()
                        handleContinue()
                      }}
                      noValidate
                    >
                      <div>
                        <label htmlFor="customer-full-name-design">Full Name</label>
                        <input
                          id="customer-full-name-design"
                          type="text"
                          autoComplete="name"
                          placeholder="e.g. Maya Menon"
                          value={answers.fullName}
                          onChange={(e) => updateAnswer('fullName', e.target.value)}
                          autoFocus
                          suppressHydrationWarning
                        />
                      </div>
                      <p className="field-note">
                        Your name will be used to personalize your architectural design proposal.
                      </p>
                    </form>
                  )}
                </>
              )}

              {/* ========================================================== */}
              {/* STEP 5: CUSTOMER NAME (Interior, Customization Rooms, Construction Cost) */}
              {/* OR CUSTOMER PHONE (Design Cost) */}
              {/* ========================================================== */}
              {step === 5 && (
                <>
                  {/* Option A: Name Form for Interior, Customization Rooms, Construction Cost */}
                  {(answers.projectCategory === 'interior' ||
                    (answers.projectCategory === 'exterior' && exteriorService !== 'design-cost')) && (
                    <form
                      className="details-form space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault()
                        handleContinue()
                      }}
                      noValidate
                    >
                      <div>
                        <label htmlFor="customer-full-name">Full Name</label>
                        <input
                          id="customer-full-name"
                          type="text"
                          autoComplete="name"
                          placeholder="e.g. Maya Menon"
                          value={answers.fullName}
                          onChange={(e) => updateAnswer('fullName', e.target.value)}
                          autoFocus
                          suppressHydrationWarning
                        />
                      </div>
                      <p className="field-note">
                        Your name will be used to personalize your architectural proposal.
                      </p>
                    </form>
                  )}

                  {/* Option B: Phone & Submit Form for Design Cost (since totalSteps is 5) */}
                  {answers.projectCategory === 'exterior' && exteriorService === 'design-cost' && (
                    <form className="details-form space-y-4" onSubmit={handleSubmit} noValidate>
                      <div>
                        <label htmlFor="customer-phone-number-design">Mobile Number</label>
                        <div className="flex gap-2">
                          <CountrySelector
                            selectedCountry={answers.country}
                            onSelect={(c) => updateAnswer('country', c)}
                            disabled={loading}
                          />
                          <div className="relative flex-1">
                            <input
                              id="customer-phone-number-design"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel-national"
                              placeholder={answers.country.code === 'IN' ? '98765 43210' : 'Phone number'}
                              value={answers.mobileNumber}
                              onChange={(e) => updateAnswer('mobileNumber', e.target.value)}
                              disabled={loading}
                              autoFocus
                              suppressHydrationWarning
                            />
                          </div>
                        </div>
                      </div>
                      <p className="field-note">
                        Country code can be selected independently. Standard international validation is applied.
                      </p>

                      <div>
                        <label htmlFor="customer-email-address-design">
                          Email Address <span className="text-[11px] font-normal text-[#736046]">(Optional)</span>
                        </label>
                        <input
                          id="customer-email-address-design"
                          type="email"
                          autoComplete="email"
                          placeholder="e.g. maya@example.com"
                          value={answers.email || ''}
                          onChange={(e) => updateAnswer('email', e.target.value)}
                          disabled={loading}
                          suppressHydrationWarning
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="primary-button submit-button w-full"
                      >
                        {loading ? (
                          <>
                            <LoaderCircle className="w-4 h-4 animate-spin" />
                            <span>Calculating your design estimate...</span>
                          </>
                        ) : (
                          <>
                            <span>Show my estimate</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </>
              )}

              {/* ========================================================== */}
              {/* STEP 6: PHONE NUMBER & SUBMIT (Interior, Customization Rooms, Construction Cost) */}
              {/* ========================================================== */}
              {step === 6 && (
                <form className="details-form space-y-4" onSubmit={handleSubmit} noValidate>
                  <div>
                    <label htmlFor="customer-phone-number">Mobile Number</label>
                    <div className="flex gap-2">
                      <CountrySelector
                        selectedCountry={answers.country}
                        onSelect={(c) => updateAnswer('country', c)}
                        disabled={loading}
                      />
                      <div className="relative flex-1">
                        <input
                          id="customer-phone-number"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          placeholder={answers.country.code === 'IN' ? '98765 43210' : 'Phone number'}
                          value={answers.mobileNumber}
                          onChange={(e) => updateAnswer('mobileNumber', e.target.value)}
                          disabled={loading}
                          autoFocus
                          suppressHydrationWarning
                        />
                      </div>
                    </div>
                  </div>
                  <p className="field-note">
                    Country code can be selected independently. Standard international validation is applied.
                  </p>

                  <div>
                    <label htmlFor="customer-email-address">
                      Email Address <span className="text-[11px] font-normal text-[#736046]">(Optional)</span>
                    </label>
                    <input
                      id="customer-email-address"
                      type="email"
                      autoComplete="email"
                      placeholder="e.g. maya@example.com"
                      value={answers.email || ''}
                      onChange={(e) => updateAnswer('email', e.target.value)}
                      disabled={loading}
                      suppressHydrationWarning
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="primary-button submit-button w-full"
                  >
                    {loading ? (
                      <>
                        <LoaderCircle className="w-4 h-4 animate-spin" />
                        <span>Calculating your estimate...</span>
                      </>
                    ) : (
                      <>
                        <span>Show my estimate</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Error Display */}
              {error && (
                <div
                  className="flex items-center gap-2 p-3 mt-4 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-300 rounded-md"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Sticky Navigation Actions for Steps before final */}
              {step < totalSteps && (
                <div className="mobile-sticky-nav">
                  <div className={`navigation-row ${contentMaxWidth} mx-auto w-full pt-4`}>
                    {step > 1 ? (
                      <button
                        type="button"
                        onClick={handleBack}
                        className="text-button min-h-[48px] px-3 flex items-center gap-1.5"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back
                      </button>
                    ) : (
                      <div />
                    )}

                    <button
                      type="button"
                      onClick={handleContinue}
                      disabled={
                        (step === 1 && !answers.projectCategory) ||
                        (step === 2 &&
                          answers.projectCategory === 'interior' &&
                          answers.spaceSelectionMode === 'custom' &&
                          answers.selectedSpaces.length === 0) ||
                        (step === 2 &&
                          answers.projectCategory === 'interior' &&
                          answers.spaceSelectionMode === 'standard' &&
                          !answers.propertyType) ||
                        (step === 2 && answers.projectCategory === 'exterior' && !exteriorService) ||
                        (step === 3 && answers.projectCategory === 'interior' && !answers.projectType) ||
                        (step === 3 &&
                          answers.projectCategory === 'exterior' &&
                          exteriorService === 'customization-rooms' &&
                          Object.values(exteriorRoomSelections).reduce((acc, r) => acc + (r.quantity || 0), 0) +
                            exteriorCustomRooms.reduce((acc, r) => acc + (r.quantity || 0), 0) ===
                            0) ||
                        (step === 3 &&
                          answers.projectCategory === 'exterior' &&
                          exteriorService === 'construction-cost' &&
                          (!exteriorTotalArea || exteriorTotalArea <= 0)) ||
                        (step === 3 &&
                          answers.projectCategory === 'exterior' &&
                          exteriorService === 'design-cost' &&
                          !exteriorPackageTier) ||
                        (step === 4 && answers.projectCategory === 'interior' && !answers.finishLevel) ||
                        (step === 4 &&
                          answers.projectCategory === 'exterior' &&
                          exteriorService === 'design-cost' &&
                          answers.fullName.trim().length < 2) ||
                        (step === 4 &&
                          answers.projectCategory === 'exterior' &&
                          exteriorService !== 'design-cost' &&
                          !exteriorPackageTier) ||
                        (step === 5 &&
                          answers.projectCategory === 'interior' &&
                          answers.fullName.trim().length < 2) ||
                        (step === 5 &&
                          answers.projectCategory === 'exterior' &&
                          exteriorService !== 'design-cost' &&
                          answers.fullName.trim().length < 2)
                      }
                      className="primary-button next-button min-h-[48px] flex-1 sm:flex-initial"
                    >
                      <span>
                        {answers.projectCategory === 'exterior'
                          ? exteriorService === 'design-cost'
                            ? step === 4
                              ? 'Proceed to Phone Number'
                              : 'Continue'
                            : step === 5
                            ? 'Proceed to Phone Number'
                            : 'Continue'
                          : step === 5
                          ? 'Proceed to Phone Number'
                          : 'Continue'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Back button under form on final step */}
              {step === totalSteps && (
                <div className="pt-2 text-center sm:text-left">
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={loading}
                    className="text-button min-h-[44px] px-3 inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to name
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="panel-footer">
          <span>DESIGNED AROUND THE WAY YOU LIVE</span>
          <span>© SYLEN DESIGNS</span>
        </footer>
      </section>

      {/* Email Contact Options Dialog (Desktop Gmail Web / Default App / Copy) */}
      <EmailContactModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        recipient={emailDetails.recipient}
        subject={emailDetails.subject}
        body={emailDetails.body}
        mailtoUrl={emailDetails.mailtoUrl}
        gmailUrl={emailDetails.gmailUrl}
        onCopyEmail={() => copyStudioEmail(emailDetails.recipient)}
      />
    </main>
  )
}
