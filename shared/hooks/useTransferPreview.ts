import { useMemo } from 'react';
import type { Currency, ExchangeRate, FeeDirection, FeePartySide } from '../types';
import { computeTransferPreview, type NumericInput } from '../utils/money';

export function useTransferPreview(params: {
  amount: NumericInput;
  feeAmount: NumericInput;
  currencyId: string;
  feeCurrencyId?: string;
  feeDirection?: FeeDirection;
  feePartySide?: FeePartySide;
  currencies: Currency[];
  latestRates: ExchangeRate[];
}) {
  const {
    amount,
    feeAmount,
    currencyId,
    feeCurrencyId,
    feeDirection = 'FOR_SYSTEM',
    feePartySide = 'SENDER',
    currencies,
    latestRates,
  } = params;

  return useMemo(() => {
    const effectiveFeeCurrencyId = feeCurrencyId || currencyId;
    const currency = currencies.find((c) => c.id === currencyId);
    const feeCurrency = currencies.find((c) => c.id === effectiveFeeCurrencyId) ?? currency;

    const rateEntry = latestRates.find((r) => r.quoteCurrencyId === currencyId);
    const rateToBase = currency?.isBase ? '1' : rateEntry?.rate ?? currency?.latestRate?.rate ?? '1';

    const feeRateEntry = latestRates.find((r) => r.quoteCurrencyId === effectiveFeeCurrencyId);
    const feeRateToBase = feeCurrency?.isBase
      ? '1'
      : feeRateEntry?.rate ?? feeCurrency?.latestRate?.rate ?? '1';

    const isSameCurrencyFee = effectiveFeeCurrencyId === currencyId;

    return {
      currency,
      feeCurrency,
      ...computeTransferPreview(amount, feeAmount, rateToBase, {
        feeRateToBase,
        isSameCurrencyFee,
        feeDirection,
        feePartySide,
      }),
    };
  }, [amount, feeAmount, currencyId, feeCurrencyId, feeDirection, feePartySide, currencies, latestRates]);
}