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

export interface NormalizedCustomerPhone {
  isValid: boolean
  canonicalE164: string
  normalizedDigitsKey: string // Canonical digits key without '+', e.g. '919876543210'
  whatsappDigits: string // Digits ready for https://wa.me/<digits>
  countryCode: string
  dialCode: string
}

/**
 * Canonicalizes a mobile number for customer grouping across formatting variations
 * (e.g. "9876543210", "+91 9876543210", "91-9876543210", "+91-98765-43210") -> "+919876543210".
 * Rejects invalid numbers so they never accidentally merge unrelated leads.
 */
export function normalizeCustomerMobileKey(
  rawInput?: string | null,
  countryHint?: string | null,
  explicitDialCode?: string | null
): NormalizedCustomerPhone {
  const emptyResult: NormalizedCustomerPhone = {
    isValid: false,
    canonicalE164: '',
    normalizedDigitsKey: '',
    whatsappDigits: '',
    countryCode: '',
    dialCode: '',
  }

  const raw = (rawInput || '').trim()
  if (!raw) return emptyResult

  // Resolve country code hint from ISO code ("IN") or country name ("India")
  let resolvedCountry: CountryCode = 'IN'
  if (countryHint) {
    const upper = countryHint.trim().toUpperCase()
    const byCode = COUNTRIES.find((c) => c.code === upper)
    const byName = COUNTRIES.find((c) => c.name.toLowerCase() === countryHint.trim().toLowerCase())
    if (byCode) resolvedCountry = byCode.code
    else if (byName) resolvedCountry = byName.code
    else if (/^[A-Z]{2}$/.test(upper)) resolvedCountry = upper as CountryCode
  } else if (explicitDialCode) {
    const cleanDial = explicitDialCode.startsWith('+') ? explicitDialCode : `+${explicitDialCode}`
    const byDial = COUNTRIES.find((c) => c.dialCode === cleanDial)
    if (byDial) resolvedCountry = byDial.code
  }

  const digitsOnly = raw.replace(/\D/g, '')
  const candidates: Array<{ input: string; defaultCountry?: CountryCode }> = []

  if (raw.startsWith('+')) {
    candidates.push({ input: `+${digitsOnly}` })
  } else {
    // 1. Try parsing as national number in resolved country first (e.g. 9876543210 in IN -> +919876543210)
    candidates.push({ input: digitsOnly, defaultCountry: resolvedCountry })

    // 2. Handle numbers typed with country calling code without '+' (e.g. 91-9876543210)
    const dialDigits = (explicitDialCode || `+${getCountryCallingCode(resolvedCountry)}`).replace(/\D/g, '')
    if (digitsOnly.length > 10 && digitsOnly.startsWith(dialDigits)) {
      candidates.push({ input: `+${digitsOnly}` })
    } else if (dialDigits && digitsOnly.length <= 10) {
      candidates.push({ input: `+${dialDigits}${digitsOnly}` })
    }

    // 3. Last attempt as explicit international if caller included another country dial code without '+'
    if (digitsOnly.length >= 11) {
      candidates.push({ input: `+${digitsOnly}` })
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed = candidate.defaultCountry
        ? parsePhoneNumberFromString(candidate.input, candidate.defaultCountry)
        : parsePhoneNumberFromString(candidate.input)

      if (parsed && parsed.isValid()) {
        const e164 = parsed.number
        const digits = e164.replace(/\D/g, '')
        return {
          isValid: true,
          canonicalE164: e164,
          normalizedDigitsKey: digits,
          whatsappDigits: digits,
          countryCode: parsed.country || resolvedCountry,
          dialCode: `+${parsed.countryCallingCode}`,
        }
      }
    } catch {
      // try next candidate
    }
  }

  return emptyResult
}
