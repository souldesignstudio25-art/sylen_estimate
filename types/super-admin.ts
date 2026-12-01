import type { ExteriorServiceType, FinishLevel, LeadStatus, ProjectCategory } from './index'

export type SuperAdminRole =
  | 'Super Admin'
  | 'Business Manager'
  | 'Sales Manager'
  | 'Sales Executive'
  | 'Read-only Analyst'

export type SuperAdminPermission =
  | 'overview:read'
  | 'leads:read_all'
  | 'leads:read_assigned'
  | 'leads:write'
  | 'leads:assign'
  | 'leads:remove'
  | 'leads:bulk_remove'
  | 'leads:restore'
  | 'leads:delete'
  | 'customers:read'
  | 'customers:write'
  | 'customers:merge'
  | 'pipeline:read'
  | 'pipeline:move'
  | 'pipeline:configure'
  | 'followups:read'
  | 'followups:write'
  | 'analytics:read'
  | 'automations:read'
  | 'automations:manage'
  | 'automations:dispatch'
  | 'team:read'
  | 'team:manage'
  | 'audit_logs:read'
  | 'integrations:read'
  | 'integrations:manage'
  | 'system_health:read'
  | 'settings:read'
  | 'settings:manage'

export interface SuperAdminUser {
  uid: string
  email: string
  fullName: string
  role: SuperAdminRole
  isActive: boolean
  bootstrapped?: boolean
  createdAt: string
  updatedAt: string
  createdBy?: string
  lastLoginAt?: string
}

export type LeadPriority = 'Hot' | 'Warm' | 'Cold'

export type LeadVerificationStatus = 'pending' | 'verified' | 'rejected'
export type SuperAdminApprovalStatus = 'not_approved' | 'approved'

export interface PipelineStage {
  id: string
  name: string
  slug: string
  order: number
  color: string
  isTerminal: boolean
  terminalType: 'none' | 'won' | 'lost'
  defaultSlaHours: number
  isActive: boolean
  updatedAt: string
  updatedBy?: string
}

export interface CustomerRecord {
  customerId: string
  fullName: string
  normalizedName: string
  primaryPhone: string
  originalMobileNumber?: string
  normalizedPhone: string
  whatsappNumber?: string
  additionalPhones: string[]
  primaryEmail?: string
  normalizedEmail?: string
  additionalEmails: string[]
  country: string
  countryCode: string
  linkedEstimateIds?: string[]
  enquiryCategories?: string[]
  tags: string[]
  totalEnquiries: number
  activeEnquiries: number
  convertedEnquiries: number
  totalEstimatedMin: number
  totalEstimatedMax: number
  verifiedRevenueAmount: number | null
  lastEnquiryAt: string
  firstEnquiryAt: string
  verificationStatus?: LeadVerificationStatus
  verifiedAt?: string
  verifiedByAdminUid?: string
  verifiedByAdminEmail?: string
  verificationNotes?: string
  rejectionReason?: string
  rejectedAt?: string
  rejectedByAdminUid?: string
  rejectedByAdminEmail?: string
  contactAttemptsCount?: number
  lastContactAttemptAt?: string
  superAdminApprovalStatus?: SuperAdminApprovalStatus
  approvedAt?: string
  approvedByAdminUid?: string
  approvedByAdminEmail?: string
  linkedSuperAdminCustomerId?: string
  leadOwnerUid?: string
  leadOwnerName?: string
  crmStatus?: 'active' | 'removed'
  crmRemovedAt?: string
  crmRemovedByUid?: string
  crmRemovedByEmail?: string
  crmRemovalReason?: string
  crmRestoredAt?: string
  crmRestoredByUid?: string
  crmRestoredByEmail?: string
  notes?: string
  duplicateCandidateIds?: string[]
  mergedIntoCustomerId?: string
  isDeleted?: boolean
  deletedAt?: string
  deletedBy?: string
  deletedByUid?: string
  deletedByEmail?: string
  deletionReason?: string
  restoredAt?: string
  restoredBy?: string
  restoredByUid?: string
  restoredByEmail?: string
  needsDeletionReview?: boolean
  lastEnquiryWhileDeletedAt?: string
  lastNewEstimateWhileDeletedId?: string
  createdAt: string
  updatedAt: string
}

export interface LeadManagementRecord {
  estimateId: string
  customerId: string
  pipelineStageId: string
  pipelineStageName: string
  priority: LeadPriority
  assignedToUid?: string
  assignedToName?: string
  assignedToEmail?: string
  nextFollowUpAt?: string
  lastContactedAt?: string
  contactChannel?: 'WhatsApp' | 'Email' | 'Phone' | 'In-Person'
  lostReason?: string
  wonAt?: string
  verifiedContractAmount?: number | null
  revenueVerified?: boolean
  tags: string[]
  source?: string
  slaDueAt?: string
  firstResponseAt?: string
  firstResponseMinutes?: number | null
  isArchived?: boolean
  crmStatus?: 'active' | 'removed'
  removedAt?: string
  removedByUid?: string
  removedByEmail?: string
  removalReason?: string
  previousStageIdBeforeRemoval?: string
  restoredAt?: string
  restoredByUid?: string
  restoredByEmail?: string
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface EnrichedLeadRecord {
  estimateId: string
  fullName: string
  e164PhoneNumber: string
  email?: string
  country: string
  projectCategory: ProjectCategory
  exteriorService?: ExteriorServiceType
  finishLevel?: FinishLevel
  estimatedMinPrice: number
  estimatedMaxPrice: number
  currency: string
  pricingConfigured: boolean
  leadStatus: LeadStatus
  contactStatus: 'Pending' | 'Contacted' | 'Unreachable'
  createdAt: string
  updatedAt: string
  source: string
  adminNotes?: string
  isDeleted?: boolean
  crm: LeadManagementRecord
  customer: CustomerRecord | null
}

export type LeadActivityType =
  | 'note'
  | 'call'
  | 'whatsapp'
  | 'email'
  | 'meeting'
  | 'stage_change'
  | 'assignment'
  | 'task_created'
  | 'task_completed'
  | 'automation'
  | 'customer_linked'

export interface LeadActivityRecord {
  activityId: string
  estimateId: string
  customerId?: string
  type: LeadActivityType
  summary: string
  details?: string
  actorUid: string
  actorName: string
  actorEmail: string
  metadata?: Record<string, unknown>
  createdAt: string
}

export type FollowUpChannel = 'Call' | 'WhatsApp' | 'Email' | 'Meeting' | 'Proposal' | 'Internal'
export type FollowUpPriority = 'High' | 'Medium' | 'Low'
export type FollowUpStatus = 'Pending' | 'Completed' | 'Cancelled'

export interface FollowUpTaskRecord {
  taskId: string
  estimateId: string
  customerId?: string
  customerName: string
  title: string
  description?: string
  channel: FollowUpChannel
  priority: FollowUpPriority
  dueAt: string
  status: FollowUpStatus
  assignedToUid: string
  assignedToName: string
  createdByUid: string
  createdByName: string
  completedAt?: string
  completedByUid?: string
  reminderSentAt?: string
  suppressedByCrmRemoval?: boolean
  createdAt: string
  updatedAt: string
}

export type AutomationEventType =
  | 'customer.lead_group_approved'
  | 'customer.new_enquiry_received'
  | 'crm.lead_removed'
  | 'crm.lead_restored'
  | 'lead.created'
  | 'lead.updated'
  | 'lead.stage_changed'
  | 'lead.assigned'
  | 'lead.converted'
  | 'lead.lost'
  | 'followup.due'
  | 'followup.overdue'
  | 'analytics.daily_digest'
  | 'system.test_ping'

export type AutomationOutboxStatus =
  | 'pending'
  | 'processing'
  | 'delivered'
  | 'failed'
  | 'dead_letter'
  | 'skipped_unconfigured'

export interface AutomationEventRecord {
  eventId: string
  eventType: AutomationEventType
  idempotencyKey: string
  entityType: 'lead' | 'customer' | 'followup' | 'system'
  entityId: string
  payload: Record<string, unknown>
  status: AutomationOutboxStatus
  attempts: number
  maxAttempts: number
  nextRetryAt?: string
  lastHttpStatus?: number
  lastError?: string
  lastAttemptAt?: string
  deliveredAt?: string
  createdAt: string
  updatedAt: string
}

export interface AutomationExecutionRecord {
  executionId: string
  eventId?: string
  eventType: string
  workflowKey?: string
  workflowName: string
  direction: 'outbound' | 'inbound_callback'
  status: 'success' | 'failed'
  httpStatus?: number
  durationMs?: number
  requestSummary?: string
  responseSummary?: string
  error?: string
  createdAt: string
}

export interface AutomationWorkflowSetting {
  key: string
  name: string
  eventType: AutomationEventType
  description: string
  enabled: boolean
  webhookPath: string
  maxRetries: number
  updatedAt: string
  updatedBy?: string
}

export interface SuperAdminSettings {
  businessName: string
  defaultResponseSlaHours: number
  highValueThresholdInr: number
  duplicateDetectionEnabled: boolean
  autoAssignNewLeads: boolean
  defaultAssigneeUid?: string
  n8nEnabled: boolean
  staleLeadDays: number
  updatedAt: string
  updatedBy?: string
}

export interface SuperAdminAuditEntry {
  id: string
  adminUid: string
  adminEmail: string
  actorRole?: SuperAdminRole
  scope: 'super_admin' | 'admin'
  action: string
  collectionName: string
  documentId: string
  ipAddress?: string
  userAgent?: string
  previousData?: Record<string, unknown> | null
  updatedData?: Record<string, unknown> | null
  timestamp: string
}
