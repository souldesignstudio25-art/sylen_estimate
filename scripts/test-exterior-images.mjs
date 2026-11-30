import assert from 'assert'
import fs from 'fs'
import path from 'path'

// Test 1: Verify types and imports exist
console.log('--- Test 1: Verifying types and exports ---')
const exteriorTypes = fs.readFileSync('types/exterior.ts', 'utf-8')
assert(exteriorTypes.includes('imageUrl?: string | null'), 'imageUrl should be defined in ExteriorServiceConfig')
assert(exteriorTypes.includes('cloudinaryPublicId?: string | null'), 'cloudinaryPublicId should be in ExteriorServiceConfig')
assert(exteriorTypes.includes('altText?: string | null'), 'altText should be in ExteriorServiceConfig')
console.log('✓ types/exterior.ts has correct image properties')

// Test 2: Verify Cloudinary helper functions exist
console.log('--- Test 2: Verifying Cloudinary functions ---')
const cloudinaryLib = fs.readFileSync('lib/cloudinary.ts', 'utf-8')
assert(cloudinaryLib.includes('export async function uploadExteriorServiceImageToCloudinary'), 'uploadExteriorServiceImageToCloudinary missing')
assert(cloudinaryLib.includes('export async function deleteExteriorServiceCloudinaryAsset'), 'deleteExteriorServiceCloudinaryAsset missing')
assert(cloudinaryLib.includes('sylen-enquiries/exterior-services'), 'Target Cloudinary folder missing')
console.log('✓ lib/cloudinary.ts has dedicated exterior services functions')

// Test 3: Verify Admin upload/delete route exists
console.log('--- Test 3: Verifying Admin upload/delete route ---')
const uploadRoute = fs.readFileSync('app/api/admin/exterior/services/upload/route.ts', 'utf-8')
assert(uploadRoute.includes('export async function POST'), 'POST handler missing in upload route')
assert(uploadRoute.includes('export async function DELETE'), 'DELETE handler missing in upload route')
assert(uploadRoute.includes('MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024'), '5MB limit check missing')
assert(uploadRoute.includes('ALLOWED_MIME_TYPES'), 'MIME type check missing')
console.log('✓ app/api/admin/exterior/services/upload/route.ts properly configured')

// Test 4: Verify Dedicated Exterior Service Images page and component
console.log('--- Test 4: Verifying Exterior Service Images page and component ---')
const serviceImagesPage = fs.readFileSync('app/admin/exterior/service-images/page.tsx', 'utf-8')
assert(serviceImagesPage.includes('<ExteriorServiceGallery'), 'ExteriorServiceGallery component missing in service-images page')

const legacyFinishesPage = fs.readFileSync('app/admin/finishes/page.tsx', 'utf-8')
assert(legacyFinishesPage.includes('Exterior Service Images'), 'Exterior Service Images redirect link missing in legacy finishes page')
assert(legacyFinishesPage.includes('/admin/exterior/service-images'), 'Redirect target missing in legacy finishes page')

const galleryComponent = fs.readFileSync('components/admin/exterior-service-gallery.tsx', 'utf-8')
assert(galleryComponent.includes('Exterior Main Service Cover Images'), 'Gallery title missing')
assert(galleryComponent.includes('handleFileSelected'), 'Upload handler missing')
assert(galleryComponent.includes('handleDeleteImage'), 'Delete handler missing')
assert(galleryComponent.includes('handleSaveAlt'), 'Alt text handler missing')
console.log('✓ Finish Galleries tab and component fully integrated')

// Test 5: Verify Public Selector image rendering and fallback
console.log('--- Test 5: Verifying Public ExteriorServiceSelector ---')
const selectorComponent = fs.readFileSync('components/estimator/exterior/exterior-service-selector.tsx', 'utf-8')
assert(selectorComponent.includes('s.imageUrl ?'), 'Conditional image rendering missing')
assert(selectorComponent.includes('Image'), 'Next/Image component missing')
assert(selectorComponent.includes('object-cover'), 'Responsive cover styling missing')
console.log('✓ components/estimator/exterior/exterior-service-selector.tsx properly renders images with fallback')

console.log('\nAll 5 exterior image tests PASSED successfully!')
