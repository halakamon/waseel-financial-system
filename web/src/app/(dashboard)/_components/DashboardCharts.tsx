"use client";

import { useEffect, useState } from "react";
import {
  formatMoney,
  hasPermission,
  toDecimal,
  type FinancialSummary,
} from "@shared";
import { useAuthStore, waseelApi } from "@/lib/platform";
import { Card } from "@/components/ui/Card";

export default function DashboardCharts({ reloadTick = 0 }: { reloadTick?: number }) {
  const user = useAuthStore((s) => s.user);
  const canRead = hasPermission(user, "ledger:read");
  const [summary, setSummary] = useState<FinancialSummary | null>(null);

  useEffect(() => {
    if (!canRead) return;
    let cancelled = false;
    waseelApi.ledger
      .getSummary()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      // رسالة الخطأ تظهر من بطاقات الملخص أعلى الصفحة
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canRead, reloadTick]);

  if (!canRead || !summary || summary.byCurrency.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {summary.byCurrency.map(({ currency, balances, payments }) => {
        const groups = [
          [
            {
              label: "لنا (مدينون)",
              value: balances.totalReceivables,
              color: "bg-success",
            },
            {
              label: "علينا (دائنون)",
              value: balances.totalPayables,
              color: "bg-error",
            },
          ],
          [
            {
              label: "المقبوضات",
              value: payments.receiptVolume,
              color: "bg-primary",
            },
            {
              label: "المدفوعات",
              value: payments.payoutVolume,
              color: "bg-warning",
            },
          ],
        ];

        return (
          <Card key={currency.id} title={`${currency.name} (${currency.code})`}>
            <div className="space-y-4">
              {groups.map((rows) => {
                const biggest =
                  Math.max(...rows.map((r) => toDecimal(r.value).toNumber())) ||
                  1;
                return (
                  <div key={rows[0].label} className="space-y-2">
                    {rows.map((r) => (
                      <div key={r.label}>
                        <div className="flex justify-between text-[12px]">
                          <span className="text-text-secondary">{r.label}</span>
                          <span className="tabular-nums text-text">
                            {formatMoney(r.value, {
                              symbol: currency.symbol,
                              decimals: currency.decimalPlaces ?? 2,
                            })}
                          </span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-surface">
                          <div
                            className={`h-full rounded-full ${r.color}`}
                            style={{
                              width: `${(toDecimal(r.value).toNumber() / biggest) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
