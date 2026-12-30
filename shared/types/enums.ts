export type Locale = 'ar' | 'en';

export type TransferStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';

export type FeeDirection = 'FOR_SYSTEM' | 'BY_SYSTEM';

export type FeePartySide = 'SENDER' | 'RECEIVER';

export type SettlementMode = 'CASH' | 'ACCOUNT';

export type AccountEntryType =
  | 'OPENING_BALANCE'
  | 'DIRECT_OBLIGATION'
  | 'DHIMMA_TRANSFER'
  | 'CUSTODY_DEPOSIT';

export type AccountEntryDirection = 'RECEIVABLE' | 'PAYABLE';

export type AccountEntryStatus = 'POSTED' | 'VOIDED';

export type SettlementState = 'UNSETTLED' | 'PARTIALLY_SETTLED' | 'SETTLED';

export type SettlementStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'POSTED'
  | 'REJECTED'
  | 'VOIDED';

export type PaymentDirection = 'RECEIPT' | 'PAYOUT';

export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CHECK' | 'OTHER' | (string & {});

export type PartyType = 'COMPANY' | 'INDIVIDUAL' | (string & {});

export type RateSource = 'MANUAL' | 'API' | 'EXTERNAL' | (string & {});

export type PositionType = 'RECEIVABLE' | 'PAYABLE' | 'SETTLED';

export type SyncEntityType = 'TRANSFER' | 'PAYMENT' | 'SETTLEMENT';

export type SyncMutationStatus = 'APPLIED' | 'ALREADY_APPLIED' | 'CONFLICT' | 'FAILED';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export type RoleName = 'ADMIN' | 'OPERATOR' | (string & {});

export type PermissionCode =
  | 'users:read'
  | 'users:manage'
  | 'audit:read'
  | 'parties:read'
  | 'parties:write'
  | 'parties:create'
  | 'parties:update'
  | 'currencies:read'
  | 'currencies:write'
  | 'currencies:manage'
  | 'rates:sync'
  | 'rates:manual'
  | 'transfers:read'
  | 'transfers:create'
  | 'transfers:cancel'
  | 'payments:read'
  | 'payments:create'
  | 'settlements:read'
  | 'settlements:create'
  | 'settlements:approve'
  | 'ledger:read'
  | 'sync:execute'
  | (string & {});

export type CashCountStatus = 'DRAFT' | 'APPROVED' | 'VOIDED';

export type CashCountVarianceType = 'MATCHED' | 'SURPLUS' | 'SHORTAGE';

export type ExchangeVoucherMode = 'WALK_IN' | 'PARTY_CONVERSION';

export type ExchangeVoucherStatus = 'POSTED' | 'VOIDED';