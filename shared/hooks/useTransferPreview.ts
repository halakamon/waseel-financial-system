import { useMemo } from 'react';
import type { Currency, ExchangeRate, FeeDirection, FeePartySide } from '../types';
import { computeTransferPreview, type NumericInput } from '../utils/money';

export function useTransferPreview(params: {
  amount: NumericInput;
  feeAmount?: NumericInput;
  currencyId: string;
  feeCurrencyId?: string;
  feeDirection?: FeeDirection;
  feePartySide?: FeePartySide;
  senderFeeAmount?: NumericInput;
  senderFeeCurrencyId?: string;
  senderFeeDirection?: FeeDirection;
  receiverFeeAmount?: NumericInput;
  receiverFeeCurrencyId?: string;
  receiverFeeDirection?: FeeDirection;
  currencies: Currency[];
  latestRates: ExchangeRate[];
}) {
  const {
    amount,
    feeAmount = 0,
    currencyId,
    feeCurrencyId,
    feeDirection = 'FOR_SYSTEM',
    feePartySide = 'SENDER',
    senderFeeAmount,
    senderFeeCurrencyId,
    senderFeeDirection = 'FOR_SYSTEM',
    receiverFeeAmount,
    receiverFeeCurrencyId,
    receiverFeeDirection = 'FOR_SYSTEM',
    currencies,
    latestRates,
  } = params;

  return useMemo(() => {
    const resolveCurrencyRate = (id: string) => {
      const curr = currencies.find((c) => c.id === id);
      const entry = latestRates.find((r) => r.quoteCurrencyId === id);
      const rate = curr?.isBase ? '1' : entry?.rate ?? curr?.latestRate?.rate ?? '1';
      return { curr, rate };
    };

    const main = resolveCurrencyRate(currencyId);
    const effSenderFeeCurrId = senderFeeCurrencyId || feeCurrencyId || currencyId;
    const effReceiverFeeCurrId = receiverFeeCurrencyId || currencyId;
    const senderFee = resolveCurrencyRate(effSenderFeeCurrId);
    const receiverFee = resolveCurrencyRate(effReceiverFeeCurrId);

    return {
      currency: main.curr,
      feeCurrency: senderFee.curr ?? main.curr,
      senderFeeCurrency: senderFee.curr ?? main.curr,
      receiverFeeCurrency: receiverFee.curr ?? main.curr,
      ...computeTransferPreview(amount, feeAmount, main.rate, {
        feeRateToBase: senderFee.rate,
        isSameCurrencyFee: effSenderFeeCurrId === currencyId,
        feeDirection,
        feePartySide,
        senderFeeAmount,
        senderFeeRateToBase: senderFee.rate,
        isSameCurrencySenderFee: effSenderFeeCurrId === currencyId,
        senderFeeDirection,
        receiverFeeAmount,
        receiverFeeRateToBase: receiverFee.rate,
        isSameCurrencyReceiverFee: effReceiverFeeCurrId === currencyId,
        receiverFeeDirection,
      }),
    };
  }, [
    amount,
    feeAmount,
    currencyId,
    feeCurrencyId,
    feeDirection,
    feePartySide,
    senderFeeAmount,
    senderFeeCurrencyId,
    senderFeeDirection,
    receiverFeeAmount,
    receiverFeeCurrencyId,
    receiverFeeDirection,
    currencies,
    latestRates,
  ]);
}