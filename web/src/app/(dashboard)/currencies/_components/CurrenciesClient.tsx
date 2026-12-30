'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  createCurrencySchema,
  formatDateTime,
  formatMoney,
  hasPermission,
  manualRateSchema,
  usePagination,
  WaseelApiError,
  type Currency,
  type ExchangeRate,
  type PaginationMeta,
  type RateSyncPreviewResponse,
} from '@shared';
import {
  ArrowUpDown,
  CloudDownload,
  Edit3,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { getDomainLabel, RATE_SOURCE_OPTIONS } from '@/lib/domain-options';
import { useAuthStore, useReferenceStore, waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { CrossRatesSection } from './CrossRatesSection';
import { RateSyncPreviewModal } from './RateSyncPreviewModal';

type TabKey = 'currencies' | 'history';

export default function CurrenciesPage() {
  const user = useAuthStore((s) => s.user);
  const canManageCurrencies = hasPermission(user, 'currencies:manage');
  const canSyncRates = hasPermission(user, 'rates:sync');
  const canManualRate = hasPermission(user, 'rates:manual');

  const [activeTab, setActiveTab] = useState<TabKey>('currencies');
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [latestRates, setLatestRates] = useState<ExchangeRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncingCurrencyId, setSyncingCurrencyId] = useState<string | null>(null);
  const [syncPreview, setSyncPreview] = useState<RateSyncPreviewResponse | null>(null);
  const [syncPreselectId, setSyncPreselectId] = useState<string | null>(null);
  const [syncModalKey, setSyncModalKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Rate history state
  const { page, limit, setPage, resetPage } = usePagination(1, 20);
  const [historyCurrencyId, setHistoryCurrencyId] = useState('');
  const [historySource, setHistorySource] = useState('');
  const [historyItems, setHistoryItems] = useState<ExchangeRate[]>([]);
  const [historyMeta, setHistoryMeta] = useState<PaginationMeta | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Create currency modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    code: '',
    name: '',
    symbol: '',
    decimalPlaces: '2',
  });
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createApiError, setCreateApiError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Edit currency modal
  const [editingCurrency, setEditingCurrency] = useState<Currency | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    symbol: '',
    decimalPlaces: '2',
    isActive: true,
    buyRate: '',
    sellRate: '',
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  // Manual rate modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({ quoteCurrencyId: '', rate: '' });
  const [manualErrors, setManualErrors] = useState<Record<string, string>>({});
  const [manualApiError, setManualApiError] = useState<string | null>(null);
  const [savingRate, setSavingRate] = useState(false);

  // Load currencies & latest rates
  useEffect(() => {
    let cancelled = false;

    async function loadCurrencies() {
      try {
        const [list, latest] = await Promise.all([
          waseelApi.currencies.list(),
          waseelApi.currencies.getLatestRates(),
        ]);
        if (cancelled) return;
        setCurrencies(list);
        setLatestRates(latest);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل العملات وأسعار الصرف');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCurrencies();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // Load rate history
  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      try {
        const res = await waseelApi.currencies.getRateHistory({
          page,
          limit,
          quoteCurrencyId: historyCurrencyId || undefined,
          source: historySource || undefined,
        });
        if (cancelled) return;
        setHistoryItems(res.items);
        setHistoryMeta(res.meta);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل سجل أسعار الصرف');
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    }

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [page, limit, historyCurrencyId, historySource, reloadTick]);

  function triggerReload() {
    setLoading(true);
    setHistoryLoading(true);
    setReloadTick((t) => t + 1);
  }

  const baseCurrency = currencies.find((c) => c.isBase) ?? null;
  const nonBaseCurrencies = currencies.filter((c) => !c.isBase && c.isActive);

  function findLatestRate(currencyId: string): ExchangeRate | undefined {
    return latestRates.find((r) => r.quoteCurrencyId === currencyId);
  }

  function findCurrencyById(currencyId: string): Currency | undefined {
    return currencies.find((c) => c.id === currencyId);
  }

  async function handleSyncExternalRates(preselectCurrencyId?: string) {
    setSyncing(true);
    setSyncingCurrencyId(preselectCurrencyId ?? null);
    setError(null);
    setSuccessMsg(null);
    try {
      const preview = await waseelApi.currencies.previewSyncRates();
      setSyncPreview(preview);
      setSyncPreselectId(preselectCurrencyId ?? null);
      setSyncModalKey((k) => k + 1);
    } catch (err) {
      setError(
        err instanceof WaseelApiError
          ? err.message
          : 'تعذر جلب أسعار الصرف من المصدر الخارجي حالياً (يمكنك الإدخال يدوياً)',
      );
    } finally {
      setSyncing(false);
      setSyncingCurrencyId(null);
    }
  }

  function openCreateCurrency() {
    setCreateForm({ code: '', name: '', symbol: '', decimalPlaces: '2' });
    setCreateErrors({});
    setCreateApiError(null);
    setCreateOpen(true);
  }

  async function handleCreateCurrency(e: FormEvent) {
    e.preventDefault();
    setCreateErrors({});
    setCreateApiError(null);

    const parsed = createCurrencySchema.safeParse(createForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setCreateErrors(errs);
      return;
    }

    setCreating(true);
    try {
      await waseelApi.currencies.create(parsed.data);
      setCreateOpen(false);
      setSuccessMsg(`تمت إضافة العملة ${parsed.data.code} بنجاح`);
      triggerReload();
      void useReferenceStore.getState().refreshRates();
    } catch (err) {
      setCreateApiError(err instanceof WaseelApiError ? err.message : 'تعذر إضافة العملة');
    } finally {
      setCreating(false);
    }
  }

  function openEditCurrency(c: Currency) {
    setEditingCurrency(c);
    setEditForm({
      name: c.name,
      symbol: c.symbol,
      decimalPlaces: String(c.decimalPlaces),
      isActive: c.isActive,
      buyRate: c.buyRate ? String(Number(c.buyRate)) : '',
      sellRate: c.sellRate ? String(Number(c.sellRate)) : '',
    });
    setEditError(null);
  }

  async function handleUpdateCurrency(e: FormEvent) {
    e.preventDefault();
    if (!editingCurrency) return;
    setEditError(null);

    const decimals = Number(editForm.decimalPlaces);
    if (!editForm.name.trim() || !editForm.symbol.trim() || Number.isNaN(decimals)) {
      setEditError('يرجى إدخال اسم العملة والرمز وعدد الخانات العشرية بشكل صحيح');
      return;
    }

    setUpdating(true);
    try {
      await waseelApi.currencies.update(editingCurrency.id, {
        name: editForm.name.trim(),
        symbol: editForm.symbol.trim(),
        decimalPlaces: Math.min(4, Math.max(0, Math.trunc(decimals))),
        isActive: editingCurrency.isBase ? true : editForm.isActive,
        ...(editingCurrency.isBase
          ? {}
          : {
              buyRate: editForm.buyRate.trim() ? Number(editForm.buyRate) : null,
              sellRate: editForm.sellRate.trim() ? Number(editForm.sellRate) : null,
            }),
      });
      setSuccessMsg(`تم تحديث العملة ${editingCurrency.code} بنجاح`);
      setEditingCurrency(null);
      triggerReload();
      void useReferenceStore.getState().refreshRates();
    } catch (err) {
      setEditError(err instanceof WaseelApiError ? err.message : 'تعذر تحديث العملة');
    } finally {
      setUpdating(false);
    }
  }

  function openManualRateModal(preselectedCurrencyId?: string) {
    const defaultId = preselectedCurrencyId || nonBaseCurrencies[0]?.id || '';
    const existing = findLatestRate(defaultId);
    setManualForm({
      quoteCurrencyId: defaultId,
      rate: existing ? existing.rate : '',
    });
    setManualErrors({});
    setManualApiError(null);
    setManualOpen(true);
  }

  async function handleRecordManualRate(e: FormEvent) {
    e.preventDefault();
    setManualErrors({});
    setManualApiError(null);

    const parsed = manualRateSchema.safeParse(manualForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setManualErrors(errs);
      return;
    }

    setSavingRate(true);
    try {
      await waseelApi.currencies.recordManualRate(parsed.data);
      const curr = findCurrencyById(parsed.data.quoteCurrencyId);
      setManualOpen(false);
      setSuccessMsg(`تم تسجيل سعر الصرف اليدوي للعملة ${curr?.code ?? ''} بنجاح`);
      triggerReload();
      void useReferenceStore.getState().refreshRates();
    } catch (err) {
      setManualApiError(err instanceof WaseelApiError ? err.message : 'تعذر تسجيل سعر الصرف');
    } finally {
      setSavingRate(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="العملات وأسعار الصرف"
        subtitle={
          baseCurrency
            ? `العملة الأساسية للنظام: ${baseCurrency.name} (${baseCurrency.code})`
            : 'إدارة العملات ومزامنة الأسعار وسجل التغيرات'
        }
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={triggerReload}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              تحديث
            </Button>
            {canSyncRates && (
              <Button
                variant="secondary"
                size="sm"
                loading={syncing}
                onClick={() => void handleSyncExternalRates()}
                icon={<CloudDownload className="h-4 w-4" strokeWidth={1.75} />}
              >
                مزامنة الأسعار
              </Button>
            )}
            {canManualRate && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openManualRateModal()}
                icon={<ArrowUpDown className="h-4 w-4" strokeWidth={1.75} />}
              >
                سعر يدوي
              </Button>
            )}
            {canManageCurrencies && (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateCurrency}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                إضافة عملة
              </Button>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'currencies', label: 'العملات وأحدث الأسعار' },
            { key: 'history', label: 'سجل أسعار الصرف' },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-xl border px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                selected
                  ? 'border-primary/40 bg-primary-tint text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'currencies' ? (
        <div className="space-y-6">
        <Card noPadding>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-[14px]">
              <thead>
                <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                  <th className="px-4 py-3">العملة</th>
                  <th className="px-4 py-3">الرمز</th>
                  <th className="px-4 py-3">السعر مقابل الأساس</th>
                  <th className="px-4 py-3">مصدر السعر</th>
                  <th className="px-4 py-3">آخر تحديث</th>
                  <th className="px-4 py-3">الحالة</th>
                  <th className="px-4 py-3 text-left">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {loading && currencies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-text-secondary">
                      جارٍ تحميل العملات...
                    </td>
                  </tr>
                ) : currencies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-text-secondary">
                      لا توجد عملات معرفة بعد.
                    </td>
                  </tr>
                ) : (
                  currencies.map((currency) => {
                    const rate = findLatestRate(currency.id) ?? currency.latestRate ?? undefined;
                    return (
                      <tr key={currency.id} className="transition-colors hover:bg-surface/60">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-text">{currency.code}</span>
                            {currency.isBase && <Badge tone="info">الأساس</Badge>}
                          </div>
                          <div className="text-[12px] text-text-secondary">{currency.name}</div>
                        </td>
                        <td className="px-4 py-3 text-text-secondary">
                          {currency.symbol} •{' '}
                          <span className="text-[12px] tabular-nums">
                            {currency.decimalPlaces} خانات
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-text tabular-nums">
                          {currency.isBase
                            ? '1.0000'
                            : rate
                              ? formatMoney(rate.rate, { decimals: 4 })
                              : 'غير محدد'}
                        </td>
                        <td className="px-4 py-3">
                          {currency.isBase ? (
                            <Badge tone="neutral">ثابت</Badge>
                          ) : rate ? (
                            <Badge tone={rate.source === 'MANUAL' ? 'warning' : 'success'}>
                              {getDomainLabel(rate.source)}
                            </Badge>
                          ) : (
                            <span className="text-text-secondary">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary tabular-nums">
                          {rate ? formatDateTime(rate.effectiveAt ?? rate.createdAt) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={currency.isActive ? 'success' : 'danger'}>
                            {currency.isActive ? 'نشطة' : 'موقوفة'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            {canSyncRates && !currency.isBase && currency.isActive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                loading={syncing && syncingCurrencyId === currency.id}
                                onClick={() => void handleSyncExternalRates(currency.id)}
                                icon={<CloudDownload className="h-3.5 w-3.5" strokeWidth={1.75} />}
                              >
                                مزامنة
                              </Button>
                            )}
                            {canManualRate && !currency.isBase && currency.isActive && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openManualRateModal(currency.id)}
                              >
                                تعديل السعر
                              </Button>
                            )}
                            {canManageCurrencies && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditCurrency(currency)}
                                icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                              >
                                تعديل
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <CrossRatesSection currencies={currencies} latestRates={latestRates} />
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="تصفية حسب العملة"
                value={historyCurrencyId}
                onChange={(e) => {
                  setHistoryCurrencyId(e.target.value);
                  setHistoryLoading(true);
                  resetPage();
                }}
              >
                <option value="">جميع العملات</option>
                {currencies
                  .filter((c) => !c.isBase)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
              </Select>

              <Select
                label="مصدر السعر"
                value={historySource}
                onChange={(e) => {
                  setHistorySource(e.target.value);
                  setHistoryLoading(true);
                  resetPage();
                }}
              >
                <option value="">جميع المصادر</option>
                {RATE_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card noPadding>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-right text-[14px]">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                    <th className="px-4 py-3">التاريخ والوقت</th>
                    <th className="px-4 py-3">العملة</th>
                    <th className="px-4 py-3">سعر الصرف</th>
                    <th className="px-4 py-3">المصدر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {historyLoading && historyItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-text-secondary">
                        جارٍ تحميل السجل...
                      </td>
                    </tr>
                  ) : historyItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-text-secondary">
                        لا توجد سجلات أسعار مطابقة.
                      </td>
                    </tr>
                  ) : (
                    historyItems.map((entry) => {
                      const curr = entry.quoteCurrency ?? findCurrencyById(entry.quoteCurrencyId);
                      return (
                        <tr key={entry.id} className="transition-colors hover:bg-surface/60">
                          <td className="px-4 py-3 text-[13px] text-text-secondary tabular-nums">
                            {formatDateTime(entry.effectiveAt ?? entry.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-medium text-text">
                            {curr ? `${curr.code} (${curr.symbol})` : entry.quoteCurrencyId}
                          </td>
                          <td className="px-4 py-3 font-semibold text-text tabular-nums">
                            {formatMoney(entry.rate, { decimals: 4 })}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={entry.source === 'MANUAL' ? 'warning' : 'success'}>
                              {getDomainLabel(entry.source)}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              meta={historyMeta}
              disabled={historyLoading}
              onPageChange={(nextPage) => {
                setHistoryLoading(true);
                setPage(nextPage);
              }}
            />
          </Card>
        </div>
      )}

      {/* Rate Sync Preview & Edit Modal */}
      <RateSyncPreviewModal
        key={syncModalKey}
        open={Boolean(syncPreview)}
        preview={syncPreview}
        preselectCurrencyId={syncPreselectId}
        onClose={() => {
          setSyncPreview(null);
          setSyncPreselectId(null);
        }}
        onApplied={(count) => {
          setSyncPreview(null);
          setSyncPreselectId(null);
          setSuccessMsg(`تم اعتماد وتحديث أسعار الصرف لـ ${count} عملة بنجاح`);
          triggerReload();
          void useReferenceStore.getState().refreshRates();
        }}
      />

      {/* Create Currency Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إضافة عملة جديدة"
        subtitle="رمز ISO مكوّن من 3 أحرف لاتينية مثل SAR أو EUR"
      >
        <form onSubmit={handleCreateCurrency} className="space-y-4" noValidate>
          {createApiError && <Alert tone="error" message={createApiError} />}

          <Input
            label="رمز العملة (ISO)"
            name="code"
            dir="ltr"
            maxLength={3}
            placeholder="EUR"
            value={createForm.code}
            onChange={(e) =>
              setCreateForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
            }
            error={createErrors.code}
            className="text-left uppercase"
          />

          <Input
            label="اسم العملة"
            name="name"
            placeholder="يورو"
            value={createForm.name}
            onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
            error={createErrors.name}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="الرمز المختصر"
              name="symbol"
              placeholder="€"
              value={createForm.symbol}
              onChange={(e) => setCreateForm((f) => ({ ...f, symbol: e.target.value }))}
              error={createErrors.symbol}
            />
            <Input
              label="الخانات العشرية"
              name="decimalPlaces"
              type="number"
              min={0}
              max={4}
              value={createForm.decimalPlaces}
              onChange={(e) => setCreateForm((f) => ({ ...f, decimalPlaces: e.target.value }))}
              error={createErrors.decimalPlaces}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={creating}>
              إضافة العملة
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Currency Modal */}
      <Modal
        open={Boolean(editingCurrency)}
        onClose={() => setEditingCurrency(null)}
        title={editingCurrency ? `تعديل العملة: ${editingCurrency.code}` : 'تعديل عملة'}
      >
        <form onSubmit={handleUpdateCurrency} className="space-y-4" noValidate>
          {editError && <Alert tone="error" message={editError} />}

          <Input
            label="اسم العملة"
            name="edit-name"
            value={editForm.name}
            onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="الرمز المختصر"
              name="edit-symbol"
              value={editForm.symbol}
              onChange={(e) => setEditForm((f) => ({ ...f, symbol: e.target.value }))}
            />
            <Input
              label="الخانات العشرية"
              name="edit-decimals"
              type="number"
              min={0}
              max={4}
              value={editForm.decimalPlaces}
              onChange={(e) => setEditForm((f) => ({ ...f, decimalPlaces: e.target.value }))}
            />
          </div>

          {editingCurrency && !editingCurrency.isBase && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label={`سعر الشراء (مقابل 1 ${baseCurrency?.code ?? ''})`}
                name="edit-buy"
                type="number"
                step="any"
                dir="ltr"
                value={editForm.buyRate}
                onChange={(e) => setEditForm((f) => ({ ...f, buyRate: e.target.value }))}
              />
              <Input
                label={`سعر المبيع (مقابل 1 ${baseCurrency?.code ?? ''})`}
                name="edit-sell"
                type="number"
                step="any"
                dir="ltr"
                value={editForm.sellRate}
                onChange={(e) => setEditForm((f) => ({ ...f, sellRate: e.target.value }))}
              />
            </div>
          )}

          {editingCurrency && !editingCurrency.isBase && (
            <label className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-3 cursor-pointer">
              <div>
                <div className="text-[14px] font-medium text-text">عملة نشطة</div>
                <div className="text-[12px] text-text-secondary">
                  إيقاف العملة يخفيها من شاشات إنشاء الحوالات والدفعات الجديدة
                </div>
              </div>
              <input
                type="checkbox"
                checked={editForm.isActive}
                onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
            </label>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setEditingCurrency(null)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={updating}>
              حفظ التعديلات
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manual Exchange Rate Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="تسجيل سعر صرف يدوي"
        subtitle={
          baseCurrency
            ? `كم وحدة من العملة المختارة تساوي 1 ${baseCurrency.code}`
            : 'أدخل سعر الصرف مقابل عملة الأساس'
        }
      >
        <form onSubmit={handleRecordManualRate} className="space-y-4" noValidate>
          {manualApiError && <Alert tone="error" message={manualApiError} />}

          <Select
            label="العملة"
            name="quoteCurrencyId"
            value={manualForm.quoteCurrencyId}
            onChange={(e) => {
              const id = e.target.value;
              const existing = findLatestRate(id);
              setManualForm({ quoteCurrencyId: id, rate: existing ? existing.rate : '' });
            }}
            error={manualErrors.quoteCurrencyId}
          >
            <option value="">اختر العملة</option>
            {nonBaseCurrencies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </Select>

          <Input
            label="سعر الصرف"
            name="rate"
            type="number"
            step="any"
            dir="ltr"
            placeholder="13500"
            value={manualForm.rate}
            onChange={(e) => setManualForm((f) => ({ ...f, rate: e.target.value }))}
            error={manualErrors.rate}
            className="text-left tabular-nums"
          />

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setManualOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={savingRate}>
              اعتماد السعر اليدوي
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}