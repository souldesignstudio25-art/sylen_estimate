import { NextResponse } from 'next/server'
import { authenticateAdminRequest, recordAuditLog } from '@/lib/auth/server'
import { restoreEnquiries, softDeleteEnquiries } from '@/lib/crm/enquiry-deletion'
import { getAdminDb } from '@/lib/firebase/admin'
import { calculateEstimateServer } from '@/lib/pricing/server'
import type {
  EstimateRecord,
  ExteriorProjectType,
  ExteriorScope,
  FinishLevel,
  ProjectType,
  PropertyType,
} from '@/types'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { id } = await params
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const docSnap = await db.collection('estimates').doc(id).get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    return NextResponse.json({ success: true, data: docSnap.data() })
  } catch (error) {
    console.error('Error getting enquiry:', error)
    return NextResponse.json({ success: false, error: 'Failed to retrieve enquiry details.' }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateAdminRequest(request)
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { id } = await params
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const docRef = db.collection('estimates').doc(id)
    const docSnap = await docRef.get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    const previousData = docSnap.data() as EstimateRecord
    const body = await request.json()

    const updates: Partial<EstimateRecord> = {
      updatedAt: new Date().toISOString(),
    }

    if (body.fullName !== undefined) updates.fullName = body.fullName
    if (body.mobileNumber !== undefined) updates.mobileNumber = body.mobileNumber
    if (body.e164PhoneNumber !== undefined) updates.e164PhoneNumber = body.e164PhoneNumber
    if (body.leadStatus !== undefined) updates.leadStatus = body.leadStatus
    if (body.contactStatus !== undefined) updates.contactStatus = body.contactStatus
    if (body.adminNotes !== undefined) updates.adminNotes = body.adminNotes
    if (body.assignedTo !== undefined) updates.assignedTo = body.assignedTo
    if (body.isDeleted !== undefined) {
      if (body.isDeleted) {
        await softDeleteEnquiries(db, {
          estimateIds: [id],
          actorUid: auth.admin!.uid,
          actorEmail: auth.admin!.email,
          reason: typeof body.deletionReason === 'string' ? body.deletionReason : undefined,
          actionName: 'SINGLE_SOFT_DELETE_ENQUIRY',
        })
      } else {
        await restoreEnquiries(db, {
          estimateIds: [id],
          actorUid: auth.admin!.uid,
          actorEmail: auth.admin!.email,
        })
      }
      const refreshedDoc = (await docRef.get()).data()
      return NextResponse.json({ success: true, data: refreshedDoc })
    }

    const newProperty = (body.propertyType || previousData.propertyType) as PropertyType
    const newProject = (body.projectType || previousData.projectType) as ProjectType
    const newFinish = (body.finishLevel || previousData.finishLevel) as FinishLevel
    const newExteriorType = (body.exteriorType !== undefined ? body.exteriorType : previousData.exteriorType) as ExteriorProjectType | undefined
    const newExteriorScope = (body.exteriorScope !== undefined ? body.exteriorScope : previousData.exteriorScope) as ExteriorScope | undefined

    if (body.propertyType !== undefined) updates.propertyType = newProperty
    if (body.projectType !== undefined) updates.projectType = newProject
    if (body.finishLevel !== undefined) updates.finishLevel = newFinish
    if (body.exteriorType !== undefined) updates.exteriorType = newExteriorType
    if (body.exteriorScope !== undefined) updates.exteriorScope = newExteriorScope

    // If recalculateRequested is true or specifications changed
    if (body.recalculateEstimate) {
      const recalculated = await calculateEstimateServer({
        projectCategory: previousData.projectCategory || 'interior',
        spaceSelectionMode: previousData.spaceSelectionMode || 'standard',
        propertyType: newProperty,
        selectedSpaces: previousData.selectedSpaces,
        projectType: newProject,
        exteriorType: newExteriorType,
        exteriorScope: newExteriorScope,
        finishLevel: newFinish,
      })
      if (recalculated.pricingConfigured) {
        updates.estimatedMinPrice = recalculated.minPrice
        updates.estimatedMaxPrice = recalculated.maxPrice
        updates.pricingConfigured = true
      }
    }

    await docRef.update(updates)

    // Audit Log
    await recordAuditLog({
      adminUid: auth.admin!.uid,
      adminEmail: auth.admin!.email,
      action: 'UPDATE_ENQUIRY',
      collectionName: 'estimates',
      documentId: id,
      previousData: {
        leadStatus: previousData.leadStatus,
        propertyType: previousData.propertyType,
        estimatedMinPrice: previousData.estimatedMinPrice,
        estimatedMaxPrice: previousData.estimatedMaxPrice,
      },
      updatedData: updates,
    })

    const updatedDoc = (await docRef.get()).data()
    return NextResponse.json({ success: true, data: updatedDoc })
  } catch (error) {
    console.error('Error updating enquiry:', error)
    return NextResponse.json({ success: false, error: 'Failed to update enquiry.' }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateAdminRequest(request, ['Super Admin', 'Admin'])
  if (!auth.authenticated) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const { id } = await params
  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const docRef = db.collection('estimates').doc(id)
    const docSnap = await docRef.get()
    if (!docSnap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 })
    }

    await softDeleteEnquiries(db, {
      estimateIds: [id],
      actorUid: auth.admin!.uid,
      actorEmail: auth.admin!.email,
      actionName: 'SOFT_DELETE_ENQUIRY',
    })

    return NextResponse.json({ success: true, message: 'Enquiry soft-deleted safely.' })
  } catch (error) {
    console.error('Error deleting enquiry:', error)
    return NextResponse.json({ success: false, error: 'Failed to delete enquiry.' }, { status: 500 })
  }
}
