import type { CustomSpaceId, CustomSpaceItem, EstimatorOptionItem } from '@/types'

/**
 * Exactly 13 custom space types in required architectural order
 */
export const DEFAULT_CUSTOM_SPACES: CustomSpaceItem[] = [
  {
    id: 'living_room',
    name: 'Living Room (Hall)',
    subtitle: 'Primary gathering & reception lounge',
    description: 'Focal wall paneling, architectural ceiling cove lighting, tailored TV console, and bespoke seating layout.',
    order: 1,
    isActive: true,
    baseMinPrice: 220_000,
    baseMaxPrice: 380_000,
    iconName: 'Sofa',
  },
  {
    id: 'bedroom',
    name: 'Bedroom',
    subtitle: 'Secondary or guest bedroom',
    description: 'Floor-to-ceiling wardrobes, bespoke headboard wall, integrated nightstands, and ambient illumination.',
    order: 2,
    isActive: true,
    baseMinPrice: 180_000,
    baseMaxPrice: 320_000,
    iconName: 'Bed',
  },
  {
    id: 'master_bedroom',
    name: 'Master Bedroom',
    subtitle: 'Executive suite with enhanced finishes',
    description: 'Extended acoustic paneling, premium veneer wardrobes, ambient bedside coving, and private lounge niche.',
    order: 3,
    isActive: true,
    baseMinPrice: 280_000,
    baseMaxPrice: 480_000,
    iconName: 'Crown',
  },
  {
    id: 'bathroom',
    name: 'Bathroom',
    subtitle: 'Luxury sanitaries & wet-zone design',
    description: 'Large-format porcelain slabs, concealed CP fittings, fluted glass shower enclosure, and niche accent lights.',
    order: 4,
    isActive: true,
    baseMinPrice: 140_000,
    baseMaxPrice: 260_000,
    iconName: 'Bath',
  },
  {
    id: 'dressing_room',
    name: 'Dressing Room',
    subtitle: 'Walk-in closet & vanity wardrobe',
    description: 'Glass-fronted vitrine wardrobes, integrated warm LED profile illumination, full-length mirror, and jewelry island.',
    order: 5,
    isActive: true,
    baseMinPrice: 190_000,
    baseMaxPrice: 340_000,
    iconName: 'Shirt',
  },
  {
    id: 'dining',
    name: 'Dining',
    subtitle: 'Entertaining & formal meal space',
    description: 'Sculptural pendant lighting canopy, bespoke buffet credenza, stone-accent wall, and bar display integration.',
    order: 6,
    isActive: true,
    baseMinPrice: 160_000,
    baseMaxPrice: 290_000,
    iconName: 'Utensils',
  },
  {
    id: 'open_kitchen',
    name: 'Open Kitchen',
    subtitle: 'Seamless island & social culinary zone',
    description: 'Monolithic breakfast island, built-in German appliances, acrylic/PU shutters, and quartz worktops.',
    order: 7,
    isActive: true,
    baseMinPrice: 320_000,
    baseMaxPrice: 560_000,
    iconName: 'CookingPot',
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    subtitle: 'Dedicated enclosed modular kitchen',
    description: 'Heavy-duty tandem drawers, anti-scratch quartz countertops, overhead loft storage, and ergonomic workflow.',
    order: 8,
    isActive: true,
    baseMinPrice: 260_000,
    baseMaxPrice: 440_000,
    iconName: 'ChefHat',
  },
  {
    id: 'utility',
    name: 'Utility',
    subtitle: 'Scullery, laundry & wet preparation',
    description: 'Durable moisture-resistant cabinetry, concealed washer-dryer integration, wash sink, and pantry tall units.',
    order: 9,
    isActive: true,
    baseMinPrice: 90_000,
    baseMaxPrice: 170_000,
    iconName: 'Wrench',
  },
  {
    id: 'prayer_room',
    name: 'Prayer Room',
    subtitle: 'Sacred serene worship sanctum',
    description: 'Jali CNC fretwork backdrop, brass/bronze bells, sacred idol niche with indirect warm halo illumination.',
    order: 10,
    isActive: true,
    baseMinPrice: 120_000,
    baseMaxPrice: 240_000,
    iconName: 'Sun',
  },
  {
    id: 'stair',
    name: 'Stair',
    subtitle: 'Architectural circulation & stair void',
    description: 'Floating wooden treads, frameless toughened glass railing, step lighting, and double-height wall finish.',
    order: 11,
    isActive: true,
    baseMinPrice: 150_000,
    baseMaxPrice: 280_000,
    iconName: 'TrendingUp',
  },
  {
    id: 'courtyard',
    name: 'Courtyard',
    subtitle: 'Internal atrium, lightwell & green oasis',
    description: 'Skylight framing, tropical landscape planter bed, natural river-stone pebble bed, and textured stone walling.',
    order: 12,
    isActive: true,
    baseMinPrice: 140_000,
    baseMaxPrice: 270_000,
    iconName: 'Trees',
  },
  {
    id: 'vanity',
    name: 'Vanity (Hand Wash Area)',
    subtitle: 'Designer powder room wash area',
    description: 'Solid stone pedestal basin, backlit organic mirror, wall-mounted designer mixer, and moisture-resistant microcement.',
    order: 13,
    isActive: true,
    baseMinPrice: 70_000,
    baseMaxPrice: 140_000,
    iconName: 'Sparkle',
  },
]

