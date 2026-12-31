'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  canCancelTransfer,
  createTransferSchema,
  formatDateTime,
  formatMoney,
  hasPermission,
  PAYMENT_DIRECTION_META,
  SETTLEMENT_STATE_META,
  toDecimal,
  TRANSFER_STATUS_META,
  useDebouncedValue,
  usePagination,
  useTransferPreview,
  WaseelApiError,
  type FeeDirection,
  type PaginationMeta,
  type Transfer,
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
type PartyKind = 'OFFICE' | 'PERSON';
type SenderPersonSource = 'NONE' | 'SYSTEM' | 'WALK_IN';
type ReceiverPersonSource = 'SYSTEM' | 'WALK_IN';

const EMPTY_FORM = {
  senderKind: 'OFFICE' as PartyKind,
  receiverKind: 'OFFICE' as PartyKind,
  senderPersonSource: 'NONE' as SenderPersonSource,
  receiverPersonSource: 'WALK_IN' as ReceiverPersonSource,
  senderPartyId: '',
  receiverPartyId: '',
  senderPersonPartyId: '',
  receiverPersonPartyId: '',
  senderFullName: '',
  senderPhone: '',
  senderNationalId: '',
  receiverFullName: '',
  receiverPhone: '',
  receiverNationalId: '',
  currencyId: '',
  amount: '',
  receiverCurrencyId: '',
  payoutExchangeRate: '',
  senderFeeAmount: '',
  senderFeeCurrencyId: '',
  senderFeeDirection: 'FOR_SYSTEM' as FeeDirection,
  receiverFeeAmount: '',
  receiverFeeCurrencyId: '',
  receiverFeeDirection: 'FOR_SYSTEM' as FeeDirection,
  notes: '',
};

