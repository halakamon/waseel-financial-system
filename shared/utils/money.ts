import Decimal from 'decimal.js';

export type NumericInput = string | number | Decimal | null | undefined;

export function toDecimal(value: NumericInput): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  if (value instanceof Decimal) {
    return value;
  }
  const str = typeof value === 'string' ? value.trim() : String(value);
  if (!str) return new Decimal(0);
  try {
    const parsed = new Decimal(str);
    return parsed.isFinite() ? parsed : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

export function sumDecimals(values: NumericInput[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(toDecimal(v)), new Decimal(0));
}

export function formatMoney(
  value: NumericInput,
  options: {
    symbol?: string;
    decimals?: number;
    showSign?: boolean;
  } = {},
): string {
  const { symbol, decimals = 2, showSign = false } = options;
  const num = toDecimal(value);
  const abs = num.abs().toFixed(decimals);
  const [intPart, fracPart] = abs.split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const formattedNumber = fracPart !== undefined ? `${groupedInt}.${fracPart}` : groupedInt;

  const sign = num.isNegative() && !num.isZero()
    ? '-'
    : showSign && num.isPositive()
      ? '+'
      : '';

  return symbol ? `${sign}${formattedNumber} ${symbol}` : `${sign}${formattedNumber}`;
}

export interface TransferPreview {
  amount: string;
  feeAmount: string;
  senderTotalDue: string;
  receiverTotalDue: string;
  appliedRateToBase: string;
  baseEquivalentAmount: string;
}

export function computeTransferPreview(
  amountInput: NumericInput,
  feeInput: NumericInput,
  rateToBaseInput: NumericInput,
): TransferPreview {
  const amount = toDecimal(amountInput);
  const feeAmount = toDecimal(feeInput);
  const rateToBase = toDecimal(rateToBaseInput);
  const senderTotalDue = amount.plus(feeAmount);
  const baseEquivalent =
    rateToBase.gt(0) && amount.gt(0) ? amount.div(rateToBase) : new Decimal(0);

  return {
    amount: amount.toFixed(4),
    feeAmount: feeAmount.toFixed(4),
    senderTotalDue: senderTotalDue.toFixed(4),
    receiverTotalDue: amount.toFixed(4),
    appliedRateToBase: rateToBase.toFixed(6),
    baseEquivalentAmount: baseEquivalent.toFixed(4),
  };
}

export function formatDateTime(iso: string | null | undefined, locale: 'ar' | 'en' = 'ar'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SY' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    numberingSystem: 'latn',
  }).format(date);
}

export function formatDateOnly(iso: string | null | undefined, locale: 'ar' | 'en' = 'ar'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SY' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    numberingSystem: 'latn',
  }).format(date);
}