import type {
  PartyType,
  PaymentDirection,
  PaymentMethod,
  PermissionCode,
  PositionType,
  RateSource,
  RoleName,
  SettlementState,
  SettlementStatus,
  SyncEntityType,
  SyncMutationStatus,
  AccountEntryDirection,
  AccountEntryStatus,
  AccountEntryType,
  CashCountStatus,
  ExchangeVoucherMode,
  ExchangeVoucherStatus,
  CashCountVarianceType,
  FeeDirection,
  FeePartySide,
  SettlementMode,
  TransferStatus,
} from './enums';

export interface RolePermissionEntry {
  permission?: { id?: string; code: PermissionCode; description?: string | null };
  code?: PermissionCode;
}

export interface Role {
  id: string;
  name: RoleName;
  description?: string | null;
  permissions?: RolePermissionEntry[] | PermissionCode[];
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  isActive: boolean;
  roleId?: string;
  role?: { id: string; name: RoleName };
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName?: string;
  phone?: string | null;
  roleName: RoleName;
  permissions: PermissionCode[];
}

export interface AuditLog {
  id: string;
  actorId?: string | null;
  actor?: { id: string; fullName: string; email: string } | null;
  entityType: string;
  entityId: string;
  action: string;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface CurrencyRef {
  id: string;
  code: string;
  name?: string;
  symbol: string;
  isBase?: boolean;
  decimalPlaces?: number;
  isActive?: boolean;
}

export interface ExchangeRate {
  id: string;
  baseCurrencyId?: string;
  quoteCurrencyId: string;
  quoteCurrency?: CurrencyRef;
  rate: string;
  source: RateSource;
  effectiveAt?: string;
  createdAt: string;
}

export interface Currency extends CurrencyRef {
  name: string;
  decimalPlaces: number;
  isActive: boolean;
  isBase: boolean;
  latestRate?: ExchangeRate | null;
  buyRate?: string | null;
  sellRate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PartyRef {
  id: string;
  code: string;
  name: string;
  type?: PartyType;
}

export interface PartyBalanceSnapshot {
  currencyId: string;
  currencyCode: string;
  currencySymbol: string;
  netBalance: string;
  position?: PositionType;
}

export interface Party extends PartyRef {
  type: PartyType;
  phone?: string | null;
  nationalId?: string | null;
  address?: string | null;
  notes?: string | null;
  isActive: boolean;
  balances?: PartyBalanceSnapshot[];
  createdAt?: string;
  updatedAt?: string;
}

export interface TransferSettlementSummary {
  isSettled: boolean;
  settlementState: SettlementState;
  senderTotalDue: string;
  senderSettled: string;
  senderPending: string;
  senderRemainingToSettle: string;
  receiverTotalDue: string;
  receiverSettled: string;
  receiverPending: string;
  receiverRemainingToSettle: string;
}

export interface TransferAllocationSummary {
  senderTotalDue: string;
  receivedFromSender: string;
  remainingFromSender: string;
  receiverTotalDue: string;
  paidToReceiver: string;
  remainingToReceiver: string;
}

export interface TransferStatusHistoryEntry {
  id: string;
  fromStatus: TransferStatus | null;
  toStatus: TransferStatus;
  reason?: string | null;
  changedAt: string;
  changedBy?: { id: string; fullName: string } | null;
}

export interface TransferPaymentAllocation {
  id: string;
  paymentId: string;
  transferId: string;
  allocatedAmount: string;
  payment: {
    id: string;
    referenceNo: string;
    direction: PaymentDirection;
    method: PaymentMethod;
    paidAt: string;
  };
}

export interface Transfer {
  id: string;
  referenceNo: string;
  senderPartyId: string;
  receiverPartyId: string;
  senderPersonPartyId?: string | null;
  receiverPersonPartyId?: string | null;
  senderSettlementMode?: SettlementMode;
  receiverSettlementMode?: SettlementMode;
  senderFullName?: string | null;
  senderPhone?: string | null;
  senderNationalId?: string | null;
  receiverFullName?: string | null;
  receiverPhone?: string | null;
  receiverNationalId?: string | null;
  currencyId: string;
  amount: string;
  receiverCurrencyId?: string;
  receiverAmount?: string;
  payoutExchangeRate?: string;
  feeAmount: string;
  feeCurrencyId?: string;
  feeDirection?: FeeDirection;
  feePartySide?: FeePartySide;
  feeAppliedRateToBase?: string;
  feeBaseEquivalentAmount?: string;
  senderFeeAmount?: string;
  senderFeeCurrencyId?: string;
  senderFeeDirection?: FeeDirection;
  senderFeeAppliedRateToBase?: string;
  senderFeeBaseEquivalentAmount?: string;
  senderFeeCurrency?: CurrencyRef;
  receiverFeeAmount?: string;
  receiverFeeCurrencyId?: string;
  receiverFeeDirection?: FeeDirection;
  receiverFeeAppliedRateToBase?: string;
  receiverFeeBaseEquivalentAmount?: string;
  receiverFeeCurrency?: CurrencyRef;
  exchangeRateId?: string | null;
  appliedRateToBase: string;
  baseEquivalentAmount: string;
  status: TransferStatus;
  recordedAt: string;
  notes?: string | null;
  createdById: string;
  senderParty: PartyRef;
  receiverParty: PartyRef;
  senderPersonParty?: (PartyRef & { type?: PartyType }) | null;
  receiverPersonParty?: (PartyRef & { type?: PartyType }) | null;
  currency: CurrencyRef;
  receiverCurrency?: CurrencyRef;
  feeCurrency?: CurrencyRef;
  createdBy?: { id: string; fullName: string; email?: string };
  isSettled?: boolean;
  settlementSummary?: TransferSettlementSummary;
  allocationSummary?: TransferAllocationSummary;
  statusHistory?: TransferStatusHistoryEntry[];
  paymentAllocations?: TransferPaymentAllocation[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentAllocationDetail {
  id: string;
  paymentId?: string;
  transferId: string;
  allocatedAmount: string;
  transfer: {
    id: string;
    referenceNo: string;
    senderFullName?: string | null;
    receiverFullName?: string | null;
    amount?: string;
    feeAmount?: string;
    status: TransferStatus;
  };
}

export interface Payment {
  id: string;
  referenceNo: string;
  partyId: string;
  currencyId: string;
  direction: PaymentDirection;
  method: PaymentMethod;
  amount: string;
  appliedRateToBase: string;
  paidAt: string;
  notes?: string | null;
  createdById: string;
  party: PartyRef;
  currency: CurrencyRef;
  receiverCurrency?: CurrencyRef;
  feeCurrency?: CurrencyRef;
  createdBy?: { id: string; fullName: string; email?: string };
  allocations?: PaymentAllocationDetail[];
  _count?: { allocations: number };
  createdAt?: string;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  cancelledBy?: { id: string; fullName: string } | null;
}

export interface SettlementItem {
  id: string;
  settlementId?: string;
  transferId?: string | null;
  paymentId?: string | null;
  settledAmount: string;
  transfer?: {
    id: string;
    referenceNo: string;
    senderFullName?: string | null;
    receiverFullName?: string | null;
    amount: string;
    feeAmount?: string;
    status: TransferStatus;
  } | null;
  payment?: {
    id: string;
    referenceNo: string;
    amount: string;
    direction: PaymentDirection;
    method?: PaymentMethod;
  } | null;
}

export interface Settlement {
  id: string;
  referenceNo: string;
  partyId: string;
  currencyId: string;
  totalAmount: string;
  status: SettlementStatus;
  submittedAt?: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  settledAt: string;
  notes?: string | null;
  createdById: string;
  party: PartyRef;
  currency: CurrencyRef;
  receiverCurrency?: CurrencyRef;
  feeCurrency?: CurrencyRef;
  createdBy?: { id: string; fullName: string; email?: string };
  reviewedBy?: { id: string; fullName: string; email?: string } | null;
  items?: SettlementItem[];
  _count?: { items: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface BalanceItem {
  partyId: string;
  partyCode: string;
  partyName: string;
  partyType: PartyType;
  currencyId: string;
  currencyCode: string;
  currencySymbol: string;
  netBalance: string;
  position: PositionType;
}

export interface BalanceCurrencyTotal {
  currencyId: string;
  currencyCode: string;
  currencySymbol: string;
  totalReceivables: string;
  totalPayables: string;
  netPosition: string;
}

export interface BalancesResponse {
  items: BalanceItem[];
  totalsByCurrency: BalanceCurrencyTotal[];
}

export interface DailyReport {
  from: string;
  to: string;
  currencies: Array<{
    currencyId: string;
    currencyCode: string;
    decimalPlaces: number;
    opening: string;
    receipts: string;
    payouts: string;
    exchangeIn: string;
    exchangeOut: string;
    reversals: string;
    countDifference: string;
    other: string;
    closing: string;
  }>;
  counts: Array<{
    id: string;
    referenceNo: string;
    status: CashCountStatus;
    countedAt: string;
    createdBy: string;
    items: Array<{
      currencyCode: string;
      decimalPlaces: number;
      expected: string;
      actual: string;
      variance: string;
    }>;
  }>;
}

export type StatementEntryType =
  | 'TRANSFER_SENT'
  | 'TRANSFER_RECEIVED'
  | 'TRANSFER_FEE_FOR_SYSTEM'
  | 'TRANSFER_FEE_BY_SYSTEM'
  | 'PAYMENT_RECEIPT'
  | 'PAYMENT_PAYOUT'
  | 'OPENING_BALANCE'
  | 'DIRECT_DEBIT'
  | 'DIRECT_CREDIT'
  | 'CURRENCY_CONVERSION'
  | 'DHIMMA_TRANSFER_OUT'
  | 'DHIMMA_TRANSFER_IN'
  | 'CUSTODY_DEPOSIT_OUT'
  | 'CUSTODY_DEPOSIT_IN';

export interface PartyStatementEntry {
  id: string;
  date: string;
  type: StatementEntryType;
  referenceNo: string;
  counterpartyName: string | null;
  senderPersonPartyId?: string | null;
  receiverPersonPartyId?: string | null;
  senderSettlementMode?: SettlementMode;
  receiverSettlementMode?: SettlementMode;
  senderFullName?: string | null;
  senderPhone?: string | null;
  senderNationalId?: string | null;
  receiverFullName?: string | null;
  receiverPhone?: string | null;
  receiverNationalId?: string | null;
  status: string;
  debit: string;
  credit: string;
  runningBalance: string;
  notes: string | null;
  /** Set on CURRENCY_CONVERSION entries; referenceNo is then the voucher number */
  conversion?: {
    fromCurrencyCode: string;
    fromAmount: string;
    fromDecimals: number;
    toCurrencyCode: string;
    toAmount: string;
    toDecimals: number;
    rate: string;
  } | null;
}

export interface PartyStatement {
  party: PartyRef & { type: PartyType };
  currency: CurrencyRef & { name: string };
  period: { from: string | null; to: string | null };
  openingBalance: string;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  position: PositionType;
  entryCount: number;
  entries: PartyStatementEntry[];
}

export interface FinancialSummaryCurrency {
  currency: CurrencyRef & { name: string; isBase: boolean };
  transfers: {
    count: number;
    openCount: number;
    volume: string;
    totalFees: string;
    feesForSystem?: string;
    feesBySystem?: string;
    netFees?: string;
  };
  payments: {
    receiptCount: number;
    receiptVolume: string;
    payoutCount: number;
    payoutVolume: string;
  };
  balances: {
    totalReceivables: string;
    totalPayables: string;
    netPosition: string;
  };
}

export interface FinancialSummary {
  period: { from: string | null; to: string | null };
  byCurrency: FinancialSummaryCurrency[];
}

export interface SyncDevice {
  id: string;
  userId: string;
  deviceKey: string;
  deviceName?: string | null;
  platform?: string | null;
  lastSyncedAt?: string | null;
  createdAt: string;
  user?: { id: string; fullName: string; email: string };
  _count?: { syncLogs: number };
}

export interface SyncMutationResult {
  clientMutationId: string;
  entityType: SyncEntityType;
  status: SyncMutationStatus;
  entityId: string | null;
  referenceNo?: string | null;
  error?: string | null;
}

export interface SyncPushResponse {
  deviceId: string;
  syncedAt: string;
  summary: {
    total: number;
    appliedCount: number;
    alreadyAppliedCount: number;
    failedCount: number;
  };
  results: SyncMutationResult[];
}

export interface SyncPullResponse {
  serverTime: string;
  isFullSync: boolean;
  changes: {
    currencies: Currency[];
    latestRates: ExchangeRate[];
    parties: Party[];
    transfers: Transfer[];
    payments: Payment[];
    settlements: Settlement[];
    balances: Array<{
      partyId: string;
      currencyId: string;
      currencyCode: string;
      netBalance: string;
    }>;
  };
}

export interface HealthStatus {
  status?: string;
  database: string;
  [key: string]: unknown;
}
export interface DhimamBalanceItem {
  partyId: string;
  partyCode: string;
  partyName: string;
  partyType: PartyType;
  currencyId: string;
  currencyCode: string;
  currencySymbol: string;
  decimalPlaces: number;
  netBalance: string;
  position: PositionType;
  unclaimedHeld: string;
  unclaimedCount: number;
  ownBalance: string;
  ownPosition: PositionType;
}

export interface DhimamCurrencyTotals {
  currencyId: string;
  currencyCode: string;
  currencySymbol: string;
  decimalPlaces: number;
  officesReceivables: string;
  officesPayables: string;
  officesNet: string;
  peopleReceivables: string;
  peoplePayables: string;
  peopleNet: string;
  totalUnclaimedHeld: string;
  totalUnclaimedCount: number;
}

export interface DhimamOverviewResponse {
  items: DhimamBalanceItem[];
  totalsByCurrency: DhimamCurrencyTotals[];
}

export interface UnclaimedTransferItem {
  id: string;
  referenceNo: string;
  recordedAt: string;
  status: TransferStatus;
  senderParty: PartyRef;
  receiverParty: PartyRef;
  senderPersonParty?: PartyRef | null;
  receiverPersonParty?: PartyRef | null;
  senderFullName?: string | null;
  senderPhone?: string | null;
  senderNationalId?: string | null;
  receiverFullName?: string | null;
  receiverPhone?: string | null;
  receiverNationalId?: string | null;
  currency: CurrencyRef & { decimalPlaces?: number };
  amount: string;
  receiverTotalDue: string;
  paidCash: string;
  depositedToAccount: string;
  remainingUnclaimed: string;
  notes?: string | null;
}

export interface AccountEntry {
  id: string;
  referenceNo: string;
  entryType: AccountEntryType;
  direction: AccountEntryDirection;
  status: AccountEntryStatus;
  partyId: string;
  counterpartyId?: string | null;
  transferId?: string | null;
  currencyId: string;
  amount: string;
  receiverCurrencyId?: string;
  receiverAmount?: string;
  payoutExchangeRate?: string;
  appliedRateToBase: string;
  baseEquivalentAmount: string;
  dueDate?: string | null;
  recordedAt: string;
  notes?: string | null;
  voidReason?: string | null;
  party: PartyRef & { type?: PartyType };
  counterparty?: (PartyRef & { type?: PartyType }) | null;
  currency: CurrencyRef & { decimalPlaces?: number };
  transfer?: {
    id: string;
    referenceNo: string;
    senderFullName?: string | null;
    receiverFullName?: string | null;
  } | null;
  createdBy?: { id: string; fullName: string } | null;
  voidedBy?: { id: string; fullName: string } | null;
  voidedAt?: string | null;
}

export interface RateSyncPreviewItem {
  quoteCurrencyId: string;
  code: string;
  name: string;
  symbol: string;
  decimalPlaces: number;
  currentRate: string | null;
  currentSource: RateSource | null;
  currentEffectiveAt: string | null;
  fetchedRate: string | null;
  delta: string | null;
  percentChange: string | null;
  availableInApi: boolean;
}

export interface RateSyncPreviewResponse {
  baseCurrency: {
    id: string;
    code: string;
    name: string;
    symbol: string;
  };
  fetchedAt: string;
  skippedCodes: string[];
  items: RateSyncPreviewItem[];
}

export interface ApplyRateSyncItem {
  quoteCurrencyId: string;
  rate: number;
  fetchedRate?: number;
  source?: RateSource;
}

export interface ApplyRateSyncResponse {
  baseCurrency: string;
  updatedCount: number;
  rates: ExchangeRate[];
}

export interface CashCountPreviewItem {
  currencyId: string;
  currencyCode: string;
  currencyName: string;
  currencySymbol: string;
  decimalPlaces: number;
  openingBaseline: string;
  cashReceipts: string;
  cashPayouts: string;
  expectedAmount: string;
}

export interface CashCountPreviewResponse {
  asOf: string;
  baselineCount: {
    id: string;
    referenceNo: string;
    countedAt: string;
  } | null;
  items: CashCountPreviewItem[];
}

export interface CashCountItem {
  id: string;
  cashCountId: string;
  currencyId: string;
  openingBaseline: string;
  cashReceipts: string;
  cashPayouts: string;
  expectedAmount: string;
  actualAmount: string;
  varianceAmount: string;
  varianceType: CashCountVarianceType;
  notes?: string | null;
  currency: CurrencyRef & { name?: string; decimalPlaces?: number };
}

export interface CashCount {
  id: string;
  referenceNo: string;
  status: CashCountStatus;
  countedAt: string;
  baselineCountId?: string | null;
  baselineCount?: { id: string; referenceNo: string; countedAt: string } | null;
  notes?: string | null;
  voidReason?: string | null;
  createdBy?: { id: string; fullName: string } | null;
  approvedBy?: { id: string; fullName: string } | null;
  approvedAt?: string | null;
  voidedBy?: { id: string; fullName: string } | null;
  voidedAt?: string | null;
  items: CashCountItem[];
}

export interface ExchangeVoucherQuote {
  fromCurrencyId: string;
  fromCurrencyCode: string;
  toCurrencyId: string;
  toCurrencyCode: string;
  fromAmount: string;
  systemRate: string;
  appliedRate: string;
  systemToAmount: string;
  toAmount: string;
  rateSource: RateSource;
}

export interface ExchangeVoucher {
  id: string;
  referenceNo: string;
  mode: ExchangeVoucherMode;
  status: ExchangeVoucherStatus;
  partyId?: string | null;
  customerName?: string | null;
  fromCurrencyId: string;
  fromAmount: string;
  toCurrencyId: string;
  toAmount: string;
  appliedRate: string;
  rateSource: RateSource;
  affectsCashVault: boolean;
  notes?: string | null;
  voidReason?: string | null;
  createdAt: string;
  party?: { id: string; code: string; name: string; type: string } | null;
  fromCurrency: CurrencyRef & { name?: string; decimalPlaces?: number };
  toCurrency: CurrencyRef & { name?: string; decimalPlaces?: number };
  createdBy?: { id: string; fullName: string } | null;
  voidedBy?: { id: string; fullName: string } | null;
}