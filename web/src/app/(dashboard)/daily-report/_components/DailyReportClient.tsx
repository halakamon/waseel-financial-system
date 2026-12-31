"use client";

import { useEffect, useState } from "react";
import {
  CASH_COUNT_STATUS_META,
  formatDateTime,
  formatMoney,
  toDecimal,
  WaseelApiError,
  type DailyReport,
} from "@shared";
import { waseelApi } from "@/lib/platform";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

type Line = Exclude<
  keyof DailyReport["currencies"][number],
  "currencyId" | "currencyCode" | "decimalPlaces"
>;

const LINES: Array<[Line, string]> = [
  ["opening", "رصيد أول اليوم"],
  ["receipts", "قبض نقدي (+)"],
  ["payouts", "دفع نقدي (−)"],
  ["exchangeIn", "صرف: داخل الصندوق (+)"],
  ["exchangeOut", "صرف: خارج من الصندوق (−)"],
  ["reversals", "إلغاء حركات من أيام سابقة"],
  ["countDifference", "فرق الجرد المعتمد"],
  ["other", "حركات متأخرة سُجلت بعد الجرد"],
  ["closing", "رصيد آخر اليوم"],
];
const SIGNED: Line[] = ["reversals", "countDifference", "other"];

/** YYYY-MM-DD on this computer's clock */
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

const tone = (v: string) =>
  toDecimal(v).isZero()
    ? "text-text"
    : toDecimal(v).isPositive()
      ? "text-success"
      : "text-error";

export default function DailyReportClient() {
  const [date, setDate] = useState(today);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    report?: DailyReport;
    error?: string;
  }>();
  const key = `${date}:${tick}`;
  const current = result?.key === key ? result : undefined;
  const report = current?.report;

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    waseelApi.cashCounts
      .getDailyReport({
        from: new Date(`${date}T00:00:00`).toISOString(),
        to: new Date(`${date}T23:59:59.999`).toISOString(),
      })
      .then((data) => {
        if (!cancelled) setResult({ key, report: data });
      })
      .catch((err) => {
        const error =
          err instanceof WaseelApiError ? err.message : "تعذر جلب التقرير";
        if (!cancelled) setResult({ key, error });
      });
    return () => {
      cancelled = true;
    };
  }, [date, key]);

  const lines = LINES.filter(
    ([line]) =>
      line !== "other" ||
      report?.currencies.some((c) => !toDecimal(c.other).isZero()),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold">تقرير الملخص اليومي</h1>
          <p className="text-[13px] text-text-secondary">
            حركة الصندوق النقدي ليوم {date}
          </p>
        </div>
        <div className="flex items-end gap-2 print:hidden">
          <Input
            label="اليوم"
            type="date"
            dir="ltr"
            value={date}
            max={today()}
            onChange={(e) => setDate(e.target.value)}
          />
          <Button onClick={() => setTick((t) => t + 1)}>تحديث</Button>
          <Button
            variant="primary"
            disabled={!report}
            onClick={() => window.print()}
          >
            طباعة
          </Button>
        </div>
      </div>

      {current?.error && <Alert tone="error" message={current.error} />}
      {date && !current && (
        <p className="text-[13px] text-text-secondary">جارٍ التحميل...</p>
      )}

      {report && (
        <>
          <Card title="الحركة حسب العملة" noPadding>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b border-border bg-surface text-text-secondary">
                    <th className="px-4 py-2.5">البيان</th>
                    {report.currencies.map((c) => (
                      <th key={c.currencyId} className="px-4 py-2.5">
                        {c.currencyCode}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines.map(([line, label]) => (
                    <tr
                      key={line}
                      className={line === "closing" ? "font-semibold" : ""}
                    >
                      <td className="px-4 py-2.5">{label}</td>
                      {report.currencies.map((c) => (
                        <td
                          key={c.currencyId}
                          className={`px-4 py-2.5 ${SIGNED.includes(line) ? tone(c[line]) : ""}`}
                        >
                          <bdi dir="ltr">
                            {formatMoney(c[line], {
                              decimals: c.decimalPlaces,
                              showSign: SIGNED.includes(line),
                            })}
                          </bdi>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="الجرد وفروقاته">
            {report.counts.length === 0 && (
              <p className="text-[13px] text-text-secondary">
                لم يُسجل أي جرد في هذا اليوم.
              </p>
            )}
            <div className="space-y-4">
              {report.counts.map((n) => (
                <div key={n.id} className="overflow-x-auto">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px]">
                    <strong>{n.referenceNo}</strong>
                    <Badge tone={CASH_COUNT_STATUS_META[n.status].tone}>
                      {CASH_COUNT_STATUS_META[n.status].ar}
                    </Badge>
                    <span className="text-text-secondary">
                      {formatDateTime(n.countedAt)}، {n.createdBy}
                    </span>
                  </div>
                  <table className="w-full text-right text-[13px] tabular-nums">
                    <thead>
                      <tr className="border-b border-border text-text-secondary">
                        <th className="py-1.5">العملة</th>
                        <th className="py-1.5">المتوقع</th>
                        <th className="py-1.5">الفعلي</th>
                        <th className="py-1.5">الفرق</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {n.items.map((i) => (
                        <tr key={i.currencyCode}>
                          <td className="py-1.5">{i.currencyCode}</td>
                          <td className="py-1.5">
                            {formatMoney(i.expected, {
                              decimals: i.decimalPlaces,
                            })}
                          </td>
                          <td className="py-1.5">
                            {formatMoney(i.actual, {
                              decimals: i.decimalPlaces,
                            })}
                          </td>
                          <td
                            className={`py-1.5 font-semibold ${tone(i.variance)}`}
                          >
                            <bdi dir="ltr">
                              {formatMoney(i.variance, {
                                decimals: i.decimalPlaces,
                                showSign: true,
                              })}
                            </bdi>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
