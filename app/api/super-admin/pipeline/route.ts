import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  authenticateSuperAdminRequest,
  recordSuperAdminAuditLog,
} from '@/lib/super-admin/auth-server'
import { ensurePipelineStages, loadEnrichedLeads } from '@/lib/super-admin/crm-server'
import { hasSuperAdminPermission } from '@/lib/super-admin/rbac'
import { getAdminDb } from '@/lib/firebase/admin'
import type { PipelineStage } from '@/types/super-admin'

export const dynamic = 'force-dynamic'

const stageUpdateSchema = z.object({
  stages: z
    .array(
      z.object({
        id: z.string().min(2).max(60),
        name: z.string().trim().min(2).max(80),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        order: z.number().int().min(1).max(50),
        defaultSlaHours: z.number().int().min(0).max(720).optional(),
        isActive: z.boolean().optional(),
      })
    )
    .min(2)
    .max(15),
})

export async function GET(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'pipeline:read')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  try {
    const { leads, stages } = await loadEnrichedLeads(db)
    const canReadAll = hasSuperAdminPermission(auth.user.role, 'leads:read_all')
    const visibleLeads = canReadAll
      ? leads
      : leads.filter((l) => l.crm.assignedToUid === auth.user!.uid)

    return NextResponse.json({
      success: true,
      data: {
        stages,
        leads: visibleLeads,
      },
    })
  } catch (error) {
    console.error('Error fetching pipeline board:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to load pipeline board.' },
      { status: 500 }
    )
  }
}

export async function PUT(request: Request) {
  const auth = await authenticateSuperAdminRequest(request, 'pipeline:configure')
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 })
  }

  const db = getAdminDb()
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database is not initialized.' }, { status: 503 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const parsed = stageUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    )
  }

  try {
    const existingStages = await ensurePipelineStages(db)
    const existingMap = new Map(existingStages.map((s) => [s.id, s]))
    const now = new Date().toISOString()

    const batch = db.batch()
    const updatedStages: PipelineStage[] = []

    for (const item of parsed.data.stages) {
      const prev = existingMap.get(item.id)
      const stageRecord: PipelineStage = {
        id: item.id,
        slug: prev?.slug || item.id,
        name: item.name,
        order: item.order,
        color: item.color || prev?.color || '#64748b',
        isTerminal: prev?.isTerminal ?? (item.id === 'converted' || item.id === 'lost'),
        terminalType:
          prev?.terminalType ??
          (item.id === 'converted' ? 'won' : item.id === 'lost' ? 'lost' : 'none'),
        defaultSlaHours: item.defaultSlaHours ?? prev?.defaultSlaHours ?? 24,
        isActive: item.isActive ?? true,
        updatedAt: now,
        updatedBy: auth.user.email,
      }
      batch.set(db.collection('pipelineStages').doc(item.id), stageRecord)
      updatedStages.push(stageRecord)
    }

    await batch.commit()

    await recordSuperAdminAuditLog({
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: 'SUPER_ADMIN_UPDATE_PIPELINE_STAGES',
      collectionName: 'pipelineStages',
      documentId: 'configuration',
      updatedData: { stageCount: updatedStages.length },
      request,
    })

    return NextResponse.json({
      success: true,
      data: updatedStages.sort((a, b) => a.order - b.order),
    })
  } catch (error) {
    console.error('Error updating pipeline stages:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update pipeline configuration.' },
      { status: 500 }
    )
  }
}
