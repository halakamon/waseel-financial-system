"use client";

import { useEffect, useState } from "react";
import { formatMoney, toDecimal } from "@shared";
import { useReferenceStore, waseelApi } from "@/lib/platform";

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
  const currencies = useReferenceStore((s) => s.currencies);
  const from = currencies.find((c) => c.id === fromCurrencyId);
  const to = currencies.find((c) => c.id === toCurrencyId);
  const [cash, setCash] = useState<{ key: string; amount: string }>();
  const [party, setParty] = useState<{ key: string; net: string }>();
  const partyKey = `${partyId}:${fromCurrencyId}`;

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
      const item = preview?.items.find((i) => i.currencyId === toCurrencyId);
      if (item) setCash({ key: toCurrencyId, amount: item.expectedAmount });
      if (balances)
        setParty({ key: partyKey, net: balances.items[0]?.netBalance ?? "0" });
    }
    // إذا تعذر الجلب يبقى التحقق على الخادم
    load().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [partyId, fromCurrencyId, toCurrencyId, usesCash, partyKey]);

  // تجاهل أرصدة الاختيار السابق أثناء التحميل
  const net =
    partyId && party?.key === partyKey ? toDecimal(party.net) : undefined;
  const drawer =
    usesCash && cash?.key === toCurrencyId ? cash.amount : undefined;
  const money = (value: string, c = from) =>
    formatMoney(value, { symbol: c?.symbol, decimals: c?.decimalPlaces ?? 2 });

  let error = "";
  if (net && toDecimal(fromAmount).gt(net.abs())) {
    error = "المبلغ أكبر من رصيد الذمة";
  } else if (drawer !== undefined && toDecimal(toAmount).gt(drawer)) {
    error = "رصيد الصندوق لا يكفي";
  }

  useEffect(() => {
    onChange(Boolean(error));
  }, [error, onChange]);

  return (
    <div
      className={`min-h-[92px] space-y-1 rounded-xl border px-3.5 py-3 text-[13px] ${
        error ? "border-error/40 bg-error-tint" : "border-border bg-surface"
      }`}
    >
      {partyId && (
        <div className="flex justify-between gap-2">
          <span className="text-text-secondary">
            رصيد الذمة {from?.code}
            {!net || net.isZero()
              ? ""
              : net.isPositive()
                ? " (لنا)"
                : " (علينا)"}
          </span>
          <span className="tabular-nums text-text">
            {net ? money(net.abs().toString()) : "…"}
          </span>
        </div>
      )}
      {usesCash && (
        <div className="flex justify-between gap-2">
          <span className="text-text-secondary">
            المتاح في الصندوق {to?.code}
          </span>
          <span className="tabular-nums text-text">
            {drawer !== undefined ? money(drawer, to) : "…"}
          </span>
        </div>
      )}
      <div className="h-5 font-medium text-error" role="alert">
        {error}
      </div>
    </div>
  );
}