export default function TransfersClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'transfers:create');

  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies);
  const latestRates = useReferenceStore((s) => s.latestRates);

  const officeParties = parties.filter((p) => p.isActive && p.type === 'COMPANY');
  const personParties = parties.filter((p) => p.isActive && p.type === 'INDIVIDUAL');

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
    currencyId: form.currencyId,
    receiverCurrencyId: form.receiverCurrencyId || form.currencyId,
    payoutExchangeRate: form.payoutExchangeRate,
    senderFeeAmount: form.senderFeeAmount,
    senderFeeCurrencyId: form.senderFeeCurrencyId || form.currencyId,
    senderFeeDirection: form.senderFeeDirection,
    receiverFeeAmount: form.receiverFeeAmount,
    receiverFeeCurrencyId: form.receiverFeeCurrencyId || form.receiverCurrencyId || form.currencyId,
    receiverFeeDirection: form.receiverFeeDirection,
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
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل الحوالات');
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
    void useReferenceStore.getState().refreshParties();
  }

  function openCreateModal() {
    void useReferenceStore.getState().refreshRates();
    const defaultCurrency = baseCurrency?.id ?? currencies[0]?.id ?? '';
    setForm({
      ...EMPTY_FORM,
      currencyId: defaultCurrency,
      receiverCurrencyId: defaultCurrency,
      senderFeeCurrencyId: defaultCurrency,
      receiverFeeCurrencyId: defaultCurrency,
    });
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
      setDetailError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل التفاصيل');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = createTransferSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    const d = parsed.data;
    const effReceiverCurrencyId = d.receiverCurrencyId || d.currencyId;

    setSaving(true);
    try {
      const created = await waseelApi.transfers.create({
        senderPartyId: d.senderPartyId,
        receiverPartyId: d.receiverPartyId,
        senderPersonPartyId:
          d.senderKind === 'OFFICE' && d.senderPersonSource === 'SYSTEM'
            ? d.senderPersonPartyId || undefined
            : undefined,
        receiverPersonPartyId:
          d.receiverKind === 'OFFICE' && d.receiverPersonSource === 'SYSTEM'
            ? d.receiverPersonPartyId || undefined
            : undefined,
        senderFullName:
          d.senderKind === 'OFFICE' && d.senderPersonSource === 'NONE'
            ? undefined
            : d.senderFullName || undefined,
        senderPhone:
          d.senderKind === 'OFFICE' && d.senderPersonSource === 'NONE'
            ? undefined
            : d.senderPhone || undefined,
        senderNationalId:
          d.senderKind === 'OFFICE' && d.senderPersonSource === 'NONE'
            ? undefined
            : d.senderNationalId || undefined,
        receiverFullName: d.receiverFullName || undefined,
        receiverPhone: d.receiverPhone || undefined,
        receiverNationalId: d.receiverNationalId || undefined,
        currencyId: d.currencyId,
        amount: d.amount,
        receiverCurrencyId: effReceiverCurrencyId,
        payoutExchangeRate:
          effReceiverCurrencyId !== d.currencyId ? d.payoutExchangeRate : undefined,
        senderFeeAmount: d.senderFeeAmount,
        senderFeeCurrencyId: d.senderFeeCurrencyId || d.currencyId,
        senderFeeDirection: d.senderFeeDirection,
        receiverFeeAmount: d.receiverFeeAmount,
        receiverFeeCurrencyId: d.receiverFeeCurrencyId || effReceiverCurrencyId,
        receiverFeeDirection: d.receiverFeeDirection,
        notes: d.notes || undefined,
      });
      setCreateOpen(false);
      setSuccessMsg(`تم إنشاء الحوالة ${created.referenceNo}`);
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
        subtitle="إدارة الحوالات"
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
              بحث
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
                placeholder="مرجع، اسم، هاتف..."
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <Select
              label="الطرف"
              value={partyFilter}
              onChange={(e) => {
                setPartyFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">الكل</option>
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
              label="الحالة"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">الكل</option>
              {(Object.keys(TRANSFER_STATUS_META) as TransferStatus[]).map((st) => (
                <option key={st} value={st}>
                  {TRANSFER_STATUS_META[st].ar}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center gap-2 border-t border-divider pt-3">
            <span className="text-[12px] text-text-secondary">التسوية:</span>
            {(
              [
                { value: 'ALL', label: 'الكل' },
                { value: 'UNSETTLED', label: 'غير مسوّاة' },
                { value: 'SETTLED', label: 'مسوّاة' },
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
                <th className="px-4 py-3">المرجع</th>
                <th className="px-4 py-3">المرسل ← المستلم</th>
                <th className="px-4 py-3">المبلغ والعمولة</th>
                <th className="px-4 py-3">الدفع</th>
                <th className="px-4 py-3">التسوية</th>
                <th className="px-4 py-3 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ التحميل...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد حوالات.
                  </td>
                </tr>
              ) : (
                items.map((t) => {
                  const statusMeta = TRANSFER_STATUS_META[t.status];
                  const stState = t.settlementSummary?.settlementState ?? 'UNSETTLED';
                  const settleMeta = SETTLEMENT_STATE_META[stState];
                  const decimals = t.currency.decimalPlaces ?? 2;
                  const recvCurr = t.receiverCurrency ?? t.currency;
                  const isCross = Boolean(t.receiverCurrencyId && t.receiverCurrencyId !== t.currencyId);
                  const sFee = toDecimal(t.senderFeeAmount ?? 0);
                  const rFee = toDecimal(t.receiverFeeAmount ?? 0);
                  const sFeeCurr = t.senderFeeCurrency ?? t.currency;
                  const rFeeCurr = t.receiverFeeCurrency ?? recvCurr;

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
                        {(t.senderFullName || t.receiverFullName) && (
                          <div className="mt-0.5 text-[12px] text-text-secondary">
                            {t.senderFullName || '—'} ← {t.receiverFullName || '—'}
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap gap-1">
                          {t.senderSettlementMode === 'ACCOUNT' && (
                            <Badge tone="info">ذمة المرسل</Badge>
                          )}
                          {t.receiverSettlementMode === 'ACCOUNT' && (
                            <Badge tone="success">ذمة المستلم</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-text">
                          <span>{formatMoney(t.amount, { symbol: t.currency.symbol, decimals })}</span>
                          {isCross && (
                            <>
                              <ArrowLeft className="h-3.5 w-3.5 text-text-secondary" strokeWidth={1.75} />
                              <span className="text-success">
                                {formatMoney(t.receiverAmount ?? t.amount, {
                                  symbol: recvCurr.symbol,
                                  decimals: recvCurr.decimalPlaces ?? 2,
                                })}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-1 space-y-0.5 text-[11px] text-text-secondary">
                          <div className="flex flex-wrap items-center gap-1">
                            <span>مرسل:</span>
                            <strong className="text-text">
                              {formatMoney(sFee, {
                                symbol: sFeeCurr.symbol,
                                decimals: sFeeCurr.decimalPlaces ?? 2,
                              })}
                            </strong>
                            {sFee.gt(0) && (
                              <Badge tone={(t.senderFeeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'success' : 'warning'}>
                                {(t.senderFeeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'يدفعها' : 'يأخذها'}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <span>مستلم:</span>
                            <strong className="text-text">
                              {formatMoney(rFee, {
                                symbol: rFeeCurr.symbol,
                                decimals: rFeeCurr.decimalPlaces ?? 2,
                              })}
                            </strong>
                            {rFee.gt(0) && (
                              <Badge tone={(t.receiverFeeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'success' : 'warning'}>
                                {(t.receiverFeeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM' ? 'يدفعها' : 'يأخذها'}
                              </Badge>
                            )}
                          </div>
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
                            تفاصيل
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
        title="حوالة جديدة"
        subtitle="إدخال المعلومات"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError && <Alert tone="error" message={formError} />}

          {/* SENDER SECTION */}
          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-text">المرسل</span>
              <div className="flex gap-1.5">
                {(
                  [
                    { key: 'OFFICE', label: 'مكتب' },
                    { key: 'PERSON', label: 'شخص' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        senderKind: opt.key,
                        senderPartyId: '',
                        senderPersonSource: opt.key === 'OFFICE' ? 'NONE' : 'SYSTEM',
                        senderPersonPartyId: '',
                        senderFullName: '',
                        senderPhone: '',
                        senderNationalId: '',
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                      form.senderKind === opt.key
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-card text-text-secondary hover:text-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {form.senderKind === 'OFFICE' ? (
              <>
                <Select
                  label="المكتب *"
                  value={form.senderPartyId}
                  onChange={(e) => setForm((f) => ({ ...f, senderPartyId: e.target.value }))}
                  error={fieldErrors.senderPartyId}
                >
                  <option value="">اختر</option>
                  {officeParties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </Select>

                <div>
                  <span className="mb-1.5 block text-[12px] font-medium text-text-secondary">
                    الشخص (اختياري)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { key: 'NONE', label: 'بدون' },
                        { key: 'SYSTEM', label: 'مسجّل' },
                        { key: 'WALK_IN', label: 'خارجي' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            senderPersonSource: opt.key,
                            senderPersonPartyId: '',
                            senderFullName: '',
                            senderPhone: '',
                            senderNationalId: '',
                          }))
                        }
                        className={`rounded-lg border px-2 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                          form.senderPersonSource === opt.key
                            ? 'border-primary/40 bg-primary-tint text-primary'
                            : 'border-border bg-card text-text-secondary hover:text-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.senderPersonSource === 'SYSTEM' && (
                  <Select
                    label="الشخص *"
                    value={form.senderPersonPartyId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const person = personParties.find((p) => p.id === id);
                      setForm((f) => ({
                        ...f,
                        senderPersonPartyId: id,
                        senderFullName: person?.name ?? '',
                        senderPhone: person?.phone ?? '',
                        senderNationalId: person?.nationalId ?? '',
                      }));
                    }}
                    error={fieldErrors.senderPersonPartyId}
                  >
                    <option value="">اختر</option>
                    {personParties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </Select>
                )}

                {form.senderPersonSource === 'WALK_IN' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label="الاسم *"
                      value={form.senderFullName}
                      onChange={(e) => setForm((f) => ({ ...f, senderFullName: e.target.value }))}
                      error={fieldErrors.senderFullName}
                    />
                    <Input
                      label="الهاتف *"
                      dir="ltr"
                      value={form.senderPhone}
                      onChange={(e) => setForm((f) => ({ ...f, senderPhone: e.target.value }))}
                      error={fieldErrors.senderPhone}
                      className="text-left"
                    />
                    <Input
                      label="الرقم الوطني *"
                      dir="ltr"
                      value={form.senderNationalId}
                      onChange={(e) => setForm((f) => ({ ...f, senderNationalId: e.target.value }))}
                      error={fieldErrors.senderNationalId}
                      className="text-left"
                    />
                  </div>
                )}
              </>
            ) : (
              <Select
                label="الشخص *"
                value={form.senderPartyId}
                onChange={(e) => {
                  const id = e.target.value;
                  const person = personParties.find((p) => p.id === id);
                  setForm((f) => ({
                    ...f,
                    senderPartyId: id,
                    senderFullName: person?.name ?? '',
                    senderPhone: person?.phone ?? '',
                    senderNationalId: person?.nationalId ?? '',
                  }));
                }}
                error={fieldErrors.senderPartyId}
              >
                <option value="">اختر</option>
                {personParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code}){p.phone ? ` — ${p.phone}` : ''}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {/* RECEIVER SECTION */}
          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-text">المستلم</span>
              <div className="flex gap-1.5">
                {(
                  [
                    { key: 'OFFICE', label: 'مكتب' },
                    { key: 'PERSON', label: 'شخص' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        receiverKind: opt.key,
                        receiverPartyId: '',
                        receiverPersonSource: opt.key === 'OFFICE' ? 'WALK_IN' : 'SYSTEM',
                        receiverPersonPartyId: '',
                        receiverFullName: '',
                        receiverPhone: '',
                        receiverNationalId: '',
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                      form.receiverKind === opt.key
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-card text-text-secondary hover:text-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {form.receiverKind === 'OFFICE' ? (
              <>
                <Select
                  label="المكتب *"
                  value={form.receiverPartyId}
                  onChange={(e) => setForm((f) => ({ ...f, receiverPartyId: e.target.value }))}
                  error={fieldErrors.receiverPartyId}
                >
                  <option value="">اختر</option>
                  {officeParties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </Select>

                <div>
                  <span className="mb-1.5 block text-[12px] font-medium text-text-secondary">
                    الشخص *
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { key: 'WALK_IN', label: 'خارجي' },
                        { key: 'SYSTEM', label: 'مسجّل' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            receiverPersonSource: opt.key,
                            receiverPersonPartyId: '',
                            receiverFullName: '',
                            receiverPhone: '',
                            receiverNationalId: '',
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                          form.receiverPersonSource === opt.key
                            ? 'border-primary/40 bg-primary-tint text-primary'
                            : 'border-border bg-card text-text-secondary hover:text-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.receiverPersonSource === 'SYSTEM' ? (
                  <Select
                    label="الشخص *"
                    value={form.receiverPersonPartyId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const person = personParties.find((p) => p.id === id);
                      setForm((f) => ({
                        ...f,
                        receiverPersonPartyId: id,
                        receiverFullName: person?.name ?? '',
                        receiverPhone: person?.phone ?? '',
                        receiverNationalId: person?.nationalId ?? '',
                      }));
                    }}
                    error={fieldErrors.receiverPersonPartyId}
                  >
                    <option value="">اختر</option>
                    {personParties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </Select>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label="الاسم *"
                      value={form.receiverFullName}
                      onChange={(e) => setForm((f) => ({ ...f, receiverFullName: e.target.value }))}
                      error={fieldErrors.receiverFullName}
                    />
                    <Input
                      label="الهاتف *"
                      dir="ltr"
                      value={form.receiverPhone}
                      onChange={(e) => setForm((f) => ({ ...f, receiverPhone: e.target.value }))}
                      error={fieldErrors.receiverPhone}
                      className="text-left"
                    />
                    <Input
                      label="الرقم الوطني *"
                      dir="ltr"
                      value={form.receiverNationalId}
                      onChange={(e) => setForm((f) => ({ ...f, receiverNationalId: e.target.value }))}
                      error={fieldErrors.receiverNationalId}
                      className="text-left"
                    />
                  </div>
                )}
              </>
            ) : (
              <Select
                label="الشخص *"
                value={form.receiverPartyId}
                onChange={(e) => {
                  const id = e.target.value;
                  const person = personParties.find((p) => p.id === id);
                  setForm((f) => ({
                    ...f,
                    receiverPartyId: id,
                    receiverFullName: person?.name ?? '',
                    receiverPhone: person?.phone ?? '',
                    receiverNationalId: person?.nationalId ?? '',
                  }));
                }}
                error={fieldErrors.receiverPartyId}
              >
                <option value="">اختر</option>
                {personParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code}){p.phone ? ` — ${p.phone}` : ''}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {/* AMOUNT & RECEIVING CURRENCY */}
          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="عملة الإرسال *"
                value={form.currencyId}
                onChange={(e) => {
                  const nextCurr = e.target.value;
                  setForm((f) => {
                    const recvFollowed = !f.receiverCurrencyId || f.receiverCurrencyId === f.currencyId;
                    const nextRecv = recvFollowed ? nextCurr : f.receiverCurrencyId;
                    return {
                      ...f,
                      currencyId: nextCurr,
                      receiverCurrencyId: nextRecv,
                      payoutExchangeRate: '',
                      senderFeeCurrencyId:
                        !f.senderFeeCurrencyId || f.senderFeeCurrencyId === f.currencyId
                          ? nextCurr
                          : f.senderFeeCurrencyId,
                      receiverFeeCurrencyId:
                        recvFollowed && (!f.receiverFeeCurrencyId || f.receiverFeeCurrencyId === f.receiverCurrencyId)
                          ? nextRecv
                          : f.receiverFeeCurrencyId,
                    };
                  });
                }}
                error={fieldErrors.currencyId}
              >
                <option value="">اختر</option>
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>

              <Input
                label="المبلغ *"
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="عملة الاستلام *"
                value={form.receiverCurrencyId || form.currencyId}
                onChange={(e) => {
                  const nextRecv = e.target.value;
                  setForm((f) => ({
                    ...f,
                    receiverCurrencyId: nextRecv,
                    payoutExchangeRate: '',
                    receiverFeeCurrencyId:
                      !f.receiverFeeCurrencyId || f.receiverFeeCurrencyId === (f.receiverCurrencyId || f.currencyId)
                        ? nextRecv
                        : f.receiverFeeCurrencyId,
                  }));
                }}
                error={fieldErrors.receiverCurrencyId}
              >
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>

              <div className="space-y-1.5">
                <span className="block text-[13px] font-medium text-text-secondary">
                  مبلغ الاستلام
                </span>
                <div className="flex h-[46px] items-center justify-between rounded-xl border border-border bg-card px-3.5 text-[15px] font-semibold text-success tabular-nums">
                  <bdi dir="ltr">
                    {formatMoney(preview.receiverAmount, {
                      symbol: preview.receiverCurrency?.symbol,
                      decimals: preview.receiverCurrency?.decimalPlaces ?? 2,
                    })}
                  </bdi>
                  <span className="text-[12px] font-normal text-text-secondary">
                    {preview.receiverCurrency?.code ?? ''}
                  </span>
                </div>
              </div>
            </div>

            {preview.isCrossCurrency && (
              <div className="space-y-1">
                <Input
                  label="سعر الصرف (تلقائي / يدوي)"
                  type="number"
                  step="any"
                  dir="ltr"
                  placeholder={preview.payoutSystemRate}
                  value={form.payoutExchangeRate}
                  onChange={(e) => setForm((f) => ({ ...f, payoutExchangeRate: e.target.value }))}
                  error={fieldErrors.payoutExchangeRate}
                  className="text-left tabular-nums"
                />
                {preview.payoutRateDiffPct !== null && (
                  <div
                    className={`text-[12px] ${
                      Math.abs(preview.payoutRateDiffPct) > 1 ? 'text-error' : 'text-text-secondary'
                    }`}
                  >
                    المعتمد {preview.payoutSystemRate}، الفرق{' '}
                    <span dir="ltr">{preview.payoutRateDiffPct.toFixed(2)}%</span>
                    {Math.abs(preview.payoutRateDiffPct) > 1 && ' — يحتاج المدير'}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* DUAL INDEPENDENT COMMISSIONS */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Sender Commission */}
            <div className="space-y-2.5 rounded-xl border border-border bg-surface p-3.5">
              <div className="text-[12px] font-semibold text-text">عمولة المرسل</div>
              <Input
                label="القيمة *"
                type="number"
                step="any"
                min="0"
                dir="ltr"
                placeholder="0"
                value={form.senderFeeAmount}
                onChange={(e) => setForm((f) => ({ ...f, senderFeeAmount: e.target.value }))}
                error={fieldErrors.senderFeeAmount}
                className="text-left tabular-nums"
              />
              <Select
                label="العملة"
                value={form.senderFeeCurrencyId || form.currencyId}
                onChange={(e) => setForm((f) => ({ ...f, senderFeeCurrencyId: e.target.value }))}
              >
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'FOR_SYSTEM', label: 'يدفعها' },
                    { key: 'BY_SYSTEM', label: 'يأخذها' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, senderFeeDirection: opt.key }))}
                    className={`rounded-lg border px-2 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                      form.senderFeeDirection === opt.key
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-card text-text-secondary hover:text-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Receiver Commission */}
            <div className="space-y-2.5 rounded-xl border border-border bg-surface p-3.5">
              <div className="text-[12px] font-semibold text-text">عمولة المستلم</div>
              <Input
                label="القيمة *"
                type="number"
                step="any"
                min="0"
                dir="ltr"
                placeholder="0"
                value={form.receiverFeeAmount}
                onChange={(e) => setForm((f) => ({ ...f, receiverFeeAmount: e.target.value }))}
                error={fieldErrors.receiverFeeAmount}
                className="text-left tabular-nums"
              />
              <Select
                label="العملة"
                value={form.receiverFeeCurrencyId || form.receiverCurrencyId || form.currencyId}
                onChange={(e) => setForm((f) => ({ ...f, receiverFeeCurrencyId: e.target.value }))}
              >
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'FOR_SYSTEM', label: 'يدفعها' },
                    { key: 'BY_SYSTEM', label: 'يأخذها' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, receiverFeeDirection: opt.key }))}
                    className={`rounded-lg border px-2 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                      form.receiverFeeDirection === opt.key
                        ? 'border-primary/40 bg-primary-tint text-primary'
                        : 'border-border bg-card text-text-secondary hover:text-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* LIVE PREVIEW */}
          <div className="rounded-xl border border-border bg-surface p-3.5 text-[13px] space-y-2 tabular-nums">
            <div className="text-[12px] font-medium text-text-secondary">الملخص</div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="text-[11px] text-text-secondary">
                  على المرسل ({preview.currency?.code ?? ''})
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
                  للمستلم ({preview.receiverCurrency?.code ?? ''})
                </div>
                <div className="font-semibold text-success">
                  {formatMoney(preview.receiverTotalDue, {
                    symbol: preview.receiverCurrency?.symbol,
                    decimals: preview.receiverCurrency?.decimalPlaces ?? 2,
                  })}
                </div>
              </div>

              {!preview.isSameCurrencySenderFee && toDecimal(preview.senderFeeAmount).gt(0) && (
                <div className="col-span-2 rounded-lg border border-warning/30 bg-warning-tint px-3 py-1.5 text-[12px]">
                  عمولة المرسل:{' '}
                  <strong>
                    {formatMoney(preview.senderFeeAmount, {
                      symbol: preview.senderFeeCurrency?.symbol,
                      decimals: preview.senderFeeCurrency?.decimalPlaces ?? 2,
                    })}
                  </strong>{' '}
                  ({preview.senderFeeDirection === 'FOR_SYSTEM' ? 'يدفعها' : 'يأخذها'})
                </div>
              )}

              {!preview.isSameCurrencyReceiverFee && toDecimal(preview.receiverFeeAmount).gt(0) && (
                <div className="col-span-2 rounded-lg border border-warning/30 bg-warning-tint px-3 py-1.5 text-[12px]">
                  عمولة المستلم:{' '}
                  <strong>
                    {formatMoney(preview.receiverFeeAmount, {
                      symbol: preview.receiverFeeCurrency?.symbol,
                      decimals: preview.receiverFeeCurrency?.decimalPlaces ?? 2,
                    })}
                  </strong>{' '}
                  ({preview.receiverFeeDirection === 'FOR_SYSTEM' ? 'يدفعها' : 'يأخذها'})
                </div>
              )}

              <div>
                <div className="text-[11px] text-text-secondary">سعر الصرف</div>
                <div className="text-text-secondary">
                  {formatMoney(
                    preview.isCrossCurrency ? preview.payoutAppliedRate : preview.appliedRateToBase,
                    { decimals: 4 },
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-text-secondary">
                  المكافئ ({baseCurrency?.code ?? 'BASE'})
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
              ملاحظات
            </label>
            <textarea
              id="trf-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="ملاحظات..."
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              حفظ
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

          {detail && (() => {
            const recvCurr = detail.receiverCurrency ?? detail.currency;
            const isCross = Boolean(
              detail.receiverCurrencyId && detail.receiverCurrencyId !== detail.currencyId,
            );
            return (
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
                      إلغاء
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-3.5 text-[13px] sm:grid-cols-2">
                  <div>
                    <div className="text-text-secondary">المرسل</div>
                    <div className="mt-0.5 font-medium text-text">
                      {detail.senderParty.name} ({detail.senderParty.code})
                    </div>
                    {detail.senderFullName && (
                      <div className="mt-1 text-[12px] text-text-secondary">
                        الشخص: <span className="font-medium text-text">{detail.senderFullName}</span>
                      </div>
                    )}
                    {(detail.senderPhone || detail.senderNationalId) && (
                      <div className="mt-0.5 text-[11px] text-text-secondary tabular-nums">
                        {detail.senderPhone ? `هاتف: ${detail.senderPhone}` : ''}
                        {detail.senderPhone && detail.senderNationalId ? ' • ' : ''}
                        {detail.senderNationalId ? `وطني: ${detail.senderNationalId}` : ''}
                      </div>
                    )}
                    <div className="mt-1.5">
                      <Badge tone={detail.senderSettlementMode === 'ACCOUNT' ? 'info' : 'neutral'}>
                        {detail.senderSettlementMode === 'ACCOUNT'
                          ? `ذمة: ${detail.senderPersonParty?.name ?? detail.senderParty.name}`
                          : 'ذمة المكتب'}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <div className="text-text-secondary">المستلم</div>
                    <div className="mt-0.5 font-medium text-text">
                      {detail.receiverParty.name} ({detail.receiverParty.code})
                    </div>
                    {detail.receiverFullName && (
                      <div className="mt-1 text-[12px] text-text-secondary">
                        الشخص: <span className="font-medium text-text">{detail.receiverFullName}</span>
                      </div>
                    )}
                    {(detail.receiverPhone || detail.receiverNationalId) && (
                      <div className="mt-0.5 text-[11px] text-text-secondary tabular-nums">
                        {detail.receiverPhone ? `هاتف: ${detail.receiverPhone}` : ''}
                        {detail.receiverPhone && detail.receiverNationalId ? ' • ' : ''}
                        {detail.receiverNationalId ? `وطني: ${detail.receiverNationalId}` : ''}
                      </div>
                    )}
                    <div className="mt-1.5">
                      <Badge tone={detail.receiverSettlementMode === 'ACCOUNT' ? 'success' : 'warning'}>
                        {detail.receiverSettlementMode === 'ACCOUNT'
                          ? `ذمة: ${detail.receiverPersonParty?.name ?? detail.receiverParty.name}`
                          : 'أمانة بالمكتب'}
                      </Badge>
                    </div>
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-2 gap-2 border-t border-divider pt-2.5 sm:grid-cols-4 tabular-nums">
                    <div>
                      <div className="text-[11px] text-text-secondary">مبلغ الإرسال</div>
                      <div className="font-semibold text-text">
                        {formatMoney(detail.amount, {
                          symbol: detail.currency.symbol,
                          decimals: detail.currency.decimalPlaces ?? 2,
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">مبلغ الاستلام</div>
                      <div className="font-semibold text-success">
                        {formatMoney(detail.receiverAmount ?? detail.amount, {
                          symbol: recvCurr.symbol,
                          decimals: recvCurr.decimalPlaces ?? 2,
                        })}
                      </div>
                      {isCross && detail.payoutExchangeRate && (
                        <div className="text-[11px] text-text-secondary">
                          سعر: {formatMoney(detail.payoutExchangeRate, { decimals: 4 })}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">عمولة المرسل</div>
                      <div className="font-semibold text-text">
                        {formatMoney(detail.senderFeeAmount ?? 0, {
                          symbol: (detail.senderFeeCurrency ?? detail.currency).symbol,
                          decimals: (detail.senderFeeCurrency ?? detail.currency).decimalPlaces ?? 2,
                        })}
                      </div>
                      <div className="text-[11px] text-text-secondary">
                        {(detail.senderFeeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM'
                          ? 'يدفعها'
                          : 'يأخذها'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-text-secondary">عمولة المستلم</div>
                      <div className="font-semibold text-text">
                        {formatMoney(detail.receiverFeeAmount ?? 0, {
                          symbol: (detail.receiverFeeCurrency ?? recvCurr).symbol,
                          decimals: (detail.receiverFeeCurrency ?? recvCurr).decimalPlaces ?? 2,
                        })}
                      </div>
                      <div className="text-[11px] text-text-secondary">
                        {(detail.receiverFeeDirection ?? 'FOR_SYSTEM') === 'FOR_SYSTEM'
                          ? 'يدفعها'
                          : 'يأخذها'}
                      </div>
                    </div>
                  </div>

                  {detail.notes && (
                    <div className="sm:col-span-2 border-t border-divider pt-2">
                      <div className="text-text-secondary">ملاحظات</div>
                      <div className="mt-0.5 text-text">{detail.notes}</div>
                    </div>
                  )}
                </div>

                {detailLoading ? (
                  <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                    جارٍ التحميل...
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
                              {formatMoney(detail.allocationSummary.senderTotalDue, {
                                symbol: detail.currency.symbol,
                                decimals: detail.currency.decimalPlaces ?? 2,
                              })}
                            </span>
                          </div>
                          <div className="flex justify-between text-text-secondary">
                            <span>مقبوض:</span>
                            <span className="text-success">
                              {formatMoney(detail.allocationSummary.receivedFromSender, {
                                symbol: detail.currency.symbol,
                                decimals: detail.currency.decimalPlaces ?? 2,
                              })}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-divider pt-1 text-text-secondary">
                            <span>متبقي:</span>
                            <span className="font-semibold text-warning">
                              {formatMoney(detail.allocationSummary.remainingFromSender, {
                                symbol: detail.currency.symbol,
                                decimals: detail.currency.decimalPlaces ?? 2,
                              })}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-border bg-surface p-3.5 text-[13px] tabular-nums space-y-1">
                          <div className="font-semibold text-text">صرف المستلم</div>
                          <div className="flex justify-between text-text-secondary">
                            <span>المستحق:</span>
                            <span className="text-text">
                              {formatMoney(detail.allocationSummary.receiverTotalDue, {
                                symbol: recvCurr.symbol,
                                decimals: recvCurr.decimalPlaces ?? 2,
                              })}
                            </span>
                          </div>
                          <div className="flex justify-between text-text-secondary">
                            <span>مدفوع:</span>
                            <span className="text-success">
                              {formatMoney(detail.allocationSummary.paidToReceiver, {
                                symbol: recvCurr.symbol,
                                decimals: recvCurr.decimalPlaces ?? 2,
                              })}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-divider pt-1 text-text-secondary">
                            <span>متبقي:</span>
                            <span className="font-semibold text-warning">
                              {formatMoney(detail.allocationSummary.remainingToReceiver, {
                                symbol: recvCurr.symbol,
                                decimals: recvCurr.decimalPlaces ?? 2,
                              })}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {detail.paymentAllocations && detail.paymentAllocations.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[13px] font-semibold text-text">الدفعات</div>
                        <div className="divide-y divide-divider rounded-xl border border-border bg-surface text-[13px]">
                          {detail.paymentAllocations.map((alloc) => {
                            const dirMeta = PAYMENT_DIRECTION_META[alloc.payment.direction];
                            const allocCurr =
                              alloc.payment.direction === 'RECEIPT' ? detail.currency : recvCurr;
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
                                  {formatMoney(alloc.allocatedAmount, {
                                    symbol: allocCurr.symbol,
                                    decimals: allocCurr.decimalPlaces ?? 2,
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {detail.statusHistory && detail.statusHistory.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[13px] font-semibold text-text">سجل الحالة</div>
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
            );
          })()}
        </div>
      </Modal>

      <ReasonModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `إلغاء ${cancelTarget.referenceNo}` : 'إلغاء الحوالة'}
        subtitle="للحوالات قيد الانتظار فقط"
        confirmLabel="تأكيد الإلغاء"
        onConfirm={handleCancelTransfer}
      />
    </div>
  );
}