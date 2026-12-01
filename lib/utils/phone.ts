import {
  parsePhoneNumberFromString,
  type CountryCode,
  getCountryCallingCode,
} from 'libphonenumber-js'

export interface CountryInfo {
  code: CountryCode
  name: string
  dialCode: string
  flag: string
}

export const COUNTRIES: CountryInfo[] = [
  { code: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪' },
  { code: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬' },
  { code: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦' },
  { code: 'OM', name: 'Oman', dialCode: '+968', flag: '🇴🇲' },
  { code: 'KW', name: 'Kuwait', dialCode: '+965', flag: '🇰🇼' },
  { code: 'BH', name: 'Bahrain', dialCode: '+973', flag: '🇧🇭' },
  { code: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦' },
  { code: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺' },
  { code: 'NZ', name: 'New Zealand', dialCode: '+64', flag: '🇳🇿' },
  { code: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪' },
  { code: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷' },
  { code: 'IT', name: 'Italy', dialCode: '+39', flag: '🇮🇹' },
  { code: 'CH', name: 'Switzerland', dialCode: '+41', flag: '🇨🇭' },
  { code: 'NL', name: 'Netherlands', dialCode: '+31', flag: '🇳🇱' },
  { code: 'MY', name: 'Malaysia', dialCode: '+60', flag: '🇲🇾' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', flag: '🇿🇦' },
]

export const DEFAULT_STUDIO_WHATSAPP_NUMBER = '919447919573'

const LEGACY_PLACEHOLDER_WHATSAPP_NUMBERS = new Set(['9447919573', '919447919573'])

/**
 * Normalizes the studio WhatsApp number to digits with country code for wa.me links.
 * Replaces legacy placeholder defaults and prepends the country code to 10-digit local numbers.
 */
export function normalizeStudioWhatsAppNumber(
  rawNumber?: string | null,
  defaultCountryCode = '91'
): string {
  const digits = (rawNumber || '').replace(/\D/g, '')
  if (!digits || LEGACY_PLACEHOLDER_WHATSAPP_NUMBERS.has(digits)) {
    return DEFAULT_STUDIO_WHATSAPP_NUMBER
  }
  if (digits.length === 10) {
    const codeDigits = defaultCountryCode.replace(/\D/g, '') || '91'
    return `${codeDigits}${digits}`
  }
  return digits
}

export interface PhoneValidationResult {
  isValid: boolean
  e164: string
  formattedNational: string
  formattedInternational: string
  countryCode: CountryCode
  dialCode: string
  error?: string
}

export function validatePhoneNumber(
  rawInput: string,
  country: CountryCode = 'IN'
): PhoneValidationResult {
  const cleaned = rawInput.trim()

  if (!cleaned) {
    return {
      isValid: false,
      e164: '',
      formattedNational: '',
      formattedInternational: '',
      countryCode: country,
      dialCode: `+${getCountryCallingCode(country)}`,
      error: 'Please enter a mobile number.',
    }
  }

  try {
    const phoneNumber = parsePhoneNumberFromString(cleaned, country)

    if (!phoneNumber) {
      return {
        isValid: false,
        e164: '',
        formattedNational: '',
        formattedInternational: '',
        countryCode: country,
        dialCode: `+${getCountryCallingCode(country)}`,
        error: 'Please enter a valid phone number with digits.',
      }
    }

    if (!phoneNumber.isValid()) {
      return {
        isValid: false,
        e164: '',
        formattedNational: phoneNumber.formatNational(),
        formattedInternational: phoneNumber.formatInternational(),
        countryCode: (phoneNumber.country as CountryCode) || country,
        dialCode: `+${phoneNumber.countryCallingCode}`,
        error: `Please enter a valid phone number for ${country}. Check the digit count and prefix.`,
      }
    }

    return {
      isValid: true,
      e164: phoneNumber.number, // e.g. +9447919573
      formattedNational: phoneNumber.formatNational(),
      formattedInternational: phoneNumber.formatInternational(),
      countryCode: (phoneNumber.country as CountryCode) || country,
      dialCode: `+${phoneNumber.countryCallingCode}`,
    }
  } catch (err) {
    return {
      isValid: false,
      e164: '',
      formattedNational: '',
      formattedInternational: '',
      countryCode: country,
      dialCode: `+${getCountryCallingCode(country)}`,
      error: 'Could not validate this phone number. Please check the format.',
    }
  }
}
