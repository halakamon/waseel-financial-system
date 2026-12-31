import { useMemo } from 'react';
import type { Currency, ExchangeRate, FeeDirection, FeePartySide } from '../types';
import { computeTransferPreview, type NumericInput } from '../utils/money';

export function useTransferPreview(params: {
  amount: NumericInput;
  feeAmount?: NumericInput;
  currencyId: string;
  receiverCurrencyId?: string;
  payoutExchangeRate?: NumericInput;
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
    receiverCurrencyId,
    payoutExchangeRate,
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

    const effReceiverCurrId = receiverCurrencyId || currencyId;
    const isCrossCurrency = Boolean(currencyId && effReceiverCurrId && effReceiverCurrId !== currencyId);

    const main = resolveCurrencyRate(currencyId);
    const recv = resolveCurrencyRate(effReceiverCurrId);
    const effSenderFeeCurrId = senderFeeCurrencyId || feeCurrencyId || currencyId;
    const effReceiverFeeCurrId = receiverFeeCurrencyId || effReceiverCurrId;
    const senderFee = resolveCurrencyRate(effSenderFeeCurrId);
    const receiverFee = resolveCurrencyRate(effReceiverFeeCurrId);

    return {
      currency: main.curr,
      receiverCurrency: recv.curr ?? main.curr,
      feeCurrency: senderFee.curr ?? main.curr,
      senderFeeCurrency: senderFee.curr ?? main.curr,
      receiverFeeCurrency: receiverFee.curr ?? recv.curr ?? main.curr,
      ...computeTransferPreview(amount, feeAmount, main.rate, {
        isCrossCurrency,
        fromSellRate: main.curr?.sellRate,
        toRateToBase: recv.rate,
        toBuyRate: recv.curr?.buyRate,
        toDecimals: recv.curr?.decimalPlaces ?? 2,
        overridePayoutRate: payoutExchangeRate,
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
        isSameCurrencyReceiverFee: effReceiverFeeCurrId === effReceiverCurrId,
        receiverFeeDirection,
      }),
    };
  }, [
    amount,
    feeAmount,
    currencyId,
    receiverCurrencyId,
    payoutExchangeRate,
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