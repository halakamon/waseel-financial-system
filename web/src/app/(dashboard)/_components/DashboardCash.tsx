"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatMoney, toDecimal, type CashCountPreviewResponse } from "@shared";
import { waseelApi } from "@/lib/platform";
import { Card } from "@/components/ui/Card";

export default function DashboardCash() {
  const [preview, setPreview] = useState<CashCountPreviewResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    waseelApi.cashCounts
      .getPreview()
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      // تُخفى البطاقة عند عدم وجود صلاحية أو تعذر الجلب
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!preview) return null;

  return (
    <Card
      title="رصيد الصندوق حسب العملة"
      action={
        <Link href="/cash-counts" className="text-[12px] text-primary">
          جرد الصندوق
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {preview.items.map((item) => (
          <div
            key={item.currencyId}
            className="rounded-xl border border-border bg-surface p-3"
          >
            <div className="text-[12px] text-text-secondary">
              {item.currencyName} ({item.currencyCode})
            </div>
            <div
              className={`mt-1 text-[20px] font-semibold tabular-nums ${toDecimal(item.expectedAmount).isNegative() ? "text-error" : "text-text"}`}
            >
              {formatMoney(item.expectedAmount, {
                symbol: item.currencySymbol,
                decimals: item.decimalPlaces,
              })}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
