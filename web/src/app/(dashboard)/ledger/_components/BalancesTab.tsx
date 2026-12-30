'use client';

import { useEffect, useState } from 'react';
import {
  formatMoney,
  POSITION_META,
  toDecimal,
  useDebouncedValue,
  WaseelApiError,
  type BalanceCurrencyTotal,
  type BalanceItem,
} from '@shared';
import { BookOpenText, Search } from 'lucide-react';
import { getDomainLabel } from '@/lib/domain-options';
import { useReferenceStore, waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';

interface BalancesTabProps {
  reloadTick: number;
  onOpenStatement: (item: BalanceItem) => void;
}

export function BalancesTab({ reloadTick, onOpenStatement }: BalancesTabProps) {
  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [partyId, setPartyId] = useState('');
  const [currencyId, setCurrencyId] = useState('');
  const [nonZeroOnly, setNonZeroOnly] = useState(true);

  const [items, setItems] = useState<BalanceItem[]>([]);
  const [totalsByCurrency, setTotalsByCurrency] = useState<BalanceCurrencyTotal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadBalances() {
      try {
        const res = await waseelApi.ledger.getBalances({
          partyId: partyId || undefined,
          currencyId: currencyId || undefined,
          search: debouncedSearch.trim() || undefined,
          nonZeroOnly: nonZeroOnly || undefined,
        });
        if (cancelled) return;
        setItems(res.items);
        setTotalsByCurrency(res.totalsByCurrency);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل الأرصدة');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadBalances();
    return () => {
      cancelled = true;
    };
  }, [partyId, currencyId, debouncedSearch, nonZeroOnly, reloadTick]);

  return (
    <div className="space-y-6">
      {error && <Alert tone="error" message={error} />}

      {totalsByCurrency.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {totalsByCurrency.map((tot) => {
            const netDec = toDecimal(tot.netPosition);
            const netColor = netDec.isZero()
              ? 'text-text'
              : netDec.isPositive()
                ? 'text-success'
                : 'text-error';

            return (
              <Card key={tot.currencyId}>
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-text">
                    {tot.currencyCode} ({tot.currencySymbol})
                  </span>
                  <Badge tone={netDec.isZero() ? 'neutral' : netDec.isPositive() ? 'success' : 'danger'}>
                    صافي المركز
                  </Badge>
                </div>
                <div className={`mt-2 text-[22px] font-semibold leading-7 tabular-nums ${netColor}`}>
                  {formatMoney(tot.netPosition, {
                    symbol: tot.currencySymbol,
                    decimals: 2,
                    showSign: true,
                  })}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-divider pt-2.5 text-[12px] tabular-nums">
                  <div>
                    <div className="text-text-secondary">لنا (مدينون)</div>
                    <div className="font-medium text-success">
                      {formatMoney(tot.totalReceivables, { symbol: tot.currencySymbol })}
                    </div>
                  </div>
                  <div>
                    <div className="text-text-secondary">علينا (دائنون)</div>
                    <div className="font-medium text-error">
                      {formatMoney(tot.totalPayables, { symbol: tot.currencySymbol })}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
              بحث عن طرف
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLoading(true);
                }}
                placeholder="الاسم أو الرمز..."
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <Select
              label="الطرف"
              value={partyId}
              onChange={(e) => {
                setPartyId(e.target.value);
                setLoading(true);
              }}
            >
              <option value="">جميع الأطراف</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-3">
            <Select
              label="العملة"
              value={currencyId}
              onChange={(e) => {
                setCurrencyId(e.target.value);
                setLoading(true);
              }}
            >
              <option value="">جميع العملات</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-2">
            <label className="flex h-11 items-center justify-between rounded-xl border border-border bg-surface px-3 text-[13px] text-text cursor-pointer">
              <span>غير الصفرية فقط</span>
              <input
                type="checkbox"
                checked={nonZeroOnly}
                onChange={(e) => {
                  setNonZeroOnly(e.target.checked);
                  setLoading(true);
                }}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
        </div>
      </Card>

      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">الطرف</th>
                <th className="px-4 py-3">النوع</th>
                <th className="px-4 py-3">العملة</th>
                <th className="px-4 py-3">الرصيد الصافي</th>
                <th className="px-4 py-3">المركز</th>
                <th className="px-4 py-3 text-left">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل الأرصدة...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد أرصدة مطابقة للفلاتر الحالية.
                  </td>
                </tr>
              ) : (
                items.map((b) => {
                  const val = toDecimal(b.netBalance);
                  const posMeta = POSITION_META[b.position];
                  const colorClass = val.isZero()
                    ? 'text-text'
                    : val.isPositive()
                      ? 'text-success'
                      : 'text-error';

                  return (
                    <tr
                      key={[b.partyId, b.currencyId].join('-')}
                      className="transition-colors hover:bg-surface/60"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-text">{b.partyName}</div>
                        <div className="text-[12px] text-text-secondary tabular-nums">
                          {b.partyCode}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone="neutral">{getDomainLabel(b.partyType)}</Badge>
                      </td>
                      <td className="px-4 py-3 font-medium text-text">
                        {b.currencyCode} ({b.currencySymbol})
                      </td>
                      <td className={`px-4 py-3 font-semibold tabular-nums ${colorClass}`}>
                        {formatMoney(b.netBalance, {
                          symbol: b.currencySymbol,
                          decimals: 2,
                          showSign: true,
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={posMeta.tone}>{posMeta.ar}</Badge>
                      </td>
                      <td className="px-4 py-3 text-left">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenStatement(b)}
                          icon={<BookOpenText className="h-3.5 w-3.5" strokeWidth={1.75} />}
                        >
                          كشف الحساب
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}