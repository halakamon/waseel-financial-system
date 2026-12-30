"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  formatCrossRate,
  formatDateOnly,
  formatDateTime,
  formatMoney,
  POSITION_META,
  STATEMENT_ENTRY_META,
  toDecimal,
  WaseelApiError,
  type PartyStatement,
} from "@shared";
import { getDomainLabel } from "@/lib/domain-options";
import { useReferenceStore, waseelApi } from "@/lib/platform";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatementCharts } from "./StatementCharts";

export interface StatementRequest {
  partyId: string;
  currencyId: string;
  from: string;
  to: string;
  tick: number;
}

interface StatementTabProps {
  partyId: string;
  currencyId: string;
  from: string;
  to: string;
  request: StatementRequest | null;
  onPartyChange: (id: string) => void;
  onCurrencyChange: (id: string) => void;
  onFromChange: (val: string) => void;
  onToChange: (val: string) => void;
  onRequestSubmit: (req: StatementRequest) => void;
  onPrintableChange: (ready: boolean) => void;
}

export function StatementTab({
  partyId,
  currencyId,
  from,
  to,
  request,
  onPartyChange,
  onCurrencyChange,
  onFromChange,
  onToChange,
  onRequestSubmit,
  onPrintableChange,
}: StatementTabProps) {
  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies);

  const [statement, setStatement] = useState<PartyStatement | null>(null);
  const [loading, setLoading] = useState(() => Boolean(request));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!request) return;
    const req = request;
    let cancelled = false;

    async function loadStatement() {
      try {
        const data = await waseelApi.ledger.getPartyStatement(req.partyId, {
          currencyId: req.currencyId,
          from: req.from
            ? new Date(`${req.from}T00:00:00.000Z`).toISOString()
            : undefined,
          to: req.to
            ? new Date(`${req.to}T23:59:59.999Z`).toISOString()
            : undefined,
        });
        if (cancelled) return;
        setStatement(data);
        setError(null);
        onPrintableChange(true);
      } catch (err) {
        if (cancelled) return;
        setStatement(null);
        setError(
          err instanceof WaseelApiError ? err.message : "تعذر جلب كشف الحساب",
        );
        onPrintableChange(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadStatement();
    return () => {
      cancelled = true;
    };
  }, [request, onPrintableChange]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!partyId || !currencyId) {
      setError("يرجى اختيار الطرف والعملة لعرض كشف الحساب");
      return;
    }
    setError(null);
    setLoading(true);
    onRequestSubmit({ partyId, currencyId, from, to, tick: Date.now() });
  }

  const decimals = statement?.currency.decimalPlaces ?? 2;

  return (
    <div className="space-y-6">
      <Card className="print:hidden">
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end"
        >
          <div className="md:col-span-4">
            <Select
              label="الطرف"
              value={partyId}
              onChange={(e) => onPartyChange(e.target.value)}
            >
              <option value="">اختر الطرف</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-2">
            <Select
              label="العملة"
              value={currencyId}
              onChange={(e) => onCurrencyChange(e.target.value)}
            >
              <option value="">اختر العملة</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-2">
            <Input
              label="من تاريخ"
              type="date"
              dir="ltr"
              value={from}
              onChange={(e) => onFromChange(e.target.value)}
              className="text-left tabular-nums"
            />
          </div>

          <div className="md:col-span-2">
            <Input
              label="إلى تاريخ"
              type="date"
              dir="ltr"
              value={to}
              onChange={(e) => onToChange(e.target.value)}
              className="text-left tabular-nums"
            />
          </div>

          <div className="md:col-span-2">
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              className="w-full"
            >
              عرض الكشف
            </Button>
          </div>
        </form>
      </Card>

      {error && <Alert tone="error" message={error} />}

      {!statement && !loading && !error && (
        <Card className="print:hidden">
          <p className="text-[14px] text-text-secondary">
            اختر الطرف والعملة (ونطاق التاريخ اختيارياً) ثم اضغط{" "}
            <strong>عرض الكشف</strong> لتوليد كشف الحساب القابل للطباعة.
          </p>
        </Card>
      )}

      {statement && (
        <div className="space-y-4 print:space-y-3">
          <div className="rounded-2xl border border-border bg-card p-5 print:rounded-none print:border print:border-neutral-300 print:bg-white print:p-4 print:text-black">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-divider pb-4 print:border-neutral-300">
              <div>
                <div className="text-[18px] font-semibold text-text print:text-black">
                  وصيل — كشف حساب
                </div>
                <div className="mt-1 text-[15px] font-medium text-text print:text-black">
                  {statement.party.name}{" "}
                  <span className="text-[13px] text-text-secondary tabular-nums print:text-neutral-600">
                    ({statement.party.code} •{" "}
                    {getDomainLabel(statement.party.type)})
                  </span>
                </div>
              </div>
              <div className="text-left text-[12px] text-text-secondary tabular-nums print:text-neutral-700">
                <div>
                  العملة:{" "}
                  <strong className="text-text print:text-black">
                    {statement.currency.name} ({statement.currency.code})
                  </strong>
                </div>
                <div>
                  الفترة:{" "}
                  {statement.period.from
                    ? formatDateOnly(statement.period.from)
                    : "من البداية"}{" "}
                  —{" "}
                  {statement.period.to
                    ? formatDateOnly(statement.period.to)
                    : "حتى الآن"}
                </div>
                <div>عدد القيود: {statement.entryCount}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
              <div className="rounded-xl border border-border bg-surface p-3 print:border-neutral-300 print:bg-neutral-50">
                <div className="text-[11px] text-text-secondary print:text-neutral-600">
                  الرصيد الافتتاحي
                </div>
                <div className="mt-1 text-[16px] font-semibold text-text print:text-black">
                  {formatMoney(statement.openingBalance, {
                    symbol: statement.currency.symbol,
                    decimals,
                    showSign: true,
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface p-3 print:border-neutral-300 print:bg-neutral-50">
                <div className="text-[11px] text-text-secondary print:text-neutral-600">
                  إجمالي المدين (عليه)
                </div>
                <div className="mt-1 text-[16px] font-semibold text-text print:text-black">
                  {formatMoney(statement.totalDebit, {
                    symbol: statement.currency.symbol,
                    decimals,
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface p-3 print:border-neutral-300 print:bg-neutral-50">
                <div className="text-[11px] text-text-secondary print:text-neutral-600">
                  إجمالي الدائن (له)
                </div>
                <div className="mt-1 text-[16px] font-semibold text-success print:text-black">
                  {formatMoney(statement.totalCredit, {
                    symbol: statement.currency.symbol,
                    decimals,
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface p-3 print:border-neutral-300 print:bg-neutral-50">
                <div className="flex items-center justify-between gap-1 text-[11px] text-text-secondary print:text-neutral-600">
                  <span>الرصيد الختامي</span>
                  <span className="font-medium">
                    {POSITION_META[statement.position].ar}
                  </span>
                </div>
                <div
                  className={`mt-1 text-[16px] font-semibold print:text-black ${
                    toDecimal(statement.closingBalance).isZero()
                      ? "text-text"
                      : toDecimal(statement.closingBalance).isPositive()
                        ? "text-success"
                        : "text-error"
                  }`}
                >
                  {formatMoney(statement.closingBalance, {
                    symbol: statement.currency.symbol,
                    decimals,
                    showSign: true,
                  })}
                </div>
              </div>
            </div>
          </div>

          <StatementCharts statement={statement} decimals={decimals} />

          <div className="overflow-hidden rounded-2xl border border-border bg-card print:rounded-none print:border-neutral-300 print:bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-right text-[13px] print:min-w-0 print:text-[11px] print:text-black">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary print:border-neutral-300 print:bg-neutral-100 print:text-neutral-800">
                    <th className="px-3.5 py-3">التاريخ</th>
                    <th className="px-3.5 py-3">المرجع</th>
                    <th className="px-3.5 py-3">البيان والطرف المقابل</th>
                    <th className="px-3.5 py-3">مدين (عليه)</th>
                    <th className="px-3.5 py-3">دائن (له)</th>
                    <th className="px-3.5 py-3">الرصيد التراكمي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider print:divide-neutral-200">
                  {statement.entries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-text-secondary print:text-neutral-600"
                      >
                        لا توجد قيود خلال الفترة المحددة.
                      </td>
                    </tr>
                  ) : (
                    statement.entries.map((entry) => {
                      const meta = STATEMENT_ENTRY_META[entry.type];
                      const debitDec = toDecimal(entry.debit);
                      const creditDec = toDecimal(entry.credit);
                      const runDec = toDecimal(entry.runningBalance);

                      return (
                        <tr
                          key={entry.id}
                          className="transition-colors hover:bg-surface/60 print:hover:bg-transparent"
                        >
                          <td className="px-3.5 py-2.5 text-text-secondary tabular-nums print:text-neutral-700">
                            {formatDateTime(entry.date)}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-text tabular-nums print:text-black">
                            {entry.referenceNo}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="print:hidden">
                                <Badge tone={meta.tone}>{meta.ar}</Badge>
                              </span>
                              <span className="hidden font-medium print:inline">
                                {meta.ar}
                              </span>
                              {entry.counterpartyName && (
                                <span className="text-text print:text-black">
                                  — {entry.counterpartyName}
                                </span>
                              )}
                            </div>
                            {entry.conversion && (
                              <div className="mt-0.5 text-[12px] text-text tabular-nums print:text-black">
                                من{" "}
                                <bdi dir="ltr">
                                  {formatMoney(entry.conversion.fromAmount, {
                                    symbol: entry.conversion.fromCurrencyCode,
                                    decimals: entry.conversion.fromDecimals,
                                  })}
                                </bdi>{" "}
                                إلى{" "}
                                <bdi dir="ltr">
                                  {formatMoney(entry.conversion.toAmount, {
                                    symbol: entry.conversion.toCurrencyCode,
                                    decimals: entry.conversion.toDecimals,
                                  })}
                                </bdi>{" "}
                                — سعر الصرف{" "}
                                <bdi dir="ltr">
                                  {formatCrossRate(entry.conversion.rate)}
                                </bdi>
                              </div>
                            )}
                            {(entry.senderFullName ||
                              entry.receiverFullName) && (
                              <div className="mt-0.5 text-[11px] text-text-secondary print:text-neutral-700">
                                المرسل: {entry.senderFullName || "—"} • المستلم:{" "}
                                {entry.receiverFullName || "—"}
                              </div>
                            )}
                            {entry.notes && (
                              <div className="mt-0.5 text-[11px] text-text-secondary print:text-neutral-600">
                                {entry.notes}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-text tabular-nums print:text-black">
                            {debitDec.gt(0)
                              ? formatMoney(entry.debit, { decimals })
                              : "—"}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-success tabular-nums print:text-black">
                            {creditDec.gt(0)
                              ? formatMoney(entry.credit, { decimals })
                              : "—"}
                          </td>
                          <td
                            className={`px-3.5 py-2.5 font-semibold tabular-nums print:text-black ${
                              runDec.isZero()
                                ? "text-text"
                                : runDec.isPositive()
                                  ? "text-success"
                                  : "text-error"
                            }`}
                          >
                            {formatMoney(entry.runningBalance, {
                              symbol: statement.currency.symbol,
                              decimals,
                              showSign: true,
                            })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
