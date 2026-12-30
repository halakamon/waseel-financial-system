import type {
  BadgeTone,
  Locale,
  PaymentDirection,
  PositionType,
  SettlementState,
  SettlementStatus,
  StatementEntryType,
  SyncMutationStatus,
  AccountEntryDirection,
  AccountEntryType,
  CashCountStatus,
  ExchangeVoucherMode,
  ExchangeVoucherStatus,
  CashCountVarianceType,
  FeeDirection,
  FeePartySide,
  SettlementMode,
  TransferStatus,
} from "../types";

interface LocalizedMeta {
  ar: string;
  en: string;
  tone: BadgeTone;
}

export const TRANSFER_STATUS_META: Record<TransferStatus, LocalizedMeta> = {
  PENDING: { ar: "قيد الانتظار", en: "Pending", tone: "warning" },
  PARTIALLY_PAID: { ar: "مدفوعة جزئياً", en: "Partially Paid", tone: "info" },
  PAID: { ar: "مدفوعة", en: "Paid", tone: "success" },
  CANCELLED: { ar: "ملغاة", en: "Cancelled", tone: "danger" },
};

export const SETTLEMENT_STATE_META: Record<SettlementState, LocalizedMeta> = {
  UNSETTLED: { ar: "غير مسوّاة", en: "Unsettled", tone: "neutral" },
  PARTIALLY_SETTLED: {
    ar: "مسوّاة جزئياً",
    en: "Partially Settled",
    tone: "warning",
  },
  SETTLED: { ar: "مسوّاة بالكامل", en: "Settled", tone: "success" },
};

export const SETTLEMENT_STATUS_META: Record<SettlementStatus, LocalizedMeta> = {
  DRAFT: { ar: "مسودة", en: "Draft", tone: "neutral" },
  PENDING_APPROVAL: {
    ar: "بانتظار الاعتماد",
    en: "Pending Approval",
    tone: "warning",
  },
  POSTED: { ar: "معتمدة", en: "Posted", tone: "success" },
  REJECTED: { ar: "مرفوضة", en: "Rejected", tone: "danger" },
  VOIDED: { ar: "مُبطلة", en: "Voided", tone: "danger" },
};

export const PAYMENT_DIRECTION_META: Record<PaymentDirection, LocalizedMeta> = {
  RECEIPT: { ar: "قبض", en: "Receipt", tone: "success" },
  PAYOUT: { ar: "دفع", en: "Payout", tone: "info" },
};

export const POSITION_META: Record<PositionType, LocalizedMeta> = {
  RECEIVABLE: { ar: "مدين لنا (ذمة)", en: "Receivable", tone: "success" },
  PAYABLE: { ar: "دائن لنا (التزام)", en: "Payable", tone: "danger" },
  SETTLED: { ar: "متوازن", en: "Balanced", tone: "neutral" },
};

export const STATEMENT_ENTRY_META: Record<StatementEntryType, LocalizedMeta> = {
  TRANSFER_SENT: { ar: "حوالة مرسلة", en: "Transfer Sent", tone: "info" },
  TRANSFER_RECEIVED: {
    ar: "حوالة مستلمة",
    en: "Transfer Received",
    tone: "warning",
  },
  TRANSFER_FEE_FOR_SYSTEM: {
    ar: "عمولة حوالة (لنا)",
    en: "Transfer Fee (For System)",
    tone: "warning",
  },
  TRANSFER_FEE_BY_SYSTEM: {
    ar: "عمولة حوالة (علينا)",
    en: "Transfer Fee (By System)",
    tone: "success",
  },
  PAYMENT_RECEIPT: { ar: "سند قبض (استلمنا)", en: "Receipt", tone: "success" },
  PAYMENT_PAYOUT: { ar: "سند دفع (دفعنا)", en: "Payout", tone: "danger" },
  OPENING_BALANCE: { ar: "رصيد افتتاحي", en: "Opening Balance", tone: "info" },
  DIRECT_DEBIT: { ar: "دين مباشر (لنا)", en: "Direct Receivable", tone: "warning" },
  DIRECT_CREDIT: { ar: "دين مباشر (علينا)", en: "Direct Payable", tone: "success" },
  CURRENCY_CONVERSION: { ar: "تحويل عملة", en: "Currency Conversion", tone: "info" },
  DHIMMA_TRANSFER_OUT: { ar: "تحويل ذمة (من هذا الحساب)", en: "Dhimma Transfer Out", tone: "info" },
  DHIMMA_TRANSFER_IN: { ar: "تحويل ذمة (إلى هذا الحساب)", en: "Dhimma Transfer In", tone: "success" },
  CUSTODY_DEPOSIT_OUT: { ar: "ترحيل أمانة لذمة مستلم", en: "Custody Released", tone: "neutral" },
  CUSTODY_DEPOSIT_IN: { ar: "إيداع حوالة في الذمة", en: "Transfer Deposited", tone: "success" },
};

export const SETTLEMENT_MODE_META: Record<SettlementMode, LocalizedMeta> = {
  CASH: { ar: "نقدي (ذمة المكتب)", en: "Cash (Office)", tone: "neutral" },
  ACCOUNT: { ar: "ذمة الشخص", en: "Person Account", tone: "info" },
};

export const ACCOUNT_ENTRY_TYPE_META: Record<AccountEntryType, LocalizedMeta> = {
  OPENING_BALANCE: { ar: "رصيد افتتاحي", en: "Opening Balance", tone: "info" },
  DIRECT_OBLIGATION: { ar: "ذمة مباشرة / دين", en: "Direct Obligation", tone: "warning" },
  DHIMMA_TRANSFER: { ar: "تحويل بين ذمتين", en: "Dhimma Transfer", tone: "success" },
  CUSTODY_DEPOSIT: { ar: "إيداع أمانة في ذمة", en: "Custody Deposit", tone: "neutral" },
};

export const ACCOUNT_ENTRY_DIRECTION_META: Record<AccountEntryDirection, LocalizedMeta> = {
  RECEIVABLE: { ar: "لنا (مدين على الطرف)", en: "Receivable", tone: "warning" },
  PAYABLE: { ar: "علينا (دائن للطرف)", en: "Payable", tone: "success" },
};

export const FEE_DIRECTION_META: Record<FeeDirection, LocalizedMeta> = {
  FOR_SYSTEM: { ar: "لصالح النظام (إيراد)", en: "For System", tone: "success" },
  BY_SYSTEM: { ar: "يدفعها النظام (مصروف)", en: "By System", tone: "warning" },
};

export const FEE_PARTY_SIDE_META: Record<FeePartySide, LocalizedMeta> = {
  SENDER: { ar: "مكتب الإرسال", en: "Sender Office", tone: "info" },
  RECEIVER: { ar: "مكتب الاستلام", en: "Receiver Office", tone: "neutral" },
};

export const SYNC_STATUS_META: Record<SyncMutationStatus, LocalizedMeta> = {
  APPLIED: { ar: "تمت المزامنة", en: "Applied", tone: "success" },
  ALREADY_APPLIED: {
    ar: "مُطبّقة مسبقاً",
    en: "Already Applied",
    tone: "info",
  },
  CONFLICT: { ar: "تعارض", en: "Conflict", tone: "warning" },
  FAILED: { ar: "فشل", en: "Failed", tone: "danger" },
};

export function getMetaLabel(
  meta: LocalizedMeta | undefined,
  locale: Locale = "ar",
): string {
  if (!meta) return "";
  return meta[locale];
}

export const CASH_COUNT_STATUS_META: Record<CashCountStatus, LocalizedMeta> = {
  DRAFT: { ar: "مسودة", en: "Draft", tone: "warning" },
  APPROVED: { ar: "معتمد", en: "Approved", tone: "success" },
  VOIDED: { ar: "ملغى", en: "Voided", tone: "danger" },
};

export const CASH_COUNT_VARIANCE_META: Record<CashCountVarianceType, LocalizedMeta> = {
  MATCHED: { ar: "تطابق", en: "Matched", tone: "success" },
  SURPLUS: { ar: "زيادة", en: "Surplus", tone: "info" },
  SHORTAGE: { ar: "نقص", en: "Shortage", tone: "danger" },
};

export const EXCHANGE_VOUCHER_MODE_META: Record<ExchangeVoucherMode, LocalizedMeta> = {
  WALK_IN: { ar: "عميل خارجي", en: "Walk-in Exchange", tone: "info" },
  PARTY_CONVERSION: { ar: "تحويل عملة ذمة", en: "Party Conversion", tone: "warning" },
};

export const EXCHANGE_VOUCHER_STATUS_META: Record<ExchangeVoucherStatus, LocalizedMeta> = {
  POSTED: { ar: "مرحّل", en: "Posted", tone: "success" },
  VOIDED: { ar: "ملغى", en: "Voided", tone: "danger" },
};