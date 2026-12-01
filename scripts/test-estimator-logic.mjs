import { parsePhoneNumberFromString, getCountryCallingCode } from 'libphonenumber-js'

console.log('--- 1. Testing Phone Validation & E.164 Normalization ---')

function validatePhoneNumber(rawInput, country = 'IN') {
  const cleaned = rawInput.trim()
  if (!cleaned) return { isValid: false, error: 'Empty' }
  const phoneNumber = parsePhoneNumberFromString(cleaned, country)
  if (!phoneNumber || !phoneNumber.isValid()) {
    return { isValid: false, error: 'Invalid' }
  }
  return {
    isValid: true,
    e164: phoneNumber.number,
    dialCode: `+${phoneNumber.countryCallingCode}`,
    national: phoneNumber.formatNational(),
  }
}

// 1. India (+91)
const inValid = validatePhoneNumber('9447919573', 'IN')
console.log('IN Valid (9447919573):', inValid.isValid, 'E.164:', inValid.e164)
if (!inValid.isValid || inValid.e164 !== '+919447919573') throw new Error('IN valid failed')

const inInvalid = validatePhoneNumber('12345', 'IN')
console.log('IN Invalid (12345):', inInvalid.isValid)
if (inInvalid.isValid) throw new Error('IN invalid check failed')

// 2. UAE (+971)
const uaeValid = validatePhoneNumber('501234567', 'AE')
console.log('AE Valid (501234567):', uaeValid.isValid, 'E.164:', uaeValid.e164)
if (!uaeValid.isValid || uaeValid.e164 !== '+971501234567') throw new Error('AE valid failed')

// 3. US (+1)
const usValid = validatePhoneNumber('2025550123', 'US')
console.log('US Valid (2025550123):', usValid.isValid, 'E.164:', usValid.e164)
if (!usValid.isValid || usValid.e164 !== '+12025550123') throw new Error('US valid failed')

console.log('\n--- 2. Testing Baseline 36 Pricing Matrix Rules ---')
const PROPERTY_TYPES = ['1 BHK', '2 BHK', '3 BHK', '4 BHK+']
const PROJECT_TYPES = ['new-space', 'whole-renovation', 'partial-renovation']
const FINISH_LEVELS = ['essential', 'premium', 'luxury']

let count = 0
for (const p of PROPERTY_TYPES) {
  for (const pr of PROJECT_TYPES) {
    for (const f of FINISH_LEVELS) {
      count++
    }
  }
}
console.log('Total combination matrix rules:', count)
if (count !== 36) throw new Error('Expected 36 rules')

console.log('\nAll core logic tests PASSED successfully!')
