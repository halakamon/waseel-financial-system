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
  receiverAmount: string;
  isCrossCurrency: boolean;
  payoutSystemRate: string;
  payoutAppliedRate: string;
  payoutRateDiffPct: number | null;
  feeAmount: string;
  isSameCurrencyFee: boolean;
  feeDirection: FeeDirection;
  feePartySide: FeePartySide;
  senderFeeAmount: string;
  senderFeeDirection: FeeDirection;
  isSameCurrencySenderFee: boolean;
  senderFeeAppliedRateToBase: string;
  senderFeeBaseEquivalentAmount: string;
  receiverFeeAmount: string;
  receiverFeeDirection: FeeDirection;
  isSameCurrencyReceiverFee: boolean;
  receiverFeeAppliedRateToBase: string;
  receiverFeeBaseEquivalentAmount: string;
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
    isCrossCurrency?: boolean;
    fromSellRate?: NumericInput;
    toRateToBase?: NumericInput;
    toBuyRate?: NumericInput;
    toDecimals?: number;
    overridePayoutRate?: NumericInput;
    senderFeeAmount?: NumericInput;
    senderFeeRateToBase?: NumericInput;
    isSameCurrencySenderFee?: boolean;
    senderFeeDirection?: FeeDirection;
    receiverFeeAmount?: NumericInput;
    receiverFeeRateToBase?: NumericInput;
    isSameCurrencyReceiverFee?: boolean;
    receiverFeeDirection?: FeeDirection;
  } = {},
): TransferPreview {
  const amount = toDecimal(amountInput);
  const rateToBase = toDecimal(rateToBaseInput);
  const zero = new Decimal(0);

  const isCrossCurrency = Boolean(options.isCrossCurrency);
  let receiverAmount = amount;
  let payoutSystemRate = new Decimal(1);
  let payoutAppliedRate = new Decimal(1);
  let payoutRateDiffPct: number | null = null;

  if (isCrossCurrency) {
    const toRateToBase = toDecimal(options.toRateToBase);
    const fromSell = toDecimal(options.fromSellRate);
    const toBuy = toDecimal(options.toBuyRate);
    const fromRate = fromSell.gt(0) ? fromSell : rateToBase;
    const toRate = toBuy.gt(0) ? toBuy : toRateToBase;
    const toDecimals = options.toDecimals ?? 2;

    if (fromRate.gt(0) && toRate.gt(0)) {
      const toIsWeaker = toRateToBase.gte(rateToBase);
      payoutSystemRate = (
        toIsWeaker ? toRate.div(fromRate) : fromRate.div(toRate)
      ).toDecimalPlaces(6);

      const override = toDecimal(options.overridePayoutRate);
      if (override.gt(0)) {
        payoutAppliedRate = override.toDecimalPlaces(6);
        receiverAmount = amount.gt(0)
          ? (toIsWeaker ? amount.mul(override) : amount.div(override)).toDecimalPlaces(toDecimals)
          : zero;
        if (payoutSystemRate.gt(0)) {
          payoutRateDiffPct = override
            .minus(payoutSystemRate)
            .div(payoutSystemRate)
            .mul(100)
            .toNumber();
        }
      } else {
        payoutAppliedRate = payoutSystemRate;
        receiverAmount = amount.gt(0)
          ? amount.mul(toRate).div(fromRate).toDecimalPlaces(toDecimals)
          : zero;
      }
    } else {
      receiverAmount = zero;
      payoutSystemRate = zero;
      payoutAppliedRate = zero;
    }
  }

  const hasDualFees =
    options.senderFeeAmount !== undefined || options.receiverFeeAmount !== undefined;

  const senderFeeDirection: FeeDirection =
    options.senderFeeDirection ?? options.feeDirection ?? 'FOR_SYSTEM';
  const receiverFeeDirection: FeeDirection =
    options.receiverFeeDirection ?? 'FOR_SYSTEM';

  const senderFeeAmount = hasDualFees
    ? toDecimal(options.senderFeeAmount)
    : (options.feePartySide ?? 'SENDER') === 'SENDER'
      ? toDecimal(feeInput)
      : zero;

  const receiverFeeAmount = hasDualFees
    ? toDecimal(options.receiverFeeAmount)
    : options.feePartySide === 'RECEIVER'
      ? toDecimal(feeInput)
      : zero;

  const isSameCurrencySenderFee =
    options.isSameCurrencySenderFee ?? options.isSameCurrencyFee ?? true;
  const isSameCurrencyReceiverFee =
    options.isSameCurrencyReceiverFee ?? options.isSameCurrencyFee ?? true;

  const senderFeeRateToBase = toDecimal(
    options.senderFeeRateToBase ?? options.feeRateToBase ?? rateToBase,
  );
  const receiverFeeRateToBase = toDecimal(
    options.receiverFeeRateToBase ?? options.feeRateToBase ?? rateToBase,
  );

  let senderTotalDue = amount;
  if (isSameCurrencySenderFee && senderFeeAmount.gt(0)) {
    senderTotalDue =
      senderFeeDirection === 'FOR_SYSTEM'
        ? amount.plus(senderFeeAmount)
        : Decimal.max(zero, amount.minus(senderFeeAmount));
  }

  let receiverTotalDue = receiverAmount;
  if (isSameCurrencyReceiverFee && receiverFeeAmount.gt(0)) {
    receiverTotalDue =
      receiverFeeDirection === 'BY_SYSTEM'
        ? receiverAmount.plus(receiverFeeAmount)
        : Decimal.max(zero, receiverAmount.minus(receiverFeeAmount));
  }

  const baseEquivalent = rateToBase.gt(0) && amount.gt(0) ? amount.div(rateToBase) : zero;
  const senderFeeBaseEq =
    senderFeeRateToBase.gt(0) && senderFeeAmount.gt(0)
      ? senderFeeAmount.div(senderFeeRateToBase)
      : zero;
  const receiverFeeBaseEq =
    receiverFeeRateToBase.gt(0) && receiverFeeAmount.gt(0)
      ? receiverFeeAmount.div(receiverFeeRateToBase)
      : zero;

  return {
    amount: amount.toFixed(4),
    receiverAmount: receiverAmount.toFixed(4),
    isCrossCurrency,
    payoutSystemRate: payoutSystemRate.toFixed(6),
    payoutAppliedRate: payoutAppliedRate.toFixed(6),
    payoutRateDiffPct,
    feeAmount: senderFeeAmount.toFixed(4),
    isSameCurrencyFee: isSameCurrencySenderFee,
    feeDirection: senderFeeDirection,
    feePartySide: options.feePartySide ?? 'SENDER',
    senderFeeAmount: senderFeeAmount.toFixed(4),
    senderFeeDirection,
    isSameCurrencySenderFee,
    senderFeeAppliedRateToBase: senderFeeRateToBase.toFixed(6),
    senderFeeBaseEquivalentAmount: senderFeeBaseEq.toFixed(4),
    receiverFeeAmount: receiverFeeAmount.toFixed(4),
    receiverFeeDirection,
    isSameCurrencyReceiverFee,
    receiverFeeAppliedRateToBase: receiverFeeRateToBase.toFixed(6),
    receiverFeeBaseEquivalentAmount: receiverFeeBaseEq.toFixed(4),
    senderTotalDue: senderTotalDue.toFixed(4),
    receiverTotalDue: receiverTotalDue.toFixed(4),
    appliedRateToBase: rateToBase.toFixed(6),
    baseEquivalentAmount: baseEquivalent.toFixed(4),
    feeAppliedRateToBase: senderFeeRateToBase.toFixed(6),
    feeBaseEquivalentAmount: senderFeeBaseEq.toFixed(4),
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