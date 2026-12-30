'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  canCancelTransfer,
  createTransferSchema,
  FEE_DIRECTION_META,
  FEE_PARTY_SIDE_META,
  formatDateTime,
  formatMoney,
  toDecimal,
  hasPermission,
  PAYMENT_DIRECTION_META,
  SETTLEMENT_STATE_META,
  TRANSFER_STATUS_META,
  useDebouncedValue,
  usePagination,
  useTransferPreview,
  WaseelApiError,
  type PaginationMeta,
  type Transfer,
  type FeeDirection,
  type FeePartySide,
  type SettlementMode,
  type TransferStatus,
} from '@shared';
import {
  ArrowLeft,
  Ban,
  Eye,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { getDomainLabel } from '@/lib/domain-options';
import { useAuthStore, useReferenceStore, waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Select } from '@/components/ui/Select';

type SettledFilter = 'ALL' | 'UNSETTLED' | 'SETTLED';

const EMPTY_FORM = {
  senderPartyId: '',
  receiverPartyId: '',
  senderPersonPartyId: '',
  receiverPersonPartyId: '',
  senderSettlementMode: 'CASH' as SettlementMode,
  receiverSettlementMode: 'CASH' as SettlementMode,
  senderFullName: '',
  receiverFullName: '',
  currencyId: '',
  amount: '',
  feeAmount: '0',
  feeCurrencyId: '',
  feeDirection: 'FOR_SYSTEM' as FeeDirection,
  feePartySide: 'SENDER' as FeePartySide,
  notes: '',
};

export default function TransfersClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'transfers:create');

  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies);
  const latestRates = useReferenceStore((s) => s.latestRates);

  const { page, limit, setPage, resetPage } = usePagination(1, 20);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [partyFilter, setPartyFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [settledFilter, setSettledFilter] = useState<SettledFilter>('ALL');

  const [items, setItems] = useState<Transfer[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Detail & cancel modals
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Transfer | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Transfer | null>(null);

  const preview = useTransferPreview({
    amount: form.amount,
    feeAmount: form.feeAmount,
    currencyId: form.currencyId,
    feeCurrencyId: form.feeCurrencyId || form.currencyId,
    feeDirection: form.feeDirection,
    feePartySide: form.feePartySide,
    currencies,
    latestRates,
  });

  const baseCurrency = currencies.find((c) => c.isBase);

  useEffect(() => {
    void useReferenceStore.getState().refreshAll();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await waseelApi.transfers.list({
          page,
          limit,
          search: debouncedSearch.trim() || undefined,
          partyId: partyFilter || undefined,
          currencyId: currencyFilter || undefined,
          status: (statusFilter || undefined) as TransferStatus | undefined,
          isSettled:
            settledFilter === 'ALL' ? undefined : settledFilter === 'SETTLED',
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل قائمة الحوالات');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, debouncedSearch, partyFilter, currencyFilter, statusFilter, settledFilter, reloadTick]);

  function triggerReload() {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }

  function openCreateModal() {
    const defaultCurrency = baseCurrency?.id ?? currencies[0]?.id ?? '';
    setForm({ ...EMPTY_FORM, currencyId: defaultCurrency, feeCurrencyId: defaultCurrency });
    setFieldErrors({});
    setFormError(null);
    setCreateOpen(true);
  }

  async function openDetailModal(transfer: Transfer) {
    setDetail(transfer);
    setDetailError(null);
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const full = await waseelApi.transfers.getById(transfer.id);
      setDetail(full);
    } catch (err) {
      setDetailError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل تفاصيل الحوالة');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = createTransferSchema.safeParse({
      ...form,
      feeAmount: form.feeAmount === '' ? 0 : form.feeAmount,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setSaving(true);
    try {
      const created = await waseelApi.transfers.create({
        senderPartyId: parsed.data.senderPartyId,
        receiverPartyId: parsed.data.receiverPartyId,
        senderPersonPartyId: parsed.data.senderPersonPartyId || undefined,
        receiverPersonPartyId: parsed.data.receiverPersonPartyId || undefined,
        senderSettlementMode: parsed.data.senderSettlementMode,
        receiverSettlementMode: parsed.data.receiverSettlementMode,
        senderFullName: parsed.data.senderFullName,
        receiverFullName: parsed.data.receiverFullName,
        currencyId: parsed.data.currencyId,
        amount: parsed.data.amount,
        feeAmount: parsed.data.feeAmount,
        feeCurrencyId: parsed.data.feeCurrencyId || parsed.data.currencyId,
        feeDirection: parsed.data.feeDirection,
        feePartySide: parsed.data.feePartySide,
        notes: parsed.data.notes || undefined,
      });
      setCreateOpen(false);
      setSuccessMsg(`تم إنشاء الحوالة ${created.referenceNo} بنجاح`);
      triggerReload();
    } catch (err) {
      setFormError(err instanceof WaseelApiError ? err.message : 'تعذر إنشاء الحوالة');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelTransfer(reason: string) {
    if (!cancelTarget) return;
    await waseelApi.transfers.cancel(cancelTarget.id, reason);
    setSuccessMsg(`تم إلغاء الحوالة ${cancelTarget.referenceNo}`);
    if (detail && detail.id === cancelTarget.id) {
      const refreshed = await waseelApi.transfers.getById(cancelTarget.id);
      setDetail(refreshed);
    }
    triggerReload();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الحوالات"
        subtitle="إدارة الحوالات المالية وتتبع حالة الدفع والتسوية المشتقة"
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
            {canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                حوالة جديدة
              </Button>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      {/* Filter Bar */}
      <Card>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
              بحث بالمرجع أو اسم المرسل / المستلم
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
                  resetPage();
                }}
                placeholder="رقم المرجع أو الاسم الكامل..."
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <Select
              label="الطرف (مرسل أو مستلم)"
              value={partyFilter}
              onChange={(e) => {
                setPartyFilter(e.target.value);
                setLoading(true);
                resetPage();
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

          <div className="md:col-span-2">
            <Select
              label="العملة"
              value={currencyFilter}
              onChange={(e) => {
                setCurrencyFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">الكل</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-3">
            <Select
              label="حالة التسليم"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">جميع الحالات</option>
              {(Object.keys(TRANSFER_STATUS_META) as TransferStatus[]).map((st) => (
                <option key={st} value={st}>
                  {TRANSFER_STATUS_META[st].ar}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center gap-2 border-t border-divider pt-3">
            <span className="text-[12px] text-text-secondary">حالة التسوية:</span>
            {(
              [
                { value: 'ALL', label: 'الكل' },
                { value: 'UNSETTLED', label: 'غير مسوّاة' },
                { value: 'SETTLED', label: 'مسوّاة بالكامل' },
              ] as const
            ).map((chip) => {
              const selected = settledFilter === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => {
                    setSettledFilter(chip.value);
                    setLoading(true);
                    resetPage();
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-primary/40 bg-primary-tint text-primary'
                      : 'border-border bg-surface text-text-secondary hover:text-text'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Transfers Table */}
      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">المرجع والتاريخ</th>
                <th className="px-4 py-3">المسار (مرسل ← مستلم)</th>
                <th className="px-4 py-3">المبلغ والعمولة</th>
                <th className="px-4 py-3">حالة الدفع</th>
                <th className="px-4 py-3">حالة التسوية</th>
                <th className="px-4 py-3 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل الحوالات...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد حوالات مطابقة للفلاتر الحالية.
                  </td>
                </tr>
              ) : (
                items.map((t) => {
                  const statusMeta = TRANSFER_STATUS_META[t.status];
                  const stState = t.settlementSummary?.settlementState ?? 'UNSETTLED';
                  const settleMeta = SETTLEMENT_STATE_META[stState];
                  const decimals = t.currency.decimalPlaces ?? 2;

                  return (
                    <tr key={t.id} className="transition-colors hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-text tabular-nums">{t.referenceNo}</div>
                        <div className="text-[12px] text-text-secondary tabular-nums">
                          {formatDateTime(t.recordedAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-[13px]">
                          <span className="font-medium text-text">{t.senderParty.name}</span>
                          <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-text-secondary" strokeWidth={1.75} />
                          <span className="font-medium text-text">{t.receiverParty.name}</span>
                        </div>
                        <div className="text-[11px] text-text-secondary tabular-nums">
                          {t.senderParty.code} ← {t.receiverParty.code}
                        </div>
                        {(t.senderFullName || t.receiverFullName) && (
                          <div className="mt-0.5 text-[12px] text-text-secondary">
                            {t.senderFullName || '—'} ← {t.receiverFullName || '—'}
                          </div>
                        )}
                        {(t.senderSettlementMode === 'ACCOUNT' || t.receiverSettlementMode === 'ACCOUNT') && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {t.senderSettlementMode === 'ACCOUNT' && (
                              <Badge tone="info">من ذمة المرسل</Badge>
                            )}
                            {t.receiverSettlementMode === 'ACCOUNT' && (
                              <Badge tone="success">في ذمة المستلم</Badge>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <div className="font-semibold text-text">
                          {formatMoney(t.amount, { symbol: t.currency.symbol, decimals })}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-text-secondary">
                          <span>
                            عمولة:{' '}
                            {formatMoney(t.feeAmount, {
                              symbol: t.feeCurrency?.symbol ?? t.currency.symbol,
                              decimals: t.feeCurrency?.decimalPlaces ?? decimals,
                            })}
                          </span>
                          {toDecimal(t.feeAmount).gt(0) && (
                            <Badge tone={(t.feeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'success' : 'warning'}>
                              {(t.feeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'للنظام' : 'من النظام'}
                              {' • '}
                              {(t.feePartySide ?? 'SENDER') === 'SENDER' ? 'المرسل' : 'المستلم'}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusMeta.tone}>{statusMeta.ar}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={settleMeta.tone}>{settleMeta.ar}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void openDetailModal(t)}
                            icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            التفاصيل
                          </Button>
                          {canCancelTransfer(t.status, user) && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setCancelTarget(t)}
                              icon={<Ban className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              إلغاء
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
        <Pagination
          meta={meta}
          disabled={loading}
          onPageChange={(nextPage) => {
            setLoading(true);
            setPage(nextPage);
          }}
        />
      </Card>

      {/* Create Transfer Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="تسجيل حوالة جديدة"
        subtitle="يتم تثبيت سعر الصرف الفعّال تلقائياً وقت إنشاء الحوالة"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError && <Alert tone="error" message={formError} />}

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-text">طرف الإرسال</span>
              <div className="flex gap-1.5">
                {(['CASH', 'ACCOUNT'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, senderSettlementMode: mode }))}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      form.senderSettlementMode === mode
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-card text-text-secondary hover:text-text'
                    }`}
                  >
                    {mode === 'CASH' ? 'نقدي (ذمة المكتب)' : 'من ذمة الشخص'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="مكتب الإرسال"
                name="senderPartyId"
                value={form.senderPartyId}
                onChange={(e) => setForm((f) => ({ ...f, senderPartyId: e.target.value }))}
                error={fieldErrors.senderPartyId}
              >
                <option value="">اختر مكتب الإرسال</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </Select>

              <Select
                label={form.senderSettlementMode === 'ACCOUNT' ? 'حساب ذمة الشخص المرسل (مطلوب)' : 'ربط بذمة شخص (اختياري)'}
                name="senderPersonPartyId"
                value={form.senderPersonPartyId}
                onChange={(e) => {
                  const id = e.target.value;
                  const person = parties.find((p) => p.id === id);
                  setForm((f) => ({
                    ...f,
                    senderPersonPartyId: id,
                    senderFullName: person ? person.name : f.senderFullName,
                  }));
                }}
                error={fieldErrors.senderPersonPartyId}
              >
                <option value="">عميل عابر (بدون ذمة)</option>
                {parties
                  .filter((p) => p.type === 'INDIVIDUAL')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </option>
                  ))}
              </Select>
            </div>

            <Input
              label="الاسم الكامل للمرسل (المُسلّم)"
              name="senderFullName"
              placeholder="مثال: أحمد محمد العلي"
              value={form.senderFullName}
              onChange={(e) => setForm((f) => ({ ...f, senderFullName: e.target.value }))}
              error={fieldErrors.senderFullName}
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-text">طرف الاستلام</span>
              <div className="flex gap-1.5">
                {(['CASH', 'ACCOUNT'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, receiverSettlementMode: mode }))}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      form.receiverSettlementMode === mode
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-card text-text-secondary hover:text-text'
                    }`}
                  >
                    {mode === 'CASH' ? 'نقدي (أمانة لدى المكتب)' : 'إيداع في ذمة الشخص'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="مكتب الاستلام"
                name="receiverPartyId"
                value={form.receiverPartyId}
                onChange={(e) => setForm((f) => ({ ...f, receiverPartyId: e.target.value }))}
                error={fieldErrors.receiverPartyId}
              >
                <option value="">اختر مكتب الاستلام</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </Select>

              <Select
                label={form.receiverSettlementMode === 'ACCOUNT' ? 'حساب ذمة الشخص المستلم (مطلوب)' : 'ربط بذمة شخص (اختياري)'}
                name="receiverPersonPartyId"
                value={form.receiverPersonPartyId}
                onChange={(e) => {
                  const id = e.target.value;
                  const person = parties.find((p) => p.id === id);
                  setForm((f) => ({
                    ...f,
                    receiverPersonPartyId: id,
                    receiverFullName: person ? person.name : f.receiverFullName,
                  }));
                }}
                error={fieldErrors.receiverPersonPartyId}
              >
                <option value="">عميل عابر (بدون ذمة)</option>
                {parties
                  .filter((p) => p.type === 'INDIVIDUAL')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </option>
                  ))}
              </Select>
            </div>

            <Input
              label="الاسم الكامل للمستلم (القابض)"
              name="receiverFullName"
              placeholder="مثال: خالد سعيد الحسن"
              value={form.receiverFullName}
              onChange={(e) => setForm((f) => ({ ...f, receiverFullName: e.target.value }))}
              error={fieldErrors.receiverFullName}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="عملة المبلغ"
              name="currencyId"
              value={form.currencyId}
              onChange={(e) => {
                const nextCurr = e.target.value;
                setForm((f) => ({
                  ...f,
                  currencyId: nextCurr,
                  feeCurrencyId: !f.feeCurrencyId || f.feeCurrencyId === f.currencyId ? nextCurr : f.feeCurrencyId,
                }));
              }}
              error={fieldErrors.currencyId}
            >
              <option value="">اختر عملة المبلغ</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </Select>

            <Input
              label="قيمة الحوالة"
              name="amount"
              type="number"
              step="any"
              dir="ltr"
              placeholder="1000"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              error={fieldErrors.amount}
              className="text-left tabular-nums"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="text-[12px] font-semibold text-text">تفاصيل العمولة (تدعم أي عملة)</div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="قيمة العمولة"
                name="feeAmount"
                type="number"
                step="any"
                dir="ltr"
                placeholder="0"
                value={form.feeAmount}
                onChange={(e) => setForm((f) => ({ ...f, feeAmount: e.target.value }))}
                error={fieldErrors.feeAmount}
                className="text-left tabular-nums"
              />

              <Select
                label="عملة العمولة"
                name="feeCurrencyId"
                value={form.feeCurrencyId || form.currencyId}
                onChange={(e) => setForm((f) => ({ ...f, feeCurrencyId: e.target.value }))}
                error={fieldErrors.feeCurrencyId}
              >
                <option value="">نفس عملة الحوالة</option>
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-[12px] font-medium text-text-secondary">
                  اتجاه العمولة
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['FOR_SYSTEM', 'BY_SYSTEM'] as const).map((dir) => {
                    const selected = form.feeDirection === dir;
                    return (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, feeDirection: dir }))}
                        className={`rounded-xl border px-2.5 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-primary/40 bg-primary-tint text-primary'
                            : 'border-border bg-card text-text-secondary hover:text-text'
                        }`}
                      >
                        {dir === 'FOR_SYSTEM' ? 'لصالح النظام' : 'يدفعها النظام'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[12px] font-medium text-text-secondary">
                  الطرف المرتبط بالعمولة
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['SENDER', 'RECEIVER'] as const).map((side) => {
                    const selected = form.feePartySide === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, feePartySide: side }))}
                        className={`rounded-xl border px-2.5 py-2 text-[12px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-primary/40 bg-primary-tint text-primary'
                            : 'border-border bg-card text-text-secondary hover:text-text'
                        }`}
                      >
                        {side === 'SENDER' ? 'مكتب الإرسال' : 'مكتب الاستلام'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Live Decimal-Safe Calculation Preview */}
          <div className="rounded-xl border border-border bg-surface p-3.5 text-[13px] space-y-2">
            <div className="text-[12px] font-medium text-text-secondary">معاينة الاحتساب الفوري</div>
            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div>
                <div className="text-[11px] text-text-secondary">
                  المطلوب من مكتب الإرسال ({preview.currency?.code ?? ''})
                </div>
                <div className="font-semibold text-text">
                  {formatMoney(preview.senderTotalDue, {
                    symbol: preview.currency?.symbol,
                    decimals: preview.currency?.decimalPlaces ?? 2,
                  })}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-text-secondary">
                  المستحق لمكتب الاستلام ({preview.currency?.code ?? ''})
                </div>
                <div className="font-semibold text-success">
                  {formatMoney(preview.receiverTotalDue, {
                    symbol: preview.currency?.symbol,
                    decimals: preview.currency?.decimalPlaces ?? 2,
                  })}
                </div>
              </div>

              {!preview.isSameCurrencyFee && toDecimal(preview.feeAmount).gt(0) && (
                <div className="col-span-2 rounded-lg border border-warning/30 bg-warning-tint px-3 py-2 text-[12px]">
                  <span className="font-medium text-text">
                    قيد عمولة منفصل بعملة {preview.feeCurrency?.code}:{' '}
                  </span>
                  <span className="font-semibold text-text">
                    {formatMoney(preview.feeAmount, {
                      symbol: preview.feeCurrency?.symbol,
                      decimals: preview.feeCurrency?.decimalPlaces ?? 2,
                    })}
                  </span>{' '}
                  ({FEE_DIRECTION_META[preview.feeDirection].ar} — {FEE_PARTY_SIDE_META[preview.feePartySide].ar})
                </div>
              )}

              <div>
                <div className="text-[11px] text-text-secondary">سعر الصرف المطبّق</div>
                <div className="text-text-secondary">{formatMoney(preview.appliedRateToBase, { decimals: 4 })}</div>
              </div>
              <div>
                <div className="text-[11px] text-text-secondary">
                  المكافئ بعملة الأساس ({baseCurrency?.code ?? 'BASE'})
                </div>
                <div className="font-medium text-text">
                  {formatMoney(preview.baseEquivalentAmount, {
                    symbol: baseCurrency?.symbol,
                    decimals: baseCurrency?.decimalPlaces ?? 2,
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trf-notes" className="block text-[13px] font-medium text-text-secondary">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="trf-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="أي ملاحظات مرافقة للحوالة..."
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              إنشاء الحوالة
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Details Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? `حوالة ${detail.referenceNo}` : 'تفاصيل الحوالة'}
        subtitle={detail ? formatDateTime(detail.recordedAt) : undefined}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {detailError && <Alert tone="error" message={detailError} />}

          {detail && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={TRANSFER_STATUS_META[detail.status].tone}>
                    {TRANSFER_STATUS_META[detail.status].ar}
                  </Badge>
                  {detail.settlementSummary && (
                    <Badge tone={SETTLEMENT_STATE_META[detail.settlementSummary.settlementState].tone}>
                      {SETTLEMENT_STATE_META[detail.settlementSummary.settlementState].ar}
                    </Badge>
                  )}
                </div>
                {canCancelTransfer(detail.status, user) && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setCancelTarget(detail)}
                    icon={<Ban className="h-3.5 w-3.5" strokeWidth={1.75} />}
                  >
                    إلغاء الحوالة
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3.5 text-[13px]">
                <div>
                  <div className="text-text-secondary">مكتب الإرسال</div>
                  <div className="mt-0.5 font-medium text-text">
                    {detail.senderParty.name} ({detail.senderParty.code})
                  </div>
                  <div className="mt-1 text-[12px] text-text-secondary">
                    المرسل: <span className="font-medium text-text">{detail.senderFullName || '—'}</span>
                  </div>
                  <div className="mt-1">
                    <Badge tone={detail.senderSettlementMode === 'ACCOUNT' ? 'info' : 'neutral'}>
                      {detail.senderSettlementMode === 'ACCOUNT'
                        ? `من ذمة: ${detail.senderPersonParty?.name ?? detail.senderFullName}`
                        : 'نقدي (ذمة المكتب)'}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">مكتب الاستلام</div>
                  <div className="mt-0.5 font-medium text-text">
                    {detail.receiverParty.name} ({detail.receiverParty.code})
                  </div>
                  <div className="mt-1 text-[12px] text-text-secondary">
                    المستلم: <span className="font-medium text-text">{detail.receiverFullName || '—'}</span>
                  </div>
                  <div className="mt-1">
                    <Badge tone={detail.receiverSettlementMode === 'ACCOUNT' ? 'success' : 'warning'}>
                      {detail.receiverSettlementMode === 'ACCOUNT'
                        ? `إيداع في ذمة: ${detail.receiverPersonParty?.name ?? detail.receiverFullName}`
                        : 'نقدي (أمانة لدى المكتب حتى التسليم)'}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">المبلغ والعمولة</div>
                  <div className="mt-0.5 font-semibold text-text tabular-nums">
                    {formatMoney(detail.amount, { symbol: detail.currency.symbol })}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-text-secondary tabular-nums">
                    <span>
                      عمولة:{' '}
                      <strong className="text-text">
                        {formatMoney(detail.feeAmount, {
                          symbol: detail.feeCurrency?.symbol ?? detail.currency.symbol,
                        })}
                      </strong>
                    </span>
                    {toDecimal(detail.feeAmount).gt(0) && (
                      <Badge tone={(detail.feeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'success' : 'warning'}>
                        {FEE_DIRECTION_META[detail.feeDirection ?? 'FOR_SYSTEM'].ar} •{' '}
                        {FEE_PARTY_SIDE_META[detail.feePartySide ?? 'SENDER'].ar}
                      </Badge>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">سعر الصرف / المكافئ</div>
                  <div className="mt-0.5 text-text tabular-nums">
                    {formatMoney(detail.appliedRateToBase, { decimals: 4 })} •{' '}
                    {formatMoney(detail.baseEquivalentAmount, { decimals: 2 })}
                  </div>
                </div>
                {detail.notes && (
                  <div className="col-span-2 border-t border-divider pt-2">
                    <div className="text-text-secondary">ملاحظات</div>
                    <div className="mt-0.5 text-text">{detail.notes}</div>
                  </div>
                )}
              </div>

              {detailLoading ? (
                <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                  جارٍ تحميل ملخص الدفع والتسوية...
                </div>
              ) : (
                <>
                  {detail.allocationSummary && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-border bg-surface p-3.5 text-[13px] tabular-nums space-y-1">
                        <div className="font-semibold text-text">تحصيل المرسل</div>
                        <div className="flex justify-between text-text-secondary">
                          <span>المطلوب:</span>
                          <span className="text-text">
                            {formatMoney(detail.allocationSummary.senderTotalDue, { symbol: detail.currency.symbol })}
                          </span>
                        </div>
                        <div className="flex justify-between text-text-secondary">
                          <span>تم قبضه:</span>
                          <span className="text-success">
                            {formatMoney(detail.allocationSummary.receivedFromSender, { symbol: detail.currency.symbol })}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-divider pt-1 text-text-secondary">
                          <span>المتبقي:</span>
                          <span className="font-semibold text-warning">
                            {formatMoney(detail.allocationSummary.remainingFromSender, { symbol: detail.currency.symbol })}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-border bg-surface p-3.5 text-[13px] tabular-nums space-y-1">
                        <div className="font-semibold text-text">صرف المستلم</div>
                        <div className="flex justify-between text-text-secondary">
                          <span>المستحق:</span>
                          <span className="text-text">
                            {formatMoney(detail.allocationSummary.receiverTotalDue, { symbol: detail.currency.symbol })}
                          </span>
                        </div>
                        <div className="flex justify-between text-text-secondary">
                          <span>تم دفعه:</span>
                          <span className="text-success">
                            {formatMoney(detail.allocationSummary.paidToReceiver, { symbol: detail.currency.symbol })}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-divider pt-1 text-text-secondary">
                          <span>المتبقي:</span>
                          <span className="font-semibold text-warning">
                            {formatMoney(detail.allocationSummary.remainingToReceiver, { symbol: detail.currency.symbol })}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {detail.settlementSummary && (
                    <div className="rounded-xl border border-border bg-surface p-3.5 text-[13px] tabular-nums space-y-2">
                      <div className="font-semibold text-text">ملخص التسوية المشتق (POSTED / قيد الاعتماد)</div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-divider bg-card p-2.5 space-y-1">
                          <div className="text-[12px] text-text-secondary">طرف المرسل</div>
                          <div className="flex justify-between">
                            <span className="text-text-secondary">معتمد:</span>
                            <span className="text-success">{formatMoney(detail.settlementSummary.senderSettled, { symbol: detail.currency.symbol })}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-secondary">محجوز قيد المراجعة:</span>
                            <span className="text-warning">{formatMoney(detail.settlementSummary.senderPending, { symbol: detail.currency.symbol })}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-secondary">متاح للتسوية:</span>
                            <span className="text-text">{formatMoney(detail.settlementSummary.senderRemainingToSettle, { symbol: detail.currency.symbol })}</span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-divider bg-card p-2.5 space-y-1">
                          <div className="text-[12px] text-text-secondary">طرف المستلم</div>
                          <div className="flex justify-between">
                            <span className="text-text-secondary">معتمد:</span>
                            <span className="text-success">{formatMoney(detail.settlementSummary.receiverSettled, { symbol: detail.currency.symbol })}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-secondary">محجوز قيد المراجعة:</span>
                            <span className="text-warning">{formatMoney(detail.settlementSummary.receiverPending, { symbol: detail.currency.symbol })}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-secondary">متاح للتسوية:</span>
                            <span className="text-text">{formatMoney(detail.settlementSummary.receiverRemainingToSettle, { symbol: detail.currency.symbol })}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {detail.paymentAllocations && detail.paymentAllocations.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[13px] font-semibold text-text">الدفعات الموزعة على الحوالة</div>
                      <div className="divide-y divide-divider rounded-xl border border-border bg-surface text-[13px]">
                        {detail.paymentAllocations.map((alloc) => {
                          const dirMeta = PAYMENT_DIRECTION_META[alloc.payment.direction];
                          return (
                            <div key={alloc.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                              <div>
                                <span className="font-medium text-text tabular-nums">{alloc.payment.referenceNo}</span>
                                <span className="mx-2 text-text-secondary">•</span>
                                <Badge tone={dirMeta.tone}>{dirMeta.ar}</Badge>
                                <span className="ms-2 text-[12px] text-text-secondary">
                                  {getDomainLabel(alloc.payment.method)}
                                </span>
                              </div>
                              <div className="font-semibold text-text tabular-nums">
                                {formatMoney(alloc.allocatedAmount, { symbol: detail.currency.symbol })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {detail.statusHistory && detail.statusHistory.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[13px] font-semibold text-text">سجل تغيّر الحالة</div>
                      <div className="divide-y divide-divider rounded-xl border border-border bg-surface text-[12px]">
                        {detail.statusHistory.map((h) => (
                          <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
                            <div className="flex items-center gap-2">
                              <Badge tone={TRANSFER_STATUS_META[h.toStatus].tone}>
                                {TRANSFER_STATUS_META[h.toStatus].ar}
                              </Badge>
                              <span className="text-text">{h.reason || '—'}</span>
                            </div>
                            <span className="text-text-secondary tabular-nums">
                              {h.changedBy?.fullName ? `${h.changedBy.fullName} • ` : ''}
                              {formatDateTime(h.changedAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </Modal>

      <ReasonModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `إلغاء الحوالة ${cancelTarget.referenceNo}` : 'إلغاء الحوالة'}
        subtitle="يمكن إلغاء الحوالات التي بحالة قيد الانتظار فقط ولا ترتبط بدفعات أو تسويات نشطة"
        confirmLabel="تأكيد الإلغاء"
        onConfirm={handleCancelTransfer}
      />
    </div>
  );
}