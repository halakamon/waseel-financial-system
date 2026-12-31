'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  createPaymentSchema,
  formatDateTime,
  formatMoney,
  hasPermission,
  PAYMENT_DIRECTION_META,
  sumDecimals,
  toDecimal,
  TRANSFER_STATUS_META,
  useDebouncedValue,
  usePagination,
  WaseelApiError,
  type PaginationMeta,
  type Payment,
  type PaymentDirection,
  type PaymentMethod,
  type Transfer,
} from '@shared';
import {
  Ban,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { getDomainLabel, PAYMENT_METHOD_OPTIONS } from '@/lib/domain-options';
import { printPayment } from '@/lib/print-receipt';
import { useAuthStore, useReferenceStore, waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';

interface AllocationRow {
  transferId: string;
  allocatedAmount: string;
}

const DEFAULT_METHOD = PAYMENT_METHOD_OPTIONS[0]?.value ?? 'CASH';

export default function PaymentsClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'payments:create');

  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies);

  const { page, limit, setPage, resetPage } = usePagination(1, 20);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [partyFilter, setPartyFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState<string>('');
  const [methodFilter, setMethodFilter] = useState<string>('');

  const [items, setItems] = useState<Payment[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [partyId, setPartyId] = useState('');
  const [currencyId, setCurrencyId] = useState('');
  const [direction, setDirection] = useState<PaymentDirection>('RECEIPT');
  const [method, setMethod] = useState<string>(DEFAULT_METHOD);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [allocations, setAllocations] = useState<AllocationRow[]>([]);
  const [candidateTransfers, setCandidateTransfers] = useState<Transfer[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Payment | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Payment | null>(null);

  useEffect(() => {
    void useReferenceStore.getState().refreshAll();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await waseelApi.payments.list({
          page,
          limit,
          search: debouncedSearch.trim() || undefined,
          partyId: partyFilter || undefined,
          currencyId: currencyFilter || undefined,
          direction: (directionFilter || undefined) as PaymentDirection | undefined,
          method: (methodFilter || undefined) as PaymentMethod | undefined,
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل سندات القبض والدفع');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, debouncedSearch, partyFilter, currencyFilter, directionFilter, methodFilter, reloadTick]);

  // Load live candidate transfers for 0..N allocation whenever party + currency + direction are set
  useEffect(() => {
    if (!createOpen || !partyId || !currencyId) return;
    let cancelled = false;

    async function loadCandidates() {
      try {
        const res = await waseelApi.transfers.list({
          partyId,
          currencyId,
          page: 1,
          limit: 100,
        });
        if (cancelled) return;
        setCandidateTransfers(
          res.items.filter((t) => {
            if (t.status === 'CANCELLED') return false;
            const effSender =
              t.senderSettlementMode === 'ACCOUNT' && t.senderPersonPartyId
                ? t.senderPersonPartyId
                : t.senderPartyId;
            const effReceiver =
              t.receiverSettlementMode === 'ACCOUNT' && t.receiverPersonPartyId
                ? t.receiverPersonPartyId
                : t.receiverPartyId;
            return direction === 'RECEIPT'
              ? effSender === partyId && t.currencyId === currencyId
              : effReceiver === partyId && (t.receiverCurrencyId ?? t.currencyId) === currencyId;
          }),
        );
      } catch {
        if (!cancelled) setCandidateTransfers([]);
      } finally {
        if (!cancelled) setLoadingCandidates(false);
      }
    }

    void loadCandidates();
    return () => {
      cancelled = true;
    };
  }, [createOpen, partyId, currencyId, direction]);

  function triggerReload() {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }

  function openCreateModal() {
    const defaultCurr = currencies.find((c) => c.isBase)?.id ?? currencies[0]?.id ?? '';
    setPartyId('');
    setCurrencyId(defaultCurr);
    setDirection('RECEIPT');
    setMethod(DEFAULT_METHOD);
    setAmount('');
    setNotes('');
    setAllocations([]);
    setCandidateTransfers([]);
    setFieldErrors({});
    setFormError(null);
    setCreateOpen(true);
  }

  function resetCandidatesOnKeyChange(nextParty: string, nextCurrency: string) {
    setAllocations([]);
    setCandidateTransfers([]);
    if (nextParty && nextCurrency) {
      setLoadingCandidates(true);
    } else {
      setLoadingCandidates(false);
    }
  }

  function addAllocationRow() {
    setAllocations((prev) => [...prev, { transferId: '', allocatedAmount: '' }]);
  }

  function updateAllocationRow(index: number, patch: Partial<AllocationRow>) {
    setAllocations((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  }

  function removeAllocationRow(index: number) {
    setAllocations((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function openDetailModal(payment: Payment) {
    setDetail(payment);
    setDetailError(null);
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const full = await waseelApi.payments.getById(payment.id);
      setDetail(full);
    } catch (err) {
      setDetailError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل تفاصيل السند');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCancel(reason: string) {
    if (!cancelTarget) return;
    setSuccessMsg(null);
    await waseelApi.payments.cancel(cancelTarget.id, reason);
    setSuccessMsg(`تم إلغاء السند ${cancelTarget.referenceNo}`);
    triggerReload();
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = createPaymentSchema.safeParse({
      partyId,
      currencyId,
      direction,
      method,
      amount,
      notes,
      allocations,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      if (errs.allocations) setFormError(errs.allocations);
      return;
    }

    setSaving(true);
    try {
      const created = await waseelApi.payments.create({
        partyId: parsed.data.partyId,
        currencyId: parsed.data.currencyId,
        direction: parsed.data.direction,
        method: parsed.data.method as PaymentMethod,
        amount: parsed.data.amount,
        notes: parsed.data.notes || undefined,
        allocations:
          parsed.data.allocations.length > 0 ? parsed.data.allocations : undefined,
      });
      setCreateOpen(false);
      setSuccessMsg(`تم تسجيل السند ${created.referenceNo} بنجاح`);
      triggerReload();
    } catch (err) {
      setFormError(err instanceof WaseelApiError ? err.message : 'تعذر تسجيل السند');
    } finally {
      setSaving(false);
    }
  }

  const selectedCurrency = currencies.find((c) => c.id === currencyId);
  const paymentAmountDec = toDecimal(amount);
  const allocatedSumDec = sumDecimals(allocations.map((a) => a.allocatedAmount));
  const remainingUnallocatedDec = paymentAmountDec.minus(allocatedSumDec);
  const isOverAllocated = allocatedSumDec.gt(paymentAmountDec) && paymentAmountDec.gt(0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="سندات القبض والدفع"
        subtitle="تسجيل المقبوضات والمدفوعات وتوزيعها على حوالة واحدة أو عدة حوالات (0..N)"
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
                سند جديد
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
          <div className="md:col-span-3">
            <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
              بحث بالمرجع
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
                placeholder="PAY-..."
                dir="ltr"
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-left text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none tabular-nums"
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

          <div className="md:col-span-2">
            <Select
              label="النوع"
              value={directionFilter}
              onChange={(e) => {
                setDirectionFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">الكل</option>
              <option value="RECEIPT">قبض</option>
              <option value="PAYOUT">دفع</option>
            </Select>
          </div>

          <div className="md:col-span-2">
            <Select
              label="الطريقة"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">الكل</option>
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Payments Table */}
      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">المرجع والتاريخ</th>
                <th className="px-4 py-3">الطرف</th>
                <th className="px-4 py-3">الاتجاه والطريقة</th>
                <th className="px-4 py-3">المبلغ</th>
                <th className="px-4 py-3">التوزيعات</th>
                <th className="px-4 py-3 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل السندات...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد سندات مطابقة للبحث الحالي.
                  </td>
                </tr>
              ) : (
                items.map((p) => {
                  const dirMeta = PAYMENT_DIRECTION_META[p.direction];
                  const allocCount = p._count?.allocations ?? p.allocations?.length ?? 0;

                  return (
                    <tr key={p.id} className="transition-colors hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-text tabular-nums">{p.referenceNo}</span>
                          {p.cancelledAt && <Badge tone="danger">ملغى</Badge>}
                        </div>
                        <div className="text-[12px] text-text-secondary tabular-nums">
                          {formatDateTime(p.paidAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-text">{p.party.name}</div>
                        <div className="text-[12px] text-text-secondary tabular-nums">{p.party.code}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge tone={dirMeta.tone}>{dirMeta.ar}</Badge>
                          <span className="text-[13px] text-text-secondary">
                            {getDomainLabel(p.method)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        <span
                          className={
                            p.cancelledAt
                              ? 'text-text-secondary line-through'
                              : p.direction === 'RECEIPT'
                                ? 'text-success'
                                : 'text-text'
                          }
                        >
                          {formatMoney(p.amount, {
                            symbol: p.currency.symbol,
                            decimals: p.currency.decimalPlaces ?? 2,
                          })}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-text-secondary tabular-nums">
                        {allocCount > 0 ? `${allocCount} حوالة` : 'على الحساب'}
                      </td>
                      <td className="px-4 py-3 text-left">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void openDetailModal(p)}
                          icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                        >
                          التفاصيل
                        </Button>
                        <Button variant="secondary" size="sm" className="ms-2" onClick={() => printPayment(p)}>
                          طباعة
                        </Button>
                        {canCreate && !p.cancelledAt && (
                          <Button
                            variant="danger"
                            size="sm"
                            className="ms-2"
                            onClick={() => setCancelTarget(p)}
                            icon={<Ban className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            إلغاء السند
                          </Button>
                        )}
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

      {/* Create Payment Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="تسجيل سند قبض أو دفع"
        subtitle="يمكن حفظ السند على الحساب أو توزيعه على 1 أو أكثر من الحوالات"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError && <Alert tone="error" message={formError} />}

          {/* Direction chips */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'RECEIPT', label: 'سند قبض (من المرسل)' },
                { value: 'PAYOUT', label: 'سند دفع (للمستلم)' },
              ] as const
            ).map((opt) => {
              const selected = direction === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDirection(opt.value);
                    resetCandidatesOnKeyChange(partyId, currencyId);
                  }}
                  className={`rounded-xl border py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-primary/40 bg-primary-tint text-primary'
                      : 'border-border bg-surface text-text-secondary hover:text-text'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="الطرف"
              value={partyId}
              onChange={(e) => {
                const next = e.target.value;
                setPartyId(next);
                resetCandidatesOnKeyChange(next, currencyId);
              }}
              error={fieldErrors.partyId}
            >
              <option value="">اختر الطرف</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </Select>

            <Select
              label="العملة"
              value={currencyId}
              onChange={(e) => {
                const next = e.target.value;
                setCurrencyId(next);
                resetCandidatesOnKeyChange(partyId, next);
              }}
              error={fieldErrors.currencyId}
            >
              <option value="">اختر العملة</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="قيمة السند"
              type="number"
              step="any"
              dir="ltr"
              placeholder="400"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              error={fieldErrors.amount}
              className="text-left tabular-nums"
            />

            <Select
              label="طريقة الدفع"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              error={fieldErrors.method}
            >
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Optional 0..N Allocations */}
          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[13px] font-semibold text-text">توزيع السند على الحوالات (اختياري)</div>
                <div className="text-[11px] text-text-secondary">
                  {partyId && currencyId
                    ? loadingCandidates
                      ? 'جارٍ تحميل الحوالات المؤهلة...'
                      : `عدد الحوالات المؤهلة لهذا الطرف والعملة: ${candidateTransfers.length}`
                    : 'اختر الطرف والعملة أولاً لعرض الحوالات المؤهلة'}
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!partyId || !currencyId || loadingCandidates || candidateTransfers.length === 0}
                onClick={addAllocationRow}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                إضافة حوالة
              </Button>
            </div>

            {allocations.length > 0 && (
              <div className="space-y-2.5">
                {allocations.map((row, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-divider bg-card p-2.5 sm:grid-cols-12 sm:items-start"
                  >
                    <div className="sm:col-span-7">
                      <Select
                        value={row.transferId}
                        onChange={(e) => updateAllocationRow(index, { transferId: e.target.value })}
                        error={fieldErrors[`allocations.${index}.transferId`]}
                      >
                        <option value="">اختر الحوالة</option>
                        {candidateTransfers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.referenceNo} — {formatMoney(direction === 'RECEIPT' ? t.amount : (t.receiverAmount ?? t.amount), { symbol: (direction === 'RECEIPT' ? t.currency : (t.receiverCurrency ?? t.currency)).symbol })}
                            {t.senderFullName || t.receiverFullName
                              ? ` • ${t.senderFullName || '—'} ← ${t.receiverFullName || '—'}`
                              : ''}{' '}
                            ({TRANSFER_STATUS_META[t.status].ar})
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="sm:col-span-4">
                      <Input
                        type="number"
                        step="any"
                        dir="ltr"
                        placeholder="المبلغ الموزع"
                        value={row.allocatedAmount}
                        onChange={(e) =>
                          updateAllocationRow(index, { allocatedAmount: e.target.value })
                        }
                        error={fieldErrors[`allocations.${index}.allocatedAmount`]}
                        className="text-left tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => removeAllocationRow(index)}
                        aria-label="حذف السطر"
                        className="rounded-xl border border-border bg-surface p-2 text-text-secondary hover:border-error hover:text-error cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-2.5 text-[12px] tabular-nums">
                  <span className="text-text-secondary">
                    الموزّع:{' '}
                    <strong className={isOverAllocated ? 'text-error' : 'text-text'}>
                      {formatMoney(allocatedSumDec, { symbol: selectedCurrency?.symbol })}
                    </strong>
                  </span>
                  <span className="text-text-secondary">
                    غير موزّع (على الحساب):{' '}
                    <strong className={isOverAllocated ? 'text-error' : 'text-success'}>
                      {formatMoney(remainingUnallocatedDec, { symbol: selectedCurrency?.symbol })}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pay-notes" className="block text-[13px] font-medium text-text-secondary">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="pay-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="رقم الإيصال البنكي أو أي تفاصيل إضافية..."
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              حفظ السند
            </Button>
          </div>
        </form>
      </Modal>

      {/* Payment Details Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? `سند ${detail.referenceNo}` : 'تفاصيل السند'}
        subtitle={detail ? formatDateTime(detail.paidAt) : undefined}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          {detailError && <Alert tone="error" message={detailError} />}

          {detail && (
            <>
              {detail.cancelledAt && (
                <Alert
                  tone="error"
                  message={`سند ملغى بتاريخ ${formatDateTime(detail.cancelledAt)}${detail.cancelledBy ? ` بواسطة ${detail.cancelledBy.fullName}` : ''} — السبب: ${detail.cancelReason ?? ''}`}
                />
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3.5 text-[13px]">
                <div>
                  <div className="text-text-secondary">الطرف</div>
                  <div className="mt-0.5 font-medium text-text">
                    {detail.party.name} ({detail.party.code})
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">الاتجاه والطريقة</div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <Badge tone={PAYMENT_DIRECTION_META[detail.direction].tone}>
                      {PAYMENT_DIRECTION_META[detail.direction].ar}
                    </Badge>
                    <span className="text-text">{getDomainLabel(detail.method)}</span>
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">المبلغ</div>
                  <div className="mt-0.5 text-[16px] font-semibold text-text tabular-nums">
                    {formatMoney(detail.amount, { symbol: detail.currency.symbol })}
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">سعر الصرف المطبّق</div>
                  <div className="mt-0.5 text-text tabular-nums">
                    {formatMoney(detail.appliedRateToBase, { decimals: 4 })}
                  </div>
                </div>
                {detail.notes && (
                  <div className="col-span-2 border-t border-divider pt-2">
                    <div className="text-text-secondary">ملاحظات</div>
                    <div className="mt-0.5 text-text">{detail.notes}</div>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 text-[13px] font-semibold text-text">الحوالات الموزع عليها</div>
                {detailLoading ? (
                  <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                    جارٍ تحميل التوزيعات...
                  </div>
                ) : detail.allocations && detail.allocations.length > 0 ? (
                  <div className="divide-y divide-divider rounded-xl border border-border bg-surface text-[13px]">
                    {detail.allocations.map((alloc) => (
                      <div key={alloc.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-text tabular-nums">
                              {alloc.transfer.referenceNo}
                            </span>
                            <Badge tone={TRANSFER_STATUS_META[alloc.transfer.status].tone}>
                              {TRANSFER_STATUS_META[alloc.transfer.status].ar}
                            </Badge>
                          </div>
                          {(alloc.transfer.senderFullName || alloc.transfer.receiverFullName) && (
                            <div className="mt-0.5 text-[12px] text-text-secondary">
                              {alloc.transfer.senderFullName || '—'} ← {alloc.transfer.receiverFullName || '—'}
                            </div>
                          )}
                        </div>
                        <span className="font-semibold text-text tabular-nums">
                          {formatMoney(alloc.allocatedAmount, { symbol: detail.currency.symbol })}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                    هذا السند مسجل على الحساب دون توزيع مباشر على حوالات.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>

      <ReasonModal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `إلغاء السند ${cancelTarget.referenceNo}` : 'إلغاء السند'}
        subtitle="سيُعكس أثره على الأرصدة والحوالات والصندوق، ويبقى في السجل"
        confirmLabel="تأكيد الإلغاء"
        onConfirm={handleCancel}
      />
    </div>
  );
}