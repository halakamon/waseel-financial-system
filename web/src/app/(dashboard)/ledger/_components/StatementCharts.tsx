"use client";

import { useState, type PointerEvent } from "react";
import {
  formatDateOnly,
  formatMoney,
  STATEMENT_ENTRY_META,
  toDecimal,
  type PartyStatement,
  type StatementEntryType,
} from "@shared";

const BOX =
  "rounded-2xl border border-border bg-card p-5 print:break-inside-avoid print:border-neutral-300 print:bg-white print:p-4 print:text-black";
const W = 1000;
const H = 200;

export function StatementCharts({
  statement,
  decimals,
}: {
  statement: PartyStatement;
  decimals: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const { entries } = statement;
  if (entries.length === 0) return null;

  const money = (v: string | number) =>
    formatMoney(v, {
      symbol: statement.currency.symbol,
      decimals,
      showSign: true,
    });

  // الرصيد قبل أول قيد ثم بعد كل قيد
  const points = [
    {
      date: statement.period.from ?? entries[0].date,
      balance: statement.openingBalance,
    },
    ...entries.map((e) => ({ date: e.date, balance: e.runningBalance })),
  ];
  const times = points.map((p) => new Date(p.date).getTime());
  const values = points.map((p) => toDecimal(p.balance).toNumber());
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const span = times[times.length - 1] - times[0] || 1;

  // الزمن من اليمين إلى اليسار
  const x = (i: number) => W - ((times[i] - times[0]) / span) * W;
  const y = (v: number) => 8 + ((max - v) / range) * (H - 16);
  const zero = y(0);
  const line = values
    .map((v, i) => (i === 0 ? `M${x(0)},${y(v)}` : `H${x(i)}V${y(v)}`))
    .join("");
  const area = `${line}V${zero}H${x(0)}Z`;

  function handleMove(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = ((rect.right - e.clientX) / rect.width) * W;
    let nearest = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(W - x(i) - at) <= Math.abs(W - x(nearest) - at)) nearest = i;
    }
    setActive(nearest);
  }

  const shown =
    active !== null && active < points.length ? active : points.length - 1;

  // صافي أثر كل نوع قيد على الرصيد
  const byType = new Map<StatementEntryType, number>();
  for (const e of entries) {
    const delta = toDecimal(e.debit).minus(toDecimal(e.credit)).toNumber();
    byType.set(e.type, (byType.get(e.type) ?? 0) + delta);
  }
  const movements = [...byType].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const biggest = Math.max(...movements.map(([, v]) => Math.abs(v))) || 1;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 print:grid-cols-1">
      <div className={`${BOX} lg:col-span-2 print:col-span-1`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[14px] font-semibold">حركة الرصيد</h3>
          <div className="text-[12px] tabular-nums text-text-secondary print:hidden">
            {formatDateOnly(points[shown].date)}:{" "}
            <strong className="text-text">
              {money(points[shown].balance)}
            </strong>
          </div>
        </div>
        <div
          className="relative mt-3"
          onPointerMove={handleMove}
          onPointerLeave={() => setActive(null)}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block h-48 w-full"
            role="img"
            aria-label="حركة الرصيد خلال الفترة"
          >
            <clipPath id="above-zero">
              <rect width={W} height={zero} />
            </clipPath>
            <clipPath id="below-zero">
              <rect y={zero} width={W} height={H - zero} />
            </clipPath>
            <path
              d={area}
              clipPath="url(#above-zero)"
              className="fill-success/20"
            />
            <path
              d={area}
              clipPath="url(#below-zero)"
              className="fill-error/20"
            />
            <line
              x1="0"
              x2={W}
              y1={zero}
              y2={zero}
              className="stroke-outline"
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={line}
              fill="none"
              className="stroke-primary"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            {active !== null && (
              <line
                x1={x(shown)}
                x2={x(shown)}
                y1="0"
                y2={H}
                className="stroke-text-secondary print:hidden"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        </div>
        <div className="mt-2 flex justify-between text-[11px] tabular-nums text-text-secondary print:text-neutral-600">
          <span>{formatDateOnly(points[0].date)}</span>
          <span>
            أعلى: {money(max)} | أدنى: {money(min)}
          </span>
          <span>{formatDateOnly(points[points.length - 1].date)}</span>
        </div>
      </div>

      <div className={BOX}>
        <h3 className="text-[14px] font-semibold">
          أثر أنواع القيود على الرصيد
        </h3>
        <ul className="mt-3 space-y-3">
          {movements.map(([type, value]) => (
            <li key={type}>
              <div className="flex justify-between gap-2 text-[12px]">
                <span>{STATEMENT_ENTRY_META[type].ar}</span>
                <span className="tabular-nums" dir="ltr">
                  {money(value)}
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-surface [print-color-adjust:exact] print:bg-neutral-100">
                <div
                  className={`h-full rounded-full [print-color-adjust:exact] ${value >= 0 ? "bg-success" : "bg-error"}`}
                  style={{ width: `${(Math.abs(value) / biggest) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