export const CUSTOM_SPACE_IDS: CustomSpaceId[] = DEFAULT_CUSTOM_SPACES.map((s) => s.id as CustomSpaceId)

export function isCustomSpaceId(val: unknown): val is CustomSpaceId {
  return typeof val === 'string' && CUSTOM_SPACE_IDS.includes(val as CustomSpaceId)
}

export function getCustomSpaceById(id: CustomSpaceId): CustomSpaceItem | undefined {
  return DEFAULT_CUSTOM_SPACES.find((s) => s.id === id)
}

/**
 * Baseline Exterior Options (Project Types and Architectural Scopes)
 */
export const DEFAULT_EXTERIOR_OPTIONS: EstimatorOptionItem[] = [
  // Exterior Project Types
  {
    id: 'facade-elevation',
    slug: 'facade-elevation',
    category: 'exterior',
    group: 'type',
    name: 'Facade & Elevation Redesign',
    subtitle: 'Elevation facelift & surface aesthetics',
    description: 'Architectural facelift, front elevation, exterior cladding, louvers & lighting.',
    displayOrder: 1,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },
  {
    id: 'villa-exterior',
    slug: 'villa-exterior',
    category: 'exterior',
    group: 'type',
    name: 'Complete Villa / House Architecture',
    subtitle: 'Comprehensive exterior architecture',
    description: 'Comprehensive exterior architecture, civil modifications, terraces & balconies.',
    displayOrder: 2,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },
  {
    id: 'landscape-outdoor',
    slug: 'landscape-outdoor',
    category: 'exterior',
    group: 'type',
    name: 'Landscape, Compound & Outdoor Spaces',
    subtitle: 'Curated gardens & entrance gates',
    description: 'Curated gardens, entry gateways, boundary walls, walkways & outdoor seating.',
    displayOrder: 3,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },
  {
    id: 'structural-extension',
    slug: 'structural-extension',
    category: 'exterior',
    group: 'type',
    name: 'Structural Extension & Addition',
    subtitle: 'Floor additions & canopy enclosures',
    description: 'Floor additions, cantilevered canopy architecture, porch & balcony enclosures.',
    displayOrder: 4,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },

  // Exterior Architectural Scopes
  {
    id: 'elevation-aesthetic',
    slug: 'elevation-aesthetic',
    category: 'exterior',
    group: 'scope',
    name: 'Elevation & Surface Aesthetics Only',
    subtitle: 'Surface finishes & cladding',
    description: 'Surface treatments, textured paint, cladding, architectural louvers & illumination.',
    displayOrder: 1,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },
  {
    id: 'comprehensive-renovation',
    slug: 'comprehensive-renovation',
    category: 'exterior',
    group: 'scope',
    name: 'Comprehensive Architectural Renovation',
    subtitle: 'Facade remodeling & civil rework',
    description: 'Facade remodeling, civil modifications, waterproofing, window re-sizing & hardscaping.',
    displayOrder: 2,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },
  {
    id: 'full-construction',
    slug: 'full-construction',
    category: 'exterior',
    group: 'scope',
    name: 'Ground-up / Full Architecture Construction',
    subtitle: 'Complete ground-up execution',
    description: 'Complete architectural execution from structural base to final handover.',
    displayOrder: 3,
    isActive: true,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    createdBy: 'SYLEN System',
  },
]

/**
 * Baseline Interior Options mapped from standard 13 custom spaces
 */
export const DEFAULT_INTERIOR_OPTIONS: EstimatorOptionItem[] = DEFAULT_CUSTOM_SPACES.map((s) => ({
  id: s.id,
  slug: s.id,
  category: 'interior',
  name: s.name,
  subtitle: s.subtitle,
  description: s.description,
  imageUrl: s.imageUrl,
  displayOrder: s.order,
  baseMinPrice: s.baseMinPrice,
  baseMaxPrice: s.baseMaxPrice,
  isActive: s.isActive,
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: s.updatedAt || '2026-11-29T00:00:00.000Z',
  createdBy: 'SYLEN System',
  updatedBy: s.updatedBy,
}))

/**
 * Standard Architectural Area Benchmarks (in sq.ft) for the 13 Interior Custom Spaces
 * Calibrated per finish tier (Essential, Premium, Luxury)
 */
export interface InteriorSpaceAreaBenchmark {
  spaceId: CustomSpaceId
  defaultLength: number
  defaultWidth: number
  essentialArea: number
  premiumArea: number
  luxuryArea: number
}

