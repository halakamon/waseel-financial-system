"use client";

import { useEffect, useState } from "react";
import { formatMoney, toDecimal } from "@shared";
import { waseelApi } from "@/lib/platform";
import { Alert } from "@/components/ui/Alert";

interface Props {
  partyId: string | null;
  fromCurrencyId: string;
  toCurrencyId: string;
  fromAmount: string;
  toAmount: string | undefined;
  usesCash: boolean;
  onChange: (blocked: boolean) => void;
}

export function VoucherLimit({
  partyId,
  fromCurrencyId,
  toCurrencyId,
  fromAmount,
  toAmount,
  usesCash,
  onChange,
}: Props) {
  const [cash, setCash] = useState<string>();
  const [owed, setOwed] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [preview, balances] = await Promise.all([
        usesCash ? waseelApi.cashCounts.getPreview() : null,
        partyId
          ? waseelApi.ledger.getBalances({
              partyId,
              currencyId: fromCurrencyId,
            })
          : null,
      ]);
      if (cancelled) return;
      setCash(
        preview?.items.find((i) => i.currencyId === toCurrencyId)
          ?.expectedAmount,
      );
      setOwed(
        balances
          ? toDecimal(balances.items[0]?.netBalance).abs().toString()
          : undefined,
      );
    }
    // إذا تعذر الجلب يبقى التحقق على الخادم
    load().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [partyId, fromCurrencyId, toCurrencyId, usesCash]);

  let message = "";
  if (partyId && owed !== undefined && toDecimal(fromAmount).gt(owed)) {
    message = `المبلغ أكبر من رصيد الذمة. المتاح: ${formatMoney(owed)}`;
  } else if (usesCash && cash !== undefined && toDecimal(toAmount).gt(cash)) {
    message = `رصيد الصندوق لا يكفي. المتاح: ${formatMoney(cash)}، المطلوب: ${formatMoney(toAmount)}`;
  }

  useEffect(() => {
    onChange(Boolean(message));
  }, [message, onChange]);

  return message ? <Alert tone="error" message={message} /> : null;
}
