import type {
  AuthenticatedUser,
  PermissionCode,
  SettlementStatus,
  TransferStatus,
} from '../types';

export function hasPermission(
  user: AuthenticatedUser | null | undefined,
  permission: PermissionCode,
): boolean {
  if (!user) return false;
  return user.permissions.includes(permission);
}

export function hasAnyPermission(
  user: AuthenticatedUser | null | undefined,
  permissions: PermissionCode[],
): boolean {
  if (!user) return false;
  return permissions.some((p) => user.permissions.includes(p));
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