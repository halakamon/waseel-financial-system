'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  formatMoney,
  hasPermission,
  toDecimal,
  type FinancialSummary,
  WaseelApiError,
} from '@shared';
import {
  AlertCircle,
  ArrowLeftRight,
  Banknote,
  BookOpenText,
  FileCheck2,
  RefreshCw,
} from 'lucide-react';
import { useAuthStore, waseelApi } from '@/lib/platform';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';

export default function DashboardHomePage() {
  const user = useAuthStore((s) => s.user);
  const canReadLedger = hasPermission(user, 'ledger:read');

  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [selectedCurrencyId, setSelectedCurrencyId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(canReadLedger);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!canReadLedger) return;
    setLoading(true);
    setError(null);
    try {
      const data = await waseelApi.ledger.getSummary();
      setSummary(data);
      setSelectedCurrencyId((prev) => {
        if (prev && data.byCurrency.some((c) => c.currency.id === prev)) return prev;
        return data.byCurrency[0]?.currency.id ?? '';
      });
    } catch (err) {
      setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل ملخص النظام المالي');
    } finally {
      setLoading(false);
    }
  }, [canReadLedger]);

  useEffect(() => {
    if (!canReadLedger) return;
    let cancelled = false;

    async function run() {
      try {
        const data = await waseelApi.ledger.getSummary();
        if (cancelled) return;
        setSummary(data);
        setSelectedCurrencyId(data.byCurrency[0]?.currency.id ?? '');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل ملخص النظام المالي');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [canReadLedger]);

  const activeCurrency =
    summary?.byCurrency.find((c) => c.currency.id === selectedCurrencyId) ??
    summary?.byCurrency[0] ??
    null;

  const netDecimal = activeCurrency ? toDecimal(activeCurrency.balances.netPosition) : null;
  const netColor =
    !netDecimal || netDecimal.isZero()
      ? 'text-text'
      : netDecimal.isPositive()
        ? 'text-success'
        : 'text-error';

  return (
    <div className="space-y-6">
      <PageHeader
        title="لوحة التحكم"
        subtitle="نظرة عامة مباشرة على الحوالات والدفعات والأرصدة"
        action={
          canReadLedger ? (
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
              onClick={() => void loadSummary()}
            >
              تحديث
            </Button>
          ) : null
        }
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-error/40 bg-error-tint px-4 py-3 text-[13px] text-error">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {canReadLedger && summary && summary.byCurrency.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {summary.byCurrency.map((entry) => {
              const selected = entry.currency.id === activeCurrency?.currency.id;
              return (
                <button
                  key={entry.currency.id}
                  type="button"
                  onClick={() => setSelectedCurrencyId(entry.currency.id)}
                  className={`rounded-xl border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-primary/40 bg-primary-tint text-primary'
                      : 'border-border bg-surface text-text-secondary hover:text-text'
                  }`}
                >
                  {entry.currency.code} ({entry.currency.symbol})
                </button>
              );
            })}
          </div>

          {activeCurrency && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Card>
                <div className="text-[12px] text-text-secondary">حجم الحوالات</div>
                <div className="mt-2 text-[22px] font-semibold leading-7 text-text tabular-nums">
                  {formatMoney(activeCurrency.transfers.volume, {
                    symbol: activeCurrency.currency.symbol,
                    decimals: activeCurrency.currency.decimalPlaces ?? 2,
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-divider pt-2 text-[12px] text-text-secondary tabular-nums">
                  <span>العدد: {activeCurrency.transfers.count}</span>
                  <span className="text-warning">مفتوحة: {activeCurrency.transfers.openCount}</span>
                </div>
              </Card>

              <Card>
                <div className="text-[12px] text-text-secondary">المقبوضات / المدفوعات</div>
                <div className="mt-2 text-[22px] font-semibold leading-7 text-success tabular-nums">
                  {formatMoney(activeCurrency.payments.receiptVolume, {
                    symbol: activeCurrency.currency.symbol,
                    decimals: activeCurrency.currency.decimalPlaces ?? 2,
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-divider pt-2 text-[12px] text-text-secondary tabular-nums">
                  <span>قبض: {activeCurrency.payments.receiptCount}</span>
                  <span>
                    دفع:{' '}
                    {formatMoney(activeCurrency.payments.payoutVolume, {
                      symbol: activeCurrency.currency.symbol,
                      decimals: activeCurrency.currency.decimalPlaces ?? 2,
                    })}
                  </span>
                </div>
              </Card>

              <Card>
                <div className="text-[12px] text-text-secondary">الذمم المدينة (لنا)</div>
                <div className="mt-2 text-[22px] font-semibold leading-7 text-success tabular-nums">
                  {formatMoney(activeCurrency.balances.totalReceivables, {
                    symbol: activeCurrency.currency.symbol,
                    decimals: activeCurrency.currency.decimalPlaces ?? 2,
                  })}
                </div>
                <div className="mt-2 space-y-0.5 border-t border-divider pt-2 text-[12px] text-text-secondary tabular-nums">
                  <div>
                    صافي العمولات:{' '}
                    <strong className="text-text">
                      {formatMoney(activeCurrency.transfers.netFees ?? activeCurrency.transfers.totalFees, {
                        symbol: activeCurrency.currency.symbol,
                        decimals: activeCurrency.currency.decimalPlaces ?? 2,
                        showSign: true,
                      })}
                    </strong>
                  </div>
                  {(activeCurrency.transfers.feesForSystem || activeCurrency.transfers.feesBySystem) && (
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="text-success">
                        للنظام:{' '}
                        {formatMoney(activeCurrency.transfers.feesForSystem ?? '0', {
                          symbol: activeCurrency.currency.symbol,
                          decimals: activeCurrency.currency.decimalPlaces ?? 2,
                        })}
                      </span>
                      <span className="text-warning">
                        من النظام:{' '}
                        {formatMoney(activeCurrency.transfers.feesBySystem ?? '0', {
                          symbol: activeCurrency.currency.symbol,
                          decimals: activeCurrency.currency.decimalPlaces ?? 2,
                        })}
                      </span>
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <div className="text-[12px] text-text-secondary">الالتزامات وصافي المركز</div>
                <div className={`mt-2 text-[22px] font-semibold leading-7 tabular-nums ${netColor}`}>
                  {formatMoney(activeCurrency.balances.netPosition, {
                    symbol: activeCurrency.currency.symbol,
                    decimals: activeCurrency.currency.decimalPlaces ?? 2,
                    showSign: true,
                  })}
                </div>
                <div className="mt-2 border-t border-divider pt-2 text-[12px] text-error tabular-nums">
                  دائن علينا:{' '}
                  {formatMoney(activeCurrency.balances.totalPayables, {
                    symbol: activeCurrency.currency.symbol,
                    decimals: activeCurrency.currency.decimalPlaces ?? 2,
                  })}
                </div>
              </Card>
            </div>
          )}
        </>
      )}

      {canReadLedger && !loading && summary && summary.byCurrency.length === 0 && (
        <Card>
          <p className="text-[14px] text-text-secondary">لا توجد حركات مالية مسجلة حتى الآن.</p>
        </Card>
      )}

      <Card title="اختصارات سريعة" noPadding>
        <div className="divide-y divide-divider">
          {[
            {
              href: '/transfers',
              label: 'إدارة الحوالات',
              desc: 'إنشاء ومتابعة الحوالات وحالة التسوية',
              icon: ArrowLeftRight,
            },
            {
              href: '/payments',
              label: 'سندات القبض والدفع',
              desc: 'تسجيل الدفعات وتوزيعها على الحوالات',
              icon: Banknote,
            },
            {
              href: '/settlements',
              label: 'اعتماد التسويات',
              desc: 'اقتراح، مراجعة، واعتماد التسويات المالية',
              icon: FileCheck2,
            },
            {
              href: '/ledger',
              label: 'الأرصدة وكشف الحساب',
              desc: 'عرض كشف حساب مفصّل وقابل للطباعة لكل طرف',
              icon: BookOpenText,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-text-secondary">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <div className="text-[14px] font-medium text-text">{item.label}</div>
                    <div className="text-[12px] text-text-secondary">{item.desc}</div>
                  </div>
                </div>
                <span className="text-[12px] text-text-secondary">فتح</span>
              </Link>
            );
          })}
        </div>
      </Card>
    </div>
  );
}