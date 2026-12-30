import type {
  AuthenticatedUser,
  PermissionCode,
  SettlementStatus,
  TransferStatus,
} from '../types';

const PERMISSION_ALIASES: Record<string, PermissionCode[]> = {
  'parties:create': ['parties:create', 'parties:write'],
  'parties:update': ['parties:update', 'parties:write'],
  'parties:write': ['parties:write', 'parties:create', 'parties:update'],
  'currencies:manage': ['currencies:manage', 'currencies:write'],
  'rates:sync': ['rates:sync', 'currencies:write'],
  'rates:manual': ['rates:manual', 'currencies:write'],
  'currencies:write': ['currencies:write', 'currencies:manage'],
  'users:read': ['users:read', 'users:manage'],
};

export function hasPermission(
  user: AuthenticatedUser | null | undefined,
  permission: PermissionCode,
): boolean {
  if (!user) return false;
  const accepted = PERMISSION_ALIASES[permission] ?? [permission];
  return accepted.some((code) => user.permissions.includes(code));
}

export function hasAnyPermission(
  user: AuthenticatedUser | null | undefined,
  permissions: PermissionCode[],
): boolean {
  if (!user) return false;
  return permissions.some((p) => hasPermission(user, p));
}

export function canCancelTransfer(
  status: TransferStatus,
  user: AuthenticatedUser | null | undefined,
): boolean {
  return status === 'PENDING' && hasPermission(user, 'transfers:cancel');
}

export function canSubmitSettlement(
  status: SettlementStatus,
  user: AuthenticatedUser | null | undefined,
): boolean {
  return status === 'DRAFT' && hasPermission(user, 'settlements:create');
}

export function canApproveOrRejectSettlement(
  status: SettlementStatus,
  user: AuthenticatedUser | null | undefined,
): boolean {
  return status === 'PENDING_APPROVAL' && hasPermission(user, 'settlements:approve');
}

export function canVoidSettlement(
  status: SettlementStatus,
  user: AuthenticatedUser | null | undefined,
): boolean {
  if (status === 'VOIDED' || status === 'REJECTED') return false;
  if (status === 'POSTED') return hasPermission(user, 'settlements:approve');
  return hasPermission(user, 'settlements:create');
}