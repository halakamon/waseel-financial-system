import type {
  AuditLog,
  AuthenticatedUser,
  BalancesResponse,
  Currency,
  ExchangeRate,
  FinancialSummary,
  HealthStatus,
  PaginatedResult,
  PaginationQuery,
  Party,
  PartyStatement,
  PartyType,
  Payment,
  PaymentDirection,
  PaymentMethod,
  Role,
  Settlement,
  SettlementStatus,
  SyncDevice,
  SyncEntityType,
  SyncPullResponse,
  SyncPushResponse,
  TokenPair,
  AccountEntry,
  CashCount,
  CashCountPreviewResponse,
  CashCountStatus,
  DailyReport,
  ExchangeVoucher,
  ExchangeVoucherMode,
  ExchangeVoucherQuote,
  ExchangeVoucherStatus,
  RateSource,
  ApplyRateSyncItem,
  ApplyRateSyncResponse,
  RateSyncPreviewResponse,
  AccountEntryDirection,
  AccountEntryStatus,
  AccountEntryType,
  DhimamOverviewResponse,
  FeeDirection,
  FeePartySide,
  SettlementMode,
  Transfer,
  UnclaimedTransferItem,
  TransferStatus,
  User,
} from '../types';
import { createHttpClient, type ApiClientConfig } from './client';

export interface ListUsersQuery {
  search?: string;
  isActive?: boolean;
}

export interface ListAuditLogsQuery extends PaginationQuery {
  entityType?: string;
  action?: string;
}

export interface ListPartiesQuery extends PaginationQuery {
  search?: string;
  type?: PartyType;
  isActive?: boolean;
}

export interface ListRateHistoryQuery extends PaginationQuery {
  quoteCurrencyId?: string;
  source?: string;
}

export interface ListTransfersQuery extends PaginationQuery {
  partyId?: string;
  senderPartyId?: string;
  receiverPartyId?: string;
  currencyId?: string;
  status?: TransferStatus;
  isSettled?: boolean;
  search?: string;
  from?: string;
  to?: string;
}

export interface ListPaymentsQuery extends PaginationQuery {
  partyId?: string;
  currencyId?: string;
  direction?: PaymentDirection;
  method?: PaymentMethod;
  search?: string;
  from?: string;
  to?: string;
}

export interface ListSettlementsQuery extends PaginationQuery {
  partyId?: string;
  currencyId?: string;
  status?: SettlementStatus;
  search?: string;
  from?: string;
  to?: string;
}

export interface BalancesQuery {
  partyId?: string;
  currencyId?: string;
  search?: string;
  nonZeroOnly?: boolean;
}

export interface SummaryQuery {
  currencyId?: string;
  from?: string;
  to?: string;
}

export interface StatementQuery {
  currencyId: string;
  from?: string;
  to?: string;
}

export function createWaseelApi(config: ApiClientConfig) {
  const http = createHttpClient(config);

  return {
    http,

    health: {
      check: () => http.request<HealthStatus>('/health', { auth: false }),
    },

    auth: {
      login: (body: { email: string; password: string }) =>
        http.request<TokenPair & { user?: AuthenticatedUser }>('/auth/login', {
          method: 'POST',
          body,
          auth: false,
        }),
      refresh: (refreshToken: string) =>
        http.request<TokenPair>('/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
          auth: false,
        }),
      me: () => http.request<AuthenticatedUser>('/auth/me'),
      logout: (refreshToken: string) =>
        http.request<{ loggedOut: boolean }>('/auth/logout', {
          method: 'POST',
          body: { refreshToken },
        }),
    },

    users: {
      list: (query?: ListUsersQuery) =>
        http.request<User[]>('/users', { query: query ? { ...query } : undefined }),
      listRoles: () => http.request<Role[]>('/users/roles'),
      create: (body: {
        fullName: string;
        email: string;
        phone?: string;
        password: string;
        roleId: string;
      }) => http.request<User>('/users', { method: 'POST', body }),
      update: (
        id: string,
        body: {
          fullName?: string;
          phone?: string;
          roleId?: string;
          isActive?: boolean;
          password?: string;
        },
      ) => http.request<User>(`/users/${id}`, { method: 'PATCH', body }),
    },

    auditLogs: {
      list: (query?: ListAuditLogsQuery) =>
        http.request<PaginatedResult<AuditLog>>('/audit-logs', {
          query: query ? { ...query } : undefined,
        }),
    },

    parties: {
      list: (query?: ListPartiesQuery) =>
        http.request<PaginatedResult<Party>>('/parties', {
          query: query ? { ...query } : undefined,
        }),
      getById: (id: string) => http.request<Party>(`/parties/${id}`),
      create: (body: {
        name: string;
        type: PartyType;
        phone?: string;
        nationalId?: string;
        address?: string;
        notes?: string;
      }) => http.request<Party>('/parties', { method: 'POST', body }),
      update: (
        id: string,
        body: {
          name?: string;
          type?: PartyType;
          phone?: string;
          nationalId?: string;
          address?: string;
          notes?: string;
          isActive?: boolean;
        },
      ) => http.request<Party>(`/parties/${id}`, { method: 'PATCH', body }),
    },

    currencies: {
      list: (onlyActive?: boolean) =>
        http.request<Currency[]>('/currencies', { query: { onlyActive } }),
      create: (body: { code: string; name: string; symbol: string; decimalPlaces?: number }) =>
        http.request<Currency>('/currencies', { method: 'POST', body }),
      update: (
        id: string,
        body: {
          name?: string;
          symbol?: string;
          decimalPlaces?: number;
          isActive?: boolean;
          buyRate?: number | null;
          sellRate?: number | null;
        },
      ) => http.request<Currency>(`/currencies/${id}`, { method: 'PATCH', body }),
      previewSyncRates: () =>
        http.request<RateSyncPreviewResponse>('/currencies/rates/sync/preview', {
          method: 'POST',
        }),
      applySyncRates: (items: ApplyRateSyncItem[]) =>
        http.request<ApplyRateSyncResponse>('/currencies/rates/sync/apply', {
          method: 'POST',
          body: { items },
        }),
      syncRates: () =>
        http.request<Record<string, unknown>>('/currencies/rates/sync', { method: 'POST' }),
      recordManualRate: (body: { quoteCurrencyId: string; rate: number }) =>
        http.request<ExchangeRate>('/currencies/rates/manual', { method: 'POST', body }),
      getLatestRates: () => http.request<ExchangeRate[]>('/currencies/rates/latest'),
      getRateHistory: (query?: ListRateHistoryQuery) =>
        http.request<PaginatedResult<ExchangeRate>>('/currencies/rates/history', {
          query: query ? { ...query } : undefined,
        }),
    },

    transfers: {
      list: (query?: ListTransfersQuery) =>
        http.request<PaginatedResult<Transfer>>('/transfers', {
          query: query ? { ...query } : undefined,
        }),
      getById: (id: string) => http.request<Transfer>(`/transfers/${id}`),
      create: (body: {
        senderPartyId: string;
        receiverPartyId: string;
        senderPersonPartyId?: string;
        receiverPersonPartyId?: string;
        senderSettlementMode?: SettlementMode;
        receiverSettlementMode?: SettlementMode;
        senderFullName?: string;
        senderPhone?: string;
        senderNationalId?: string;
        receiverFullName?: string;
        receiverPhone?: string;
        receiverNationalId?: string;
        currencyId: string;
        amount: number;
        receiverCurrencyId?: string;
        payoutExchangeRate?: number;
        senderFeeAmount: number;
        senderFeeCurrencyId?: string;
        senderFeeDirection?: FeeDirection;
        receiverFeeAmount: number;
        receiverFeeCurrencyId?: string;
        receiverFeeDirection?: FeeDirection;
        feeAmount?: number;
        feeCurrencyId?: string;
        feeDirection?: FeeDirection;
        feePartySide?: FeePartySide;
        recordedAt?: string;
        notes?: string;
        clientMutationId?: string;
      }) => http.request<Transfer>('/transfers', { method: 'POST', body }),
      cancel: (id: string, reason: string) =>
        http.request<Transfer>(`/transfers/${id}/cancel`, { method: 'POST', body: { reason } }),
      depositToPerson: (
        id: string,
        body: { personPartyId: string; amount?: number; notes?: string },
      ) =>
        http.request<AccountEntry>(`/transfers/${id}/deposit-to-person`, {
          method: 'POST',
          body,
        }),
    },

    dhimam: {
      getOverview: (query?: {
        partyType?: PartyType;
        currencyId?: string;
        position?: 'RECEIVABLE' | 'PAYABLE';
        search?: string;
        includeZero?: boolean;
      }) =>
        http.request<DhimamOverviewResponse>('/dhimam/overview', {
          query: query ? { ...query } : undefined,
        }),
      getUnclaimed: (query?: {
        officePartyId?: string;
        personPartyId?: string;
        currencyId?: string;
        search?: string;
        page?: number;
        limit?: number;
      }) =>
        http.request<PaginatedResult<UnclaimedTransferItem>>('/dhimam/unclaimed', {
          query: query ? { ...query } : undefined,
        }),
      listEntries: (query?: {
        entryType?: AccountEntryType;
        status?: AccountEntryStatus;
        partyId?: string;
        currencyId?: string;
        search?: string;
        page?: number;
        limit?: number;
      }) =>
        http.request<PaginatedResult<AccountEntry>>('/dhimam/entries', {
          query: query ? { ...query } : undefined,
        }),
      createEntry: (body: {
        entryType: 'OPENING_BALANCE' | 'DIRECT_OBLIGATION' | 'DHIMMA_TRANSFER';
        partyId: string;
        counterpartyId?: string;
        direction?: AccountEntryDirection;
        currencyId: string;
        amount: number;
        receiverCurrencyId?: string;
        payoutExchangeRate?: number;
        dueDate?: string;
        notes?: string;
      }) => http.request<AccountEntry>('/dhimam/entries', { method: 'POST', body }),
      voidEntry: (id: string, reason: string) =>
        http.request<AccountEntry>(`/dhimam/entries/${id}/void`, {
          method: 'POST',
          body: { reason },
        }),
    },
    cashCounts: {
      getDailyReport: (query: { from: string; to: string }) =>
        http.request<DailyReport>('/cash-counts/daily-report', { query: { ...query } }),
      getPreview: () =>
        http.request<CashCountPreviewResponse>('/cash-counts/preview'),
      list: (query?: { status?: CashCountStatus; page?: number; limit?: number }) =>
        http.request<PaginatedResult<CashCount>>('/cash-counts', {
          query: query ? { ...query } : undefined,
        }),
      getById: (id: string) => http.request<CashCount>(`/cash-counts/${id}`),
      create: (body: {
        items: Array<{ currencyId: string; actualAmount: number; notes?: string }>;
        approveImmediately?: boolean;
        notes?: string;
      }) => http.request<CashCount>('/cash-counts', { method: 'POST', body }),
      approve: (id: string) =>
        http.request<CashCount>(`/cash-counts/${id}/approve`, { method: 'POST' }),
      voidCount: (id: string, reason: string) =>
        http.request<CashCount>(`/cash-counts/${id}/void`, {
          method: 'POST',
          body: { reason },
        }),
    },
    exchangeVouchers: {
      quote: (body: {
        fromCurrencyId: string;
        toCurrencyId: string;
        fromAmount: number;
        overrideRate?: number;
      }) =>
        http.request<ExchangeVoucherQuote>('/exchange-vouchers/quote', {
          method: 'POST',
          body,
        }),
      list: (query?: {
        mode?: ExchangeVoucherMode;
        status?: ExchangeVoucherStatus;
        partyId?: string;
        page?: number;
        limit?: number;
      }) =>
        http.request<PaginatedResult<ExchangeVoucher>>('/exchange-vouchers', {
          query: query ? { ...query } : undefined,
        }),
      create: (body: {
        mode: ExchangeVoucherMode;
        partyId?: string;
        customerName?: string;
        fromCurrencyId: string;
        fromAmount: number;
        toCurrencyId: string;
        appliedRate?: number;
        rateSource?: RateSource;
        affectsCashVault?: boolean;
        notes?: string;
      }) =>
        http.request<ExchangeVoucher>('/exchange-vouchers', {
          method: 'POST',
          body,
        }),
      voidVoucher: (id: string, reason: string) =>
        http.request<ExchangeVoucher>(`/exchange-vouchers/${id}/void`, {
          method: 'POST',
          body: { reason },
        }),
    },

    payments: {
      list: (query?: ListPaymentsQuery) =>
        http.request<PaginatedResult<Payment>>('/payments', {
          query: query ? { ...query } : undefined,
        }),
      getById: (id: string) => http.request<Payment>(`/payments/${id}`),
      create: (body: {
        partyId: string;
        currencyId: string;
        direction: PaymentDirection;
        method?: PaymentMethod;
        amount: number;
        paidAt?: string;
        notes?: string;
        allocations?: Array<{ transferId: string; allocatedAmount: number }>;
        clientMutationId?: string;
      }) => http.request<Payment>('/payments', { method: 'POST', body }),
      cancel: (id: string, reason: string) =>
        http.request<Payment>(`/payments/${id}/cancel`, { method: 'POST', body: { reason } }),
    },

    settlements: {
      list: (query?: ListSettlementsQuery) =>
        http.request<PaginatedResult<Settlement>>('/settlements', {
          query: query ? { ...query } : undefined,
        }),
      getById: (id: string) => http.request<Settlement>(`/settlements/${id}`),
      create: (body: {
        partyId: string;
        currencyId: string;
        settledAt?: string;
        notes?: string;
        submitForApproval?: boolean;
        items: Array<{ transferId?: string; paymentId?: string; settledAmount: number }>;
        clientMutationId?: string;
      }) => http.request<Settlement>('/settlements', { method: 'POST', body }),
      submit: (id: string) =>
        http.request<Settlement>(`/settlements/${id}/submit`, { method: 'POST' }),
      approve: (id: string) =>
        http.request<Settlement>(`/settlements/${id}/approve`, { method: 'POST' }),
      reject: (id: string, reason: string) =>
        http.request<Settlement>(`/settlements/${id}/reject`, {
          method: 'POST',
          body: { reason },
        }),
      void: (id: string, reason: string) =>
        http.request<Settlement>(`/settlements/${id}/void`, {
          method: 'POST',
          body: { reason },
        }),
    },

    ledger: {
      getBalances: (query?: BalancesQuery) =>
        http.request<BalancesResponse>('/ledger/balances', {
          query: query ? { ...query } : undefined,
        }),
      getSummary: (query?: SummaryQuery) =>
        http.request<FinancialSummary>('/ledger/summary', {
          query: query ? { ...query } : undefined,
        }),
      getPartyStatement: (partyId: string, query: StatementQuery) =>
        http.request<PartyStatement>(`/ledger/parties/${partyId}/statement`, {
          query: { ...query },
        }),
    },

    sync: {
      registerDevice: (body: { deviceKey: string; deviceName?: string; platform?: string }) =>
        http.request<SyncDevice>('/sync/devices', { method: 'POST', body }),
      listDevices: () => http.request<SyncDevice[]>('/sync/devices'),
      push: (body: {
        deviceKey: string;
        mutations: Array<{
          clientMutationId: string;
          entityType: SyncEntityType;
          payload: Record<string, unknown>;
        }>;
      }) => http.request<SyncPushResponse>('/sync/push', { method: 'POST', body }),
      pull: (query?: { deviceKey?: string; since?: string }) =>
        http.request<SyncPullResponse>('/sync/pull', {
          query: query ? { ...query } : undefined,
        }),
    },
  };
}

export type WaseelApi = ReturnType<typeof createWaseelApi>;