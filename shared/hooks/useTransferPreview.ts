import { useMemo } from 'react';
import type { Currency, ExchangeRate } from '../types';
import { computeTransferPreview, type NumericInput } from '../utils/money';

export function useTransferPreview(params: {
  amount: NumericInput;
  feeAmount: NumericInput;
  currencyId: string;
  currencies: Currency[];
  latestRates: ExchangeRate[];
}) {
  const { amount, feeAmount, currencyId, currencies, latestRates } = params;

  return useMemo(() => {
    const currency = currencies.find((c) => c.id === currencyId);
    const rateEntry = latestRates.find((r) => r.quoteCurrencyId === currencyId);
    const rateToBase = currency?.isBase ? '1' : rateEntry?.rate ?? currency?.latestRate?.rate ?? '1';

    return {
      currency,
      ...computeTransferPreview(amount, feeAmount, rateToBase),
    };
  }, [amount, feeAmount, currencyId, currencies, latestRates]);
}