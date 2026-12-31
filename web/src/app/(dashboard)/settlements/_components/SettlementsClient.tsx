'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  canApproveOrRejectSettlement,
  canSubmitSettlement,
  canVoidSettlement,
  createSettlementSchema,
  formatDateTime,
  formatMoney,
  hasPermission,
  PAYMENT_DIRECTION_META,
  SETTLEMENT_STATUS_META,
  sumDecimals,
  useDebouncedValue,
  usePagination,
  WaseelApiError,
  type PaginationMeta,
  type Payment,
  type Settlement,
  type SettlementStatus,
  type Transfer,
} from '@shared';
import {
  Ban,
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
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

type StatusTab = 'ALL' | SettlementStatus;

interface LineItemDraft {
  kind: 'TRANSFER' | 'PAYMENT';
  targetId: string;
  settledAmount: string;
}

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: 'ALL', label: 'الكل' },
  { key: 'PENDING_APPROVAL', label: 'بانتظار الاعتماد' },
  { key: 'DRAFT', label: 'مسودات' },
  { key: 'POSTED', label: 'معتمدة' },
  { key: 'REJECTED', label: 'مرفوضة' },
  { key: 'VOIDED', label: 'مُبطلة' },
];

export default function SettlementsClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'settlements:create');

  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies);

  const { page, limit, setPage, resetPage } = usePagination(1, 20);
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [partyFilter, setPartyFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');

  const [items, setItems] = useState<Settlement[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [partyId, setPartyId] = useState('');
  const [currencyId, setCurrencyId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitForApproval, setSubmitForApproval] = useState(true);
  const [draftItems, setDraftItems] = useState<LineItemDraft[]>([
    { kind: 'TRANSFER', targetId: '', settledAmount: '' },
  ]);
  const [candidateTransfers, setCandidateTransfers] = useState<Transfer[]>([]);
  const [candidatePayments, setCandidatePayments] = useState<Payment[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Detail & lifecycle action state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<Settlement | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Settlement | null>(null);
  const [voidTarget, setVoidTarget] = useState<Settlement | null>(null);

  useEffect(() => {
    void useReferenceStore.getState().refreshAll();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await waseelApi.settlements.list({
          page,
          limit,
          status: statusTab === 'ALL' ? undefined : statusTab,
          search: debouncedSearch.trim() || undefined,
          partyId: partyFilter || undefined,
          currencyId: currencyFilter || undefined,
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل قائمة التسويات');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, statusTab, debouncedSearch, partyFilter, currencyFilter, reloadTick]);

  // Load candidate transfers & payments for selected party + currency (no-store)
  useEffect(() => {
    if (!createOpen || !partyId || !currencyId) return;
    let cancelled = false;

    async function loadCandidates() {
      try {
        const [trfRes, payRes] = await Promise.all([
          waseelApi.transfers.list({ partyId, currencyId, page: 1, limit: 100 }),
          waseelApi.payments.list({ partyId, currencyId, page: 1, limit: 100 }),
        ]);
        if (cancelled) return;
        setCandidateTransfers(
          trfRes.items.filter((t) => {
            if (t.status === 'CANCELLED') return false;
            const effSender =
              t.senderSettlementMode === 'ACCOUNT' && t.senderPersonPartyId
                ? t.senderPersonPartyId
                : t.senderPartyId;
            const effReceiver =
              t.receiverSettlementMode === 'ACCOUNT' && t.receiverPersonPartyId
                ? t.receiverPersonPartyId
                : t.receiverPartyId;
            return (effSender === partyId && t.currencyId === currencyId) || (effReceiver === partyId && (t.receiverCurrencyId ?? t.currencyId) === currencyId);
          }),
        );
        setCandidatePayments(payRes.items.filter((p) => !p.cancelledAt));
      } catch {
        if (!cancelled) {
          setCandidateTransfers([]);
          setCandidatePayments([]);
        }
      } finally {
        if (!cancelled) setLoadingCandidates(false);
      }
    }

    void loadCandidates();
    return () => {
      cancelled = true;
    };
  }, [createOpen, partyId, currencyId]);

  function triggerReload() {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }

  function openCreateModal() {
    const defaultCurr = currencies.find((c) => c.isBase)?.id ?? currencies[0]?.id ?? '';
    setPartyId('');
    setCurrencyId(defaultCurr);
    setNotes('');
    setSubmitForApproval(true);
    setDraftItems([{ kind: 'TRANSFER', targetId: '', settledAmount: '' }]);
    setCandidateTransfers([]);
    setCandidatePayments([]);
    setFieldErrors({});
    setFormError(null);
    setCreateOpen(true);
  }

  function handleScopeChange(nextParty: string, nextCurrency: string) {
    setDraftItems([{ kind: 'TRANSFER', targetId: '', settledAmount: '' }]);
    setCandidateTransfers([]);
    setCandidatePayments([]);
    setLoadingCandidates(Boolean(nextParty && nextCurrency));
  }

  function addDraftItem() {
    setDraftItems((prev) => [...prev, { kind: 'TRANSFER', targetId: '', settledAmount: '' }]);
  }

  function updateDraftItem(index: number, patch: Partial<LineItemDraft>) {
    setDraftItems((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  }

  function removeDraftItem(index: number) {
    setDraftItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function refreshDetail(id: string) {
    const full = await waseelApi.settlements.getById(id);
    setDetail(full);
  }

  async function openDetailModal(settlement: Settlement) {
    setDetail(settlement);
    setDetailError(null);
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      await refreshDetail(settlement.id);
    } catch (err) {
      setDetailError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل تفاصيل التسوية');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const mappedItems = draftItems.map((row) => ({
      ...(row.kind === 'TRANSFER' ? { transferId: row.targetId } : { paymentId: row.targetId }),
      settledAmount: row.settledAmount,
    }));

    const parsed = createSettlementSchema.safeParse({
      partyId,
      currencyId,
      notes,
      submitForApproval,
      items: mappedItems,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      if (errs.items || parsed.error.issues[0]?.message) {
        setFormError(errs.items ?? parsed.error.issues[0].message);
      }
      return;
    }

    setSaving(true);
    try {
      const created = await waseelApi.settlements.create({
        partyId: parsed.data.partyId,
        currencyId: parsed.data.currencyId,
        notes: parsed.data.notes || undefined,
        submitForApproval: parsed.data.submitForApproval,
        items: parsed.data.items.map((item) => ({
          transferId: item.transferId || undefined,
          paymentId: item.paymentId || undefined,
          settledAmount: item.settledAmount,
        })),
      });
      setCreateOpen(false);
      setSuccessMsg(
        created.status === 'PENDING_APPROVAL'
          ? `تم إنشاء وإرسال التسوية ${created.referenceNo} للاعتماد`
          : `تم حفظ مسودة التسوية ${created.referenceNo}`,
      );
      triggerReload();
    } catch (err) {
      setFormError(err instanceof WaseelApiError ? err.message : 'تعذر إنشاء التسوية');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitSettlement(settlement: Settlement) {
    setActionBusy(true);
    setDetailError(null);
    setError(null);
    try {
      await waseelApi.settlements.submit(settlement.id);
      setSuccessMsg(`تم إرسال التسوية ${settlement.referenceNo} للاعتماد`);
      if (detail?.id === settlement.id) await refreshDetail(settlement.id);
      triggerReload();
    } catch (err) {
      const msg = err instanceof WaseelApiError ? err.message : 'تعذر إرسال التسوية للاعتماد';
      setDetailError(msg);
      setError(msg);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleApproveSettlement(settlement: Settlement) {
    setActionBusy(true);
    setDetailError(null);
    setError(null);
    try {
      await waseelApi.settlements.approve(settlement.id);
      setSuccessMsg(`تم اعتماد التسوية ${settlement.referenceNo} وترحيلها (POSTED)`);
      if (detail?.id === settlement.id) await refreshDetail(settlement.id);
      triggerReload();
    } catch (err) {
      const msg = err instanceof WaseelApiError ? err.message : 'تعذر اعتماد التسوية';
      setDetailError(msg);
      setError(msg);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRejectSettlement(reason: string) {
    if (!rejectTarget) return;
    await waseelApi.settlements.reject(rejectTarget.id, reason);
    setSuccessMsg(`تم رفض التسوية ${rejectTarget.referenceNo} وتحرير المبالغ المحجوزة`);
    if (detail?.id === rejectTarget.id) await refreshDetail(rejectTarget.id);
    triggerReload();
  }

  async function handleVoidSettlement(reason: string) {
    if (!voidTarget) return;
    await waseelApi.settlements.void(voidTarget.id, reason);
    setSuccessMsg(`تم إبطال التسوية ${voidTarget.referenceNo}`);
    if (detail?.id === voidTarget.id) await refreshDetail(voidTarget.id);
    triggerReload();
  }

  const selectedCurrency = currencies.find((c) => c.id === currencyId);
  const draftTotalDec = sumDecimals(draftItems.map((i) => i.settledAmount));

  function getTransferRemainingLabel(t: Transfer): string {
    if (!t.settlementSummary) return '';
    const effSender =
      t.senderSettlementMode === 'ACCOUNT' && t.senderPersonPartyId
        ? t.senderPersonPartyId
        : t.senderPartyId;
    const isSender = effSender === partyId && t.currencyId === currencyId;
    const rem = isSender
      ? t.settlementSummary.senderRemainingToSettle
      : t.settlementSummary.receiverRemainingToSettle;
    const sym = (isSender ? t.currency : (t.receiverCurrency ?? t.currency)).symbol;
    return ` — متبقي: ${formatMoney(rem, { symbol: sym })}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="التسويات والاعتماد"
        subtitle="دورة الاعتماد الثنائية: مسودة ← بانتظار الاعتماد ← معتمدة / مرفوضة / مُبطلة"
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
                تسوية جديدة
              </Button>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      {/* Status Queue Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const selected = statusTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusTab(tab.key);
                setLoading(true);
                resetPage();
              }}
              className={`rounded-xl border px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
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

      {/* Filter Bar */}
      <Card>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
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
                placeholder="STL-..."
                dir="ltr"
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-left text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="md:col-span-5">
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

          <div className="md:col-span-3">
            <Select
              label="العملة"
              value={currencyFilter}
              onChange={(e) => {
                setCurrencyFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">جميع العملات</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Settlements Table */}
      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">المرجع والتاريخ</th>
                <th className="px-4 py-3">الطرف</th>
                <th className="px-4 py-3">الإجمالي والبنود</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-4 py-3">المنشئ / المراجع</th>
                <th className="px-4 py-3 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل التسويات...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد تسويات في هذا التصنيف.
                  </td>
                </tr>
              ) : (
                items.map((s) => {
                  const statusMeta = SETTLEMENT_STATUS_META[s.status];
                  const count = s._count?.items ?? s.items?.length ?? 0;

                  return (
                    <tr key={s.id} className="transition-colors hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-text tabular-nums">{s.referenceNo}</div>
                        <div className="text-[12px] text-text-secondary tabular-nums">
                          {formatDateTime(s.settledAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-text">{s.party.name}</div>
                        <div className="text-[12px] text-text-secondary tabular-nums">{s.party.code}</div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <div className="font-semibold text-text">
                          {formatMoney(s.totalAmount, {
                            symbol: s.currency.symbol,
                            decimals: s.currency.decimalPlaces ?? 2,
                          })}
                        </div>
                        <div className="text-[12px] text-text-secondary">{count} بند</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusMeta.tone}>{statusMeta.ar}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary">
                        <div>المنشئ: {s.createdBy?.fullName || '—'}</div>
                        <div>المراجع: {s.reviewedBy?.fullName || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void openDetailModal(s)}
                            icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            مراجعة
                          </Button>
                          {canApproveOrRejectSettlement(s.status, user) && (
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={actionBusy}
                              onClick={() => void handleApproveSettlement(s)}
                              icon={<CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              اعتماد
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

      {/* Create Settlement Proposal Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء مقترح تسوية"
        subtitle="اربط كل بند إما بحوالة واحدة أو بدفعة واحدة، ثم احفظ كمسودة أو أرسل مباشرة للاعتماد"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError && <Alert tone="error" message={formError} />}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="الطرف"
              value={partyId}
              onChange={(e) => {
                const next = e.target.value;
                setPartyId(next);
                handleScopeChange(next, currencyId);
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
                handleScopeChange(partyId, next);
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

          {/* Initial status selection */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSubmitForApproval(true)}
              className={`rounded-xl border py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                submitForApproval
                  ? 'border-primary/40 bg-primary-tint text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text'
              }`}
            >
              إرسال مباشر للاعتماد (PENDING_APPROVAL)
            </button>
            <button
              type="button"
              onClick={() => setSubmitForApproval(false)}
              className={`rounded-xl border py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                !submitForApproval
                  ? 'border-primary/40 bg-primary-tint text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text'
              }`}
            >
              حفظ كمسودة (DRAFT)
            </button>
          </div>

          {/* Line Items */}
          <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[13px] font-semibold text-text">بنود المطابقة والتسوية</div>
                <div className="text-[11px] text-text-secondary">
                  {partyId && currencyId
                    ? loadingCandidates
                      ? 'جارٍ تحميل الحوالات والدفعات...'
                      : `متاح: ${candidateTransfers.length} حوالة • ${candidatePayments.length} سند`
                    : 'اختر الطرف والعملة أولاً'}
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!partyId || !currencyId || loadingCandidates}
                onClick={addDraftItem}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                إضافة بند
              </Button>
            </div>

            <div className="space-y-2.5">
              {draftItems.map((row, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-divider bg-card p-2.5 sm:grid-cols-12 sm:items-start"
                >
                  <div className="sm:col-span-3">
                    <Select
                      value={row.kind}
                      onChange={(e) =>
                        updateDraftItem(index, {
                          kind: e.target.value as 'TRANSFER' | 'PAYMENT',
                          targetId: '',
                        })
                      }
                    >
                      <option value="TRANSFER">حوالة</option>
                      <option value="PAYMENT">سند دفعة</option>
                    </Select>
                  </div>

                  <div className="sm:col-span-5">
                    {row.kind === 'TRANSFER' ? (
                      <Select
                        value={row.targetId}
                        disabled={!partyId || !currencyId || loadingCandidates}
                        onChange={(e) => updateDraftItem(index, { targetId: e.target.value })}
                        error={fieldErrors[`items.${index}.transferId`]}
                      >
                        <option value="">اختر الحوالة</option>
                        {candidateTransfers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.referenceNo} ({formatMoney(t.amount, { symbol: t.currency.symbol })})
                            {t.senderFullName || t.receiverFullName
                              ? ` • ${t.senderFullName || '—'} ← ${t.receiverFullName || '—'}`
                              : ''}
                            {getTransferRemainingLabel(t)}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Select
                        value={row.targetId}
                        disabled={!partyId || !currencyId || loadingCandidates}
                        onChange={(e) => updateDraftItem(index, { targetId: e.target.value })}
                        error={fieldErrors[`items.${index}.paymentId`]}
                      >
                        <option value="">اختر السند</option>
                        {candidatePayments.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.referenceNo} — {PAYMENT_DIRECTION_META[p.direction].ar} ({formatMoney(p.amount, { symbol: p.currency.symbol })})
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <Input
                      type="number"
                      step="any"
                      dir="ltr"
                      placeholder="المبلغ"
                      value={row.settledAmount}
                      onChange={(e) => updateDraftItem(index, { settledAmount: e.target.value })}
                      error={fieldErrors[`items.${index}.settledAmount`]}
                      className="text-left tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end pt-1">
                    {draftItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDraftItem(index)}
                        aria-label="حذف البند"
                        className="rounded-xl border border-border bg-surface p-2 text-text-secondary hover:border-error hover:text-error cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-divider pt-2.5 text-[13px] tabular-nums">
              <span className="text-text-secondary">إجمالي مبلغ التسوية:</span>
              <span className="text-[16px] font-semibold text-text">
                {formatMoney(draftTotalDec, {
                  symbol: selectedCurrency?.symbol,
                  decimals: selectedCurrency?.decimalPlaces ?? 2,
                })}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="stl-notes" className="block text-[13px] font-medium text-text-secondary">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="stl-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات المطابقة والمراجعة..."
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {submitForApproval ? 'إنشاء وإرسال للاعتماد' : 'حفظ كمسودة'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Settlement Details & Maker-Checker Review Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? `تسوية ${detail.referenceNo}` : 'تفاصيل التسوية'}
        subtitle={detail ? formatDateTime(detail.settledAt) : undefined}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {detailError && <Alert tone="error" message={detailError} />}

          {detail && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3.5">
                <Badge tone={SETTLEMENT_STATUS_META[detail.status].tone}>
                  {SETTLEMENT_STATUS_META[detail.status].ar}
                </Badge>

                <div className="flex flex-wrap items-center gap-2">
                  {canSubmitSettlement(detail.status, user) && (
                    <Button
                      variant="primary"
                      size="sm"
                      loading={actionBusy}
                      onClick={() => void handleSubmitSettlement(detail)}
                      icon={<Send className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    >
                      إرسال للاعتماد
                    </Button>
                  )}

                  {canApproveOrRejectSettlement(detail.status, user) && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={actionBusy}
                        onClick={() => void handleApproveSettlement(detail)}
                        icon={<CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      >
                        اعتماد (POSTED)
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={actionBusy}
                        onClick={() => setRejectTarget(detail)}
                        icon={<XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      >
                        رفض
                      </Button>
                    </>
                  )}

                  {canVoidSettlement(detail.status, user) && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={actionBusy}
                      onClick={() => setVoidTarget(detail)}
                      icon={<Ban className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    >
                      إبطال (VOID)
                    </Button>
                  )}
                </div>
              </div>

              {detail.status === 'REJECTED' && detail.rejectionReason && (
                <Alert tone="error" message={`سبب الرفض: ${detail.rejectionReason}`} />
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3.5 text-[13px]">
                <div>
                  <div className="text-text-secondary">الطرف</div>
                  <div className="mt-0.5 font-medium text-text">
                    {detail.party.name} ({detail.party.code})
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">إجمالي التسوية</div>
                  <div className="mt-0.5 text-[16px] font-semibold text-text tabular-nums">
                    {formatMoney(detail.totalAmount, { symbol: detail.currency.symbol })}
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">أُنشئت بواسطة</div>
                  <div className="mt-0.5 text-text">
                    {detail.createdBy?.fullName || '—'}
                    {detail.submittedAt && (
                      <div className="text-[11px] text-text-secondary tabular-nums">
                        أُرسلت: {formatDateTime(detail.submittedAt)}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">المراجعة والاعتماد</div>
                  <div className="mt-0.5 text-text">
                    {detail.reviewedBy?.fullName || 'لم تتم المراجعة بعد'}
                    {detail.reviewedAt && (
                      <div className="text-[11px] text-text-secondary tabular-nums">
                        {formatDateTime(detail.reviewedAt)}
                      </div>
                    )}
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
                <div className="mb-2 text-[13px] font-semibold text-text">البنود المُسوّاة</div>
                {detailLoading ? (
                  <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                    جارٍ تحميل البنود...
                  </div>
                ) : detail.items && detail.items.length > 0 ? (
                  <div className="divide-y divide-divider rounded-xl border border-border bg-surface text-[13px]">
                    {detail.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          {item.transfer ? (
                            <div>
                              <div className="flex items-center gap-2">
                                <Badge tone="info">حوالة</Badge>
                                <span className="font-medium text-text tabular-nums">
                                  {item.transfer.referenceNo}
                                </span>
                              </div>
                              {(item.transfer.senderFullName || item.transfer.receiverFullName) && (
                                <div className="mt-0.5 text-[12px] text-text-secondary">
                                  {item.transfer.senderFullName || '—'} ← {item.transfer.receiverFullName || '—'}
                                </div>
                              )}
                            </div>
                          ) : item.payment ? (
                            <>
                              <Badge tone={PAYMENT_DIRECTION_META[item.payment.direction].tone}>
                                {PAYMENT_DIRECTION_META[item.payment.direction].ar}
                              </Badge>
                              <span className="font-medium text-text tabular-nums">
                                {item.payment.referenceNo}
                              </span>
                            </>
                          ) : (
                            <span className="text-text-secondary">—</span>
                          )}
                        </div>
                        <span className="font-semibold text-text tabular-nums">
                          {formatMoney(item.settledAmount, { symbol: detail.currency.symbol })}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                    لا توجد بنود مرتبطة.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>

      <ReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={rejectTarget ? `رفض التسوية ${rejectTarget.referenceNo}` : 'رفض التسوية'}
        subtitle="سيتم نقل التسوية إلى REJECTED وتحرير المبالغ المحجوزة فوراً"
        confirmLabel="تأكيد الرفض"
        onConfirm={handleRejectSettlement}
      />

      <ReasonModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={voidTarget ? `إبطال التسوية ${voidTarget.referenceNo}` : 'إبطال التسوية'}
        subtitle="سيتم إبطال التسوية (VOIDED) وتسجيل السبب في سجل التدقيق"
        confirmLabel="تأكيد الإبطال"
        onConfirm={handleVoidSettlement}
      />
    </div>
  );
}