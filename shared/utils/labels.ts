import type {
  BadgeTone,
  Locale,
  PaymentDirection,
  PositionType,
  SettlementState,
  SettlementStatus,
  StatementEntryType,
  SyncMutationStatus,
  FeeDirection,
  FeePartySide,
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
    ar: "عمولة حوالة (للنظام)",
    en: "Transfer Fee (For System)",
    tone: "warning",
  },
  TRANSFER_FEE_BY_SYSTEM: {
    ar: "عمولة حوالة (من النظام)",
    en: "Transfer Fee (By System)",
    tone: "success",
  },
  PAYMENT_RECEIPT: { ar: "سند قبض", en: "Receipt", tone: "success" },
  PAYMENT_PAYOUT: { ar: "سند دفع", en: "Payout", tone: "danger" },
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
