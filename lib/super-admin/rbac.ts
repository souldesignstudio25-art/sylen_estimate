import type { SuperAdminPermission, SuperAdminRole } from '@/types/super-admin'

export const SUPER_ADMIN_ROLES: SuperAdminRole[] = [
  'Super Admin',
  'Business Manager',
  'Sales Manager',
  'Sales Executive',
  'Read-only Analyst',
]

const ROLE_PERMISSIONS: Record<SuperAdminRole, readonly SuperAdminPermission[]> = {
  'Super Admin': [
    'overview:read',
    'leads:read_all',
    'leads:read_assigned',
    'leads:write',
    'leads:assign',
    'leads:remove',
    'leads:bulk_remove',
    'leads:restore',
    'leads:delete',
    'customers:read',
    'customers:write',
    'customers:merge',
    'pipeline:read',
    'pipeline:move',
    'pipeline:configure',
    'followups:read',
    'followups:write',
    'analytics:read',
    'automations:read',
    'automations:manage',
    'automations:dispatch',
    'team:read',
    'team:manage',
    'audit_logs:read',
    'integrations:read',
    'integrations:manage',
    'system_health:read',
    'settings:read',
    'settings:manage',
  ],
  'Business Manager': [
    'overview:read',
    'leads:read_all',
    'leads:read_assigned',
    'leads:write',
    'leads:assign',
    'leads:remove',
    'leads:bulk_remove',
    'leads:restore',
    'customers:read',
    'customers:write',
    'customers:merge',
    'pipeline:read',
    'pipeline:move',
    'pipeline:configure',
    'followups:read',
    'followups:write',
    'analytics:read',
    'automations:read',
    'automations:dispatch',
    'team:read',
    'audit_logs:read',
    'integrations:read',
    'system_health:read',
    'settings:read',
  ],
  'Sales Manager': [
    'overview:read',
    'leads:read_all',
    'leads:read_assigned',
    'leads:write',
    'leads:assign',
    'leads:remove',
    'leads:bulk_remove',
    'leads:restore',
    'customers:read',
    'customers:write',
    'customers:merge',
    'pipeline:read',
    'pipeline:move',
    'followups:read',
    'followups:write',
    'analytics:read',
    'team:read',
  ],
  'Sales Executive': [
    'overview:read',
    'leads:read_assigned',
    'leads:write',
    'leads:remove',
    'customers:read',
    'customers:write',
    'pipeline:read',
    'pipeline:move',
    'followups:read',
    'followups:write',
  ],
  'Read-only Analyst': [
    'overview:read',
    'leads:read_all',
    'leads:read_assigned',
    'customers:read',
    'pipeline:read',
    'followups:read',
    'analytics:read',
  ],
}

export function isValidSuperAdminRole(value: unknown): value is SuperAdminRole {
  return typeof value === 'string' && (SUPER_ADMIN_ROLES as readonly string[]).includes(value)
}

export function hasSuperAdminPermission(
  role: SuperAdminRole | undefined | null,
  permission: SuperAdminPermission
): boolean {
  if (!role || !isValidSuperAdminRole(role)) return false
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function getRolePermissions(role: SuperAdminRole): readonly SuperAdminPermission[] {
  return ROLE_PERMISSIONS[role] || []
}

export function getRoleBadgeTone(role: SuperAdminRole): string {
  switch (role) {
    case 'Super Admin':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    case 'Business Manager':
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
    case 'Sales Manager':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    case 'Sales Executive':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30'
    case 'Read-only Analyst':
      return 'bg-slate-500/15 text-slate-300 border-slate-500/30'
  }
}
