import Decimal from 'decimal.js';
import type { FeeDirection, FeePartySide } from '../types';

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

  const sign =
    num.isNegative() && !num.isZero()
      ? '-'
      : showSign && num.isPositive()
        ? '+'
        : '';

  return symbol ? `${sign}${formattedNumber} ${symbol}` : `${sign}${formattedNumber}`;
}

/**
 * Computes how many units of target currency equal 1 unit of source currency,
 * given both currencies' rates relative to the system base currency (units per 1 base).
 */
export function computeCrossRate(
  fromRateToBaseInput: NumericInput,
  toRateToBaseInput: NumericInput,
): Decimal | null {
  const fromRate = toDecimal(fromRateToBaseInput);
  const toRate = toDecimal(toRateToBaseInput);
  if (fromRate.lte(0) || toRate.lte(0)) return null;
  return toRate.div(fromRate);
}

export function formatCrossRate(rateInput: NumericInput): string {
  const num = toDecimal(rateInput);
  if (num.lte(0)) return '—';
  const decimals = num.gte(100) ? 2 : num.gte(0.01) ? 4 : 6;
  return formatMoney(num, { decimals });
}

export interface TransferPreview {
  amount: string;
  feeAmount: string;
  isSameCurrencyFee: boolean;
  feeDirection: FeeDirection;
  feePartySide: FeePartySide;
  senderTotalDue: string;
  receiverTotalDue: string;
  appliedRateToBase: string;
  baseEquivalentAmount: string;
  feeAppliedRateToBase: string;
  feeBaseEquivalentAmount: string;
}

export function computeTransferPreview(
  amountInput: NumericInput,
  feeInput: NumericInput,
  rateToBaseInput: NumericInput,
  options: {
    feeRateToBase?: NumericInput;
    isSameCurrencyFee?: boolean;
    feeDirection?: FeeDirection;
    feePartySide?: FeePartySide;
  } = {},
): TransferPreview {
  const amount = toDecimal(amountInput);
  const feeAmount = toDecimal(feeInput);
  const rateToBase = toDecimal(rateToBaseInput);
  const isSameCurrencyFee = options.isSameCurrencyFee ?? true;
  const feeDirection: FeeDirection = options.feeDirection ?? 'FOR_SYSTEM';
  const feePartySide: FeePartySide = options.feePartySide ?? 'SENDER';
  const feeRateToBase = toDecimal(
    options.feeRateToBase !== undefined ? options.feeRateToBase : rateToBase,
  );
  const zero = new Decimal(0);

  let senderTotalDue = amount;
  let receiverTotalDue = amount;

  if (isSameCurrencyFee && feeAmount.gt(0)) {
    if (feePartySide === 'SENDER') {
      senderTotalDue =
        feeDirection === 'FOR_SYSTEM'
          ? amount.plus(feeAmount)
          : Decimal.max(zero, amount.minus(feeAmount));
    } else {
      receiverTotalDue =
        feeDirection === 'BY_SYSTEM'
          ? amount.plus(feeAmount)
          : Decimal.max(zero, amount.minus(feeAmount));
    }
  }

  const baseEquivalent =
    rateToBase.gt(0) && amount.gt(0) ? amount.div(rateToBase) : zero;
  const feeBaseEquivalent =
    feeRateToBase.gt(0) && feeAmount.gt(0) ? feeAmount.div(feeRateToBase) : zero;

  return {
    amount: amount.toFixed(4),
    feeAmount: feeAmount.toFixed(4),
    isSameCurrencyFee,
    feeDirection,
    feePartySide,
    senderTotalDue: senderTotalDue.toFixed(4),
    receiverTotalDue: receiverTotalDue.toFixed(4),
    appliedRateToBase: rateToBase.toFixed(6),
    baseEquivalentAmount: baseEquivalent.toFixed(4),
    feeAppliedRateToBase: feeRateToBase.toFixed(6),
    feeBaseEquivalentAmount: feeBaseEquivalent.toFixed(4),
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