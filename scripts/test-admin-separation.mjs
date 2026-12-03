import assert from 'assert'
import fs from 'fs'
import path from 'path'

console.log('========================================================================')
console.log('SYLEN ENQUIRIES - Admin Panel Separation Verification Suite')
console.log('========================================================================\n')

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    console.log(`  ✓ PASS: ${name}`)
    passed++
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`)
    console.error(`    ${err.message}`)
    failed++
  }
}

// -------------------------------------------------------------------------
// Test Group 1: Admin Layout & Navigation Structure
// -------------------------------------------------------------------------
console.log('Test Group 1: Admin Layout & Sidebar Navigation (admin-layout.tsx)')

const adminLayout = fs.readFileSync('components/admin/admin-layout.tsx', 'utf-8')

test('Core Modules are present (Overview, All Enquiries)', () => {
  assert(adminLayout.includes('/admin/dashboard'), 'Overview link missing')
  assert(adminLayout.includes('/admin/enquiries'), 'All Enquiries link missing')
})

test('Interior Management group is defined and collapsible', () => {
  assert(adminLayout.includes('Interior Management'), 'Interior Management group heading missing')
  assert(adminLayout.includes('interiorOpen'), 'interiorOpen state missing')
  assert(adminLayout.includes('/admin/interior'), 'Interior dashboard link missing')
  assert(adminLayout.includes('/admin/interior/spaces'), 'Interior spaces link missing')
  assert(adminLayout.includes('/admin/interior/pricing'), 'Interior pricing link missing')
  assert(adminLayout.includes('/admin/interior/finishes'), 'Interior finishes link missing')
  assert(adminLayout.includes('/admin/interior/settings'), 'Interior settings link missing')
})

test('Exterior Management group is defined and collapsible', () => {
  assert(adminLayout.includes('Architecture Management'), 'Architecture Management group heading missing')
  assert(adminLayout.includes('exteriorOpen'), 'exteriorOpen state missing')
  assert(adminLayout.includes('/admin/exterior'), 'Exterior dashboard link missing')
  assert(adminLayout.includes('/admin/exterior/services'), 'Exterior services link missing')
  assert(adminLayout.includes('/admin/exterior/customization'), 'Exterior customization link missing')
  assert(adminLayout.includes('/admin/exterior/construction'), 'Exterior construction link missing')
  assert(adminLayout.includes('/admin/exterior/design'), 'Exterior design link missing')
  assert(adminLayout.includes('/admin/exterior/service-images'), 'Exterior service-images link missing')
  assert(adminLayout.includes('/admin/exterior/settings'), 'Exterior settings link missing')
})

test('System & Security group is preserved', () => {
  assert(adminLayout.includes('/admin/users'), 'Admin users link missing')
  assert(adminLayout.includes('/admin/audit-logs'), 'Audit logs link missing')
  assert(adminLayout.includes('/admin/appearance'), 'Appearance link missing')
  assert(adminLayout.includes('/admin/settings'), 'Settings link missing')
})

test('Contextual breadcrumbs distinguish Interior and Exterior', () => {
  assert(adminLayout.includes('Interior Management'), 'Interior breadcrumb missing')
  assert(adminLayout.includes('Architecture Management'), 'Architecture breadcrumb missing')
  assert(adminLayout.includes('isInteriorActive'), 'Interior active detection missing')
  assert(adminLayout.includes('isExteriorActive'), 'Exterior active detection missing')
})

// -------------------------------------------------------------------------
// Test Group 2: Interior Management Pages
// -------------------------------------------------------------------------
console.log('\nTest Group 2: Dedicated Interior Management Pages')

test('Interior Dashboard page exists (/admin/interior)', () => {
  const p = 'app/admin/interior/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Interior Management Dashboard'), 'Dashboard title missing')
  assert(src.includes('/admin/interior/spaces'), 'Link to spaces missing')
  assert(src.includes('/admin/interior/pricing'), 'Link to pricing missing')
  assert(src.includes('/admin/interior/finishes'), 'Link to finishes missing')
})

test('Interior Space Options page exists (/admin/interior/spaces)', () => {
  const p = 'app/admin/interior/spaces/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Interior Space Options'), 'Title missing')
  assert(src.includes('/api/admin/spaces?category=interior'), 'Interior category query missing')
  assert(src.includes('handleSeedDefaults'), 'Seed defaults handler missing')
  assert(src.includes('handleOpenCreate'), 'Create space handler missing')
})

test('Interior Pricing page exists (/admin/interior/pricing)', () => {
  const p = 'app/admin/interior/pricing/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Interior Pricing Matrix'), 'Title missing')
  assert(src.includes('/api/admin/pricing'), 'Pricing API endpoint missing')
  assert(src.includes('PROPERTY_TYPES'), 'Property types missing')
  assert(src.includes('FINISH_LEVELS'), 'Finish levels missing')
  assert(!src.includes('ExteriorPricingManager'), 'Should not contain mixed exterior manager')
})

test('Interior Finish Galleries page exists (/admin/interior/finishes)', () => {
  const p = 'app/admin/interior/finishes/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Interior Finish Galleries'), 'Title missing')
  assert(src.includes('essential'), 'Essential tier missing')
  assert(src.includes('premium'), 'Premium tier missing')
  assert(src.includes('luxury'), 'Luxury tier missing')
  assert(!src.includes('exterior-services'), 'Should not contain mixed exterior-services tab')
})

test('Interior Settings page exists (/admin/interior/settings)', () => {
  const p = 'app/admin/interior/settings/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Interior Estimator Settings'), 'Title missing')
  assert(src.includes('defaultProperty'), 'Default property state missing')
  assert(src.includes('customSpacesAllowed'), 'Custom spaces toggle missing')
})

// -------------------------------------------------------------------------
// Test Group 3: Exterior Management Pages
// -------------------------------------------------------------------------
console.log('\nTest Group 3: Dedicated Exterior Management Pages')

test('Exterior Dashboard page exists (/admin/exterior)', () => {
  const p = 'app/admin/exterior/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Architecture Management Dashboard'), 'Title missing')
  assert(src.includes('/admin/exterior/services'), 'Link to services missing')
  assert(src.includes('/admin/exterior/customization'), 'Link to customization missing')
  assert(src.includes('/admin/exterior/construction'), 'Link to construction missing')
  assert(src.includes('/admin/exterior/design'), 'Link to design missing')
})

test('Exterior Services page exists (/admin/exterior/services)', () => {
  const p = 'app/admin/exterior/services/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Architecture Services Catalog'), 'Title missing')
  assert(src.includes('/api/admin/exterior/services'), 'Exterior services API missing')
  assert(src.includes('handleToggleServiceStatus'), 'Toggle service status handler missing')
  assert(src.includes('handleSaveService'), 'Save service handler missing')
})

test('Exterior Customization page & subroutes exist (/admin/exterior/customization)', () => {
  const p = 'app/admin/exterior/customization/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Customization Cost Configuration'), 'Title missing')
  assert(src.includes('lockedServiceTab="customization"'), 'Locked customization tab missing')

  assert(fs.existsSync('app/admin/exterior/customization/rooms/page.tsx'), 'Rooms subroute missing')
  assert(fs.existsSync('app/admin/exterior/customization/pricing/page.tsx'), 'Pricing subroute missing')
  assert(fs.existsSync('app/admin/exterior/customization/area-settings/page.tsx'), 'Area settings subroute missing')
})

test('Exterior Construction page exists (/admin/exterior/construction)', () => {
  const p = 'app/admin/exterior/construction/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Construction Cost Configuration'), 'Title missing')
  assert(src.includes('lockedServiceTab="construction"'), 'Locked construction tab missing')
})

test('Exterior Design page exists (/admin/exterior/design)', () => {
  const p = 'app/admin/exterior/design/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Design Cost Configuration'), 'Title missing')
  assert(src.includes('lockedServiceTab="design"'), 'Locked design tab missing')
})

test('Exterior Service Images page exists (/admin/exterior/service-images)', () => {
  const p = 'app/admin/exterior/service-images/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Architecture Service Images'), 'Title missing')
  assert(src.includes('ExteriorServiceGallery'), 'ExteriorServiceGallery component missing')
})

test('Exterior Settings page exists (/admin/exterior/settings)', () => {
  const p = 'app/admin/exterior/settings/page.tsx'
  assert(fs.existsSync(p), `${p} does not exist`)
  const src = fs.readFileSync(p, 'utf-8')
  assert(src.includes('Architecture Estimator Settings'), 'Title missing')
  assert(src.includes('defaultService'), 'defaultService state missing')
})

// -------------------------------------------------------------------------
// Test Group 4: Backwards-Compatibility Redirects
// -------------------------------------------------------------------------
console.log('\nTest Group 4: Backwards-Compatibility Redirects')

test('/admin/spaces redirects to /admin/interior/spaces or /admin/exterior/services', () => {
  const src = fs.readFileSync('app/admin/spaces/page.tsx', 'utf-8')
  assert(src.includes('/admin/interior/spaces'), 'Redirect to interior spaces missing')
  assert(src.includes('/admin/exterior/services'), 'Redirect to exterior services missing')
})

test('/admin/pricing redirects to /admin/interior/pricing or /admin/exterior', () => {
  const src = fs.readFileSync('app/admin/pricing/page.tsx', 'utf-8')
  assert(src.includes('/admin/interior/pricing'), 'Redirect to interior pricing missing')
  assert(src.includes('/admin/exterior'), 'Redirect to exterior pricing missing')
})

test('/admin/finishes redirects to /admin/interior/finishes or /admin/exterior/service-images', () => {
  const src = fs.readFileSync('app/admin/finishes/page.tsx', 'utf-8')
  assert(src.includes('/admin/interior/finishes'), 'Redirect to interior finishes missing')
  assert(src.includes('/admin/exterior/service-images'), 'Redirect to exterior service-images missing')
})

// -------------------------------------------------------------------------
// Final Summary
// -------------------------------------------------------------------------
console.log('\n========================================================================')
console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`)
console.log('========================================================================\n')

if (failed > 0) {
  process.exit(1)
}
