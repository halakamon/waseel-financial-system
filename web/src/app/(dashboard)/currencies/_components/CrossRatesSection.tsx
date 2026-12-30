'use client';

import { useMemo, useState } from 'react';
import {
  computeCrossRate,
  formatCrossRate,
  toDecimal,
  type Currency,
  type ExchangeRate,
} from '@shared';
import { ArrowLeftRight } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

interface CrossRatesSectionProps {
  currencies: Currency[];
  latestRates: ExchangeRate[];
}

export function CrossRatesSection({ currencies, latestRates }: CrossRatesSectionProps) {
  const activeCurrencies = useMemo(
    () => currencies.filter((c) => c.isActive),
    [currencies],
  );

  const [selectedId, setSelectedId] = useState<string>('');
  const [unitAmount, setUnitAmount] = useState<string>('1');

  const rateMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of activeCurrencies) {
      if (c.isBase) {
        map.set(c.id, '1');
      } else {
        const latest = latestRates.find((r) => r.quoteCurrencyId === c.id) ?? c.latestRate;
        if (latest?.rate) map.set(c.id, latest.rate);
      }
    }
    return map;
  }, [activeCurrencies, latestRates]);

  if (activeCurrencies.length < 2) return null;

  const selectedCurrency =
    activeCurrencies.find((c) => c.id === selectedId) ??
    activeCurrencies.find((c) => c.isBase) ??
    activeCurrencies[0];

  const selectedRate = rateMap.get(selectedCurrency.id);
  const multiplier = toDecimal(unitAmount).gt(0) ? toDecimal(unitAmount) : toDecimal('1');
  const otherCurrencies = activeCurrencies.filter((c) => c.id !== selectedCurrency.id);

  return (
    <div className="space-y-4">
      <Card
        title="نسب التحويل بين العملات"
        subtitle="اختر أي عملة لمشاهدة قيمتها المقابلة أمام جميع العملات الأخرى تلقائياً"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {activeCurrencies.map((c) => {
                const isSelected = c.id === selectedCurrency.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`rounded-xl border px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-surface text-text-secondary hover:text-text'
                    }`}
                  >
                    {c.code} ({c.symbol})
                  </button>
                );
              })}
            </div>

            <div className="w-40">
              <Input
                label={`المبلغ (${selectedCurrency.code})`}
                type="number"
                step="any"
                min="0"
                dir="ltr"
                value={unitAmount}
                onChange={(e) => setUnitAmount(e.target.value)}
                className="text-left tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {otherCurrencies.map((target) => {
              const targetRate = rateMap.get(target.id);
              const cross = computeCrossRate(selectedRate, targetRate);
              const inverse = computeCrossRate(targetRate, selectedRate);
              const converted = cross ? cross.mul(multiplier) : null;

              return (
                <div
                  key={target.id}
                  className="rounded-xl border border-border bg-surface p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-text">
                      <span>{selectedCurrency.code}</span>
                      <ArrowLeftRight className="h-3.5 w-3.5 text-text-secondary" strokeWidth={1.75} />
                      <span>{target.code}</span>
                    </div>
                    <Badge tone="neutral">{target.name}</Badge>
                  </div>

                  <div className="text-[18px] font-semibold text-text tabular-nums">
                    {converted ? (
                      <>
                        {formatCrossRate(converted)} <span className="text-[14px] text-text-secondary">{target.symbol}</span>
                      </>
                    ) : (
                      <span className="text-[13px] text-text-secondary">السعر غير محدد</span>
                    )}
                  </div>

                  {cross && inverse && (
                    <div className="border-t border-divider pt-2 text-[11px] text-text-secondary tabular-nums space-y-0.5">
                      <div>
                        1 {selectedCurrency.code} = {formatCrossRate(cross)} {target.code}
                      </div>
                      <div>
                        1 {target.code} = {formatCrossRate(inverse)} {selectedCurrency.code}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Full Cross-Rate Matrix */}
      <Card
        title="مصفوفة نسب التحويل الشاملة"
        subtitle="كل صف يمثل قيمة (1) وحدة من عملة الصف مقابل كل عملة في الأعمدة"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-right text-[13px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">1 من / إلى</th>
                {activeCurrencies.map((col) => (
                  <th key={col.id} className="px-4 py-3">
                    {col.code} ({col.symbol})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider tabular-nums">
              {activeCurrencies.map((row) => {
                const rowRate = rateMap.get(row.id);
                return (
                  <tr key={row.id} className="transition-colors hover:bg-surface/60">
                    <td className="px-4 py-3 font-semibold text-text">
                      1 {row.code}
                    </td>
                    {activeCurrencies.map((col) => {
                      if (row.id === col.id) {
                        return (
                          <td key={col.id} className="px-4 py-3 text-text-secondary">
                            —
                          </td>
                        );
                      }
                      const colRate = rateMap.get(col.id);
                      const ratio = computeCrossRate(rowRate, colRate);
                      return (
                        <td key={col.id} className="px-4 py-3 font-medium text-text">
                          {ratio ? formatCrossRate(ratio) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}