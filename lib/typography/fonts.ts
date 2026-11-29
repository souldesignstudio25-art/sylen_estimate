export interface FontOption {
  id: string
  name: string
  order: number
  isDefault?: boolean
  fontFamilyCSS: string
  googleFontUrl?: string
  sampleText: string
  category: 'sans-serif'
}

/**
 * The 10 official typography options in required order
 */
export const SUPPORTED_FONTS: FontOption[] = [
  {
    id: 'arial',
    name: 'Arial',
    order: 1,
    isDefault: true,
    fontFamilyCSS: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'open-sans',
    name: 'Open Sans',
    order: 2,
    fontFamilyCSS: '"Open Sans", Arial, sans-serif',
    googleFontUrl: 'https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,300..800;1,300..800&display=swap',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    order: 3,
    fontFamilyCSS: '"Montserrat", Arial, sans-serif',
    googleFontUrl: 'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,300..900;1,300..900&display=swap',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'poppins',
    name: 'Poppins',
    order: 4,
    fontFamilyCSS: '"Poppins", Arial, sans-serif',
    googleFontUrl: 'https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,300..800;1,300..800&display=swap',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'helvetica-world',
    name: 'Helvetica World',
    order: 5,
    fontFamilyCSS: '"Helvetica World", "Helvetica Neue", Helvetica, Arial, sans-serif',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'univers',
    name: 'Univers',
    order: 6,
    fontFamilyCSS: '"Univers", "Univers LT Std", "Helvetica Neue", Arial, sans-serif',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'lato',
    name: 'Lato',
    order: 7,
    fontFamilyCSS: '"Lato", Arial, sans-serif',
    googleFontUrl: 'https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300..900;1,300..900&display=swap',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'alibaba-sans',
    name: 'Alibaba Sans',
    order: 8,
    fontFamilyCSS: '"Alibaba Sans", "PingFang SC", "Microsoft YaHei", Arial, sans-serif',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'barlow',
    name: 'Barlow',
    order: 9,
    fontFamilyCSS: '"Barlow", Arial, sans-serif',
    googleFontUrl: 'https://fonts.googleapis.com/css2?family=Barlow:ital,wght@0,300..800;1,300..800&display=swap',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
  {
    id: 'be-vietnam',
    name: 'Be Vietnam',
    order: 10,
    fontFamilyCSS: '"Be Vietnam Pro", "Be Vietnam", Arial, sans-serif',
    googleFontUrl: 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,300..800;1,300..800&display=swap',
    sampleText: 'SYLEN DESIGNS — Architecture & Interiors',
    category: 'sans-serif',
  },
]

export const DEFAULT_FONT_NAME = 'Arial'

export function getFontByName(name?: string): FontOption {
  if (!name) return SUPPORTED_FONTS[0]!
  const clean = name.trim().toLowerCase()
  const found = SUPPORTED_FONTS.find(
    (f) => f.name.toLowerCase() === clean || f.id === clean
  )
  return found || SUPPORTED_FONTS[0]!
}
