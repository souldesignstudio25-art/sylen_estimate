/**
 * SYLEN DESIGNS — Idempotent Finish-Level Image Migration to Cloudinary
 *
 * Scans Firestore finishLevels collection, uploads any unmigrated images (Unsplash,
 * Firebase Storage, or data URLs) to Cloudinary, and updates Firestore records with
 * Cloudinary public IDs and secure delivery URLs.
 *
 * Safe & Idempotent:
 * - Running multiple times will never duplicate assets.
 * - Retains original references until verified.
 * - Never leaves base64 binaries in Firestore.
 */

const { initializeApp, cert, getApps } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { v2: cloudinary } = require('cloudinary')
require('dotenv').config()

async function initFirebase() {
  if (getApps().length) return getFirestore()

  let sa
  if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    const raw = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8')
    sa = JSON.parse(raw)
  } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    sa = {
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }
  } else {
    throw new Error('Firebase Admin credentials not found in environment.')
  }

  initializeApp({ credential: cert(sa) })
  return getFirestore()
}

function initCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME
  const apiKey = process.env.CLOUDINARY_API_KEY
  const apiSecret = process.env.CLOUDINARY_API_SECRET

  if (!cloudName || !apiKey || !apiSecret) {
    console.warn('\n⚠️  CLOUDINARY CREDENTIALS NOT CONFIGURED IN ENVIRONMENT.')
    console.warn('To execute migration, set in your local .env or Vercel settings:')
    console.warn('  CLOUDINARY_CLOUD_NAME=...')
    console.warn('  CLOUDINARY_API_KEY=...')
    console.warn('  CLOUDINARY_API_SECRET=...\n')
    return null
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  })

  return cloudinary
}

async function runMigration() {
  console.log('--- SYLEN DESIGNS: Cloudinary Image Migration Starting ---')
  const db = await initFirebase()
  const cld = initCloudinary()

  if (!cld) {
    console.log('Migration halted: Cloudinary configuration required. Existing Firestore data preserved.')
    process.exit(0)
  }

  const levels = ['essential', 'premium', 'luxury']
  const results = {
    totalChecked: 0,
    alreadyMigrated: 0,
    newlyMigrated: 0,
    failed: 0,
  }

  for (const level of levels) {
    console.log(`\nInspecting finish level: "${level.toUpperCase()}"...`)
    const docRef = db.collection('finishLevels').doc(level)
    const snap = await docRef.get()

    if (!snap.exists) {
      console.log(`- Document finishLevels/${level} does not exist in Firestore. Skipping.`)
      continue
    }

    const data = snap.data() || {}
    const images = Array.isArray(data.images) ? [...data.images] : []

    let modified = false
    const updatedImages = []

    for (let i = 0; i < images.length; i++) {
      const img = images[i]
      results.totalChecked++

      // Idempotency check: Already has a valid Cloudinary publicId
      if (img.publicId && img.publicId.startsWith(`sylen-designs/finishes/${level}/`)) {
        console.log(`  [OK] Image #${i + 1} (${img.id}) already on Cloudinary (${img.publicId}).`)
        results.alreadyMigrated++
        updatedImages.push(img)
        continue
      }

      console.log(`  [->] Migrating image #${i + 1} (${img.id}). Source: ${img.imageUrl?.slice(0, 50)}...`)

      try {
        const folder = `sylen-designs/finishes/${level}`
        const publicId = `${img.id}`

        let uploadRes
        if (img.imageUrl.startsWith('data:')) {
          // Base64 Data URL migration
          uploadRes = await cld.uploader.upload(img.imageUrl, {
            folder,
            public_id: publicId,
            resource_type: 'image',
            overwrite: true,
            tags: ['migrated', 'data-url', level],
          })
        } else {
          // HTTP/HTTPS URL migration
          uploadRes = await cld.uploader.upload(img.imageUrl, {
            folder,
            public_id: publicId,
            resource_type: 'image',
            overwrite: true,
            tags: ['migrated', 'url', level],
          })
        }

        console.log(`      ✓ Cloudinary Upload Successful!`)
        console.log(`        Public ID: ${uploadRes.public_id}`)
        console.log(`        Secure URL: ${uploadRes.secure_url}`)
        console.log(`        Dimensions: ${uploadRes.width}x${uploadRes.height} (${uploadRes.bytes} bytes)`)

        // Update image record, preserving legacy references
        const updatedImg = {
          ...img,
          publicId: uploadRes.public_id,
          secureUrl: uploadRes.secure_url,
          imageUrl: uploadRes.secure_url,
          format: uploadRes.format,
          width: uploadRes.width,
          height: uploadRes.height,
          bytes: uploadRes.bytes,
          legacyUrl: img.imageUrl.startsWith('data:') ? '[data-url-purged]' : img.imageUrl,
          updatedAt: new Date().toISOString(),
        }

        updatedImages.push(updatedImg)
        results.newlyMigrated++
        modified = true
      } catch (err) {
        console.error(`      ❌ Migration failed for image #${i + 1} (${img.id}):`, err.message)
        results.failed++
        // Preserve original on failure so nothing is broken
        updatedImages.push(img)
      }
    }

    if (modified) {
      console.log(`  Saving updated ${level} gallery to Firestore...`)
      await docRef.update({
        images: updatedImages,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Cloudinary Migration Runner',
      })
      console.log(`  ✓ Firestore finishLevels/${level} updated successfully.`)
    } else {
      console.log(`  No modifications required for ${level}.`)
    }
  }

  console.log('\n========================================')
  console.log('MIGRATION SUMMARY:')
  console.log(`  Total Images Checked:  ${results.totalChecked}`)
  console.log(`  Already on Cloudinary: ${results.alreadyMigrated}`)
  console.log(`  Newly Migrated:        ${results.newlyMigrated}`)
  console.log(`  Failed:                ${results.failed}`)
  console.log('========================================\n')
}

runMigration().catch((err) => {
  console.error('Migration encountered fatal error:', err)
  process.exit(1)
})