export const DEFAULT_INTERIOR_SPACE_AREAS: Record<string, InteriorSpaceAreaBenchmark> = {
  living_room: { spaceId: 'living_room', defaultLength: 16, defaultWidth: 14, essentialArea: 180, premiumArea: 220, luxuryArea: 280 },
  bedroom: { spaceId: 'bedroom', defaultLength: 12, defaultWidth: 11, essentialArea: 120, premiumArea: 140, luxuryArea: 175 },
  master_bedroom: { spaceId: 'master_bedroom', defaultLength: 14, defaultWidth: 13, essentialArea: 160, premiumArea: 200, luxuryArea: 250 },
  bathroom: { spaceId: 'bathroom', defaultLength: 8, defaultWidth: 6, essentialArea: 40, premiumArea: 50, luxuryArea: 65 },
  dressing_room: { spaceId: 'dressing_room', defaultLength: 8, defaultWidth: 8, essentialArea: 50, premiumArea: 65, luxuryArea: 85 },
  dining: { spaceId: 'dining', defaultLength: 12, defaultWidth: 10, essentialArea: 110, premiumArea: 130, luxuryArea: 160 },
  open_kitchen: { spaceId: 'open_kitchen', defaultLength: 12, defaultWidth: 12, essentialArea: 120, premiumArea: 145, luxuryArea: 180 },
  kitchen: { spaceId: 'kitchen', defaultLength: 10, defaultWidth: 10, essentialArea: 90, premiumArea: 110, luxuryArea: 140 },
  utility: { spaceId: 'utility', defaultLength: 8, defaultWidth: 5, essentialArea: 35, premiumArea: 45, luxuryArea: 55 },
  prayer_room: { spaceId: 'prayer_room', defaultLength: 6, defaultWidth: 6, essentialArea: 30, premiumArea: 40, luxuryArea: 50 },
  stair: { spaceId: 'stair', defaultLength: 10, defaultWidth: 7, essentialArea: 60, premiumArea: 75, luxuryArea: 90 },
  courtyard: { spaceId: 'courtyard', defaultLength: 10, defaultWidth: 10, essentialArea: 80, premiumArea: 100, luxuryArea: 140 },
  vanity: { spaceId: 'vanity', defaultLength: 5, defaultWidth: 5, essentialArea: 20, premiumArea: 25, luxuryArea: 35 },
}

export function getInteriorSpaceArea(
  spaceId: CustomSpaceId,
  finishLevel?: string
): number {
  const benchmark = DEFAULT_INTERIOR_SPACE_AREAS[spaceId]
  if (!benchmark) return 100
  if (finishLevel === 'essential') return benchmark.essentialArea
  if (finishLevel === 'luxury') return benchmark.luxuryArea
  return benchmark.premiumArea
}

/**
 * Builds individual room instances and aggregate room selections from space IDs and quantities.
 */
export function buildInteriorRoomInstances(
  selectedSpaces: CustomSpaceId[],
  quantities: Record<string, number> = {},
  finishLevel?: string,
  customDimensions: Record<string, { length?: number; width?: number; area?: number }> = {}
): {
  selectedRooms: import('@/types').InteriorRoomSelection[]
  instances: import('@/types').InteriorRoomInstance[]
  totalArea: number
} {
  const selectedRooms: import('@/types').InteriorRoomSelection[] = []
  const instances: import('@/types').InteriorRoomInstance[] = []
  let totalArea = 0

  for (const spaceId of selectedSpaces) {
    const spaceDef = getCustomSpaceById(spaceId)
    const baseName = spaceDef?.name || spaceId
    const baseMin = spaceDef?.baseMinPrice || 150_000
    const baseMax = spaceDef?.baseMaxPrice || 280_000
    const rawQty = quantities[spaceId]
    const qty = typeof rawQty === 'number' && rawQty >= 1 ? Math.floor(rawQty) : 1
    const defaultAreaPerUnit = getInteriorSpaceArea(spaceId, finishLevel)

    const roomInstances: import('@/types').InteriorRoomInstance[] = []
    let roomTotalArea = 0

    for (let i = 1; i <= qty; i++) {
      const instanceId = `${spaceId}_${i}`
      const custom = customDimensions[instanceId]
      const isCustom = Boolean(custom && custom.length && custom.width)
      const instanceArea = isCustom && custom?.length && custom?.width
        ? custom.length * custom.width
        : (custom?.area || defaultAreaPerUnit)

      const instanceName = qty > 1 ? `${baseName.replace(/\s*\([^)]*\)/, '')} ${i}` : baseName

      const inst: import('@/types').InteriorRoomInstance = {
        instanceId,
        spaceId,
        name: instanceName,
        baseSpaceName: baseName,
        instanceIndex: i,
        length: custom?.length,
        width: custom?.width,
        area: instanceArea,
        isCustomDimension: isCustom,
        baseMinPrice: baseMin,
        baseMaxPrice: baseMax,
      }

      roomInstances.push(inst)
      instances.push(inst)
      roomTotalArea += instanceArea
    }

    totalArea += roomTotalArea

    selectedRooms.push({
      spaceId,
      name: baseName,
      quantity: qty,
      areaPerUnit: defaultAreaPerUnit,
      totalArea: roomTotalArea,
      instances: roomInstances,
      minPrice: baseMin * qty,
      maxPrice: baseMax * qty,
    })
  }

  return { selectedRooms, instances, totalArea }
}
