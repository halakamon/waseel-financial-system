'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  CASH_COUNT_STATUS_META,
  CASH_COUNT_VARIANCE_META,
  formatDateTime,
  formatMoney,
  hasPermission,
  reasonSchema,
  toDecimal,
  usePagination,
  WaseelApiError,
  type CashCount,
  type CashCountPreviewResponse,
  type CashCountStatus,
  type PaginationMeta,
} from '@shared';
import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAuthStore, waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';

interface CountInputRow {
  currencyId: string;
  currencyCode: string;
  currencyName: string;
  currencySymbol: string;
  decimalPlaces: number;
  openingBaseline: string;
  cashReceipts: string;
  cashPayouts: string;
  expectedAmount: string;
  actualAmount: string;
  notes: string;
}

export default function CashCountsClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'payments:create');
  const canVoid = hasPermission(user, 'transfers:cancel');

  const [preview, setPreview] = useState<CashCountPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [items, setItems] = useState<CashCount[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'' | CashCountStatus>('');
  const { page, limit, setPage, resetPage } = usePagination(1, 15);
  const [reloadTick, setReloadTick] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [countRows, setCountRows] = useState<CountInputRow[]>([]);
  const [countNotes, setCountNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Detail modal
  const [detailTarget, setDetailTarget] = useState<CashCount | null>(null);

  // Void modal
  const [voidTarget, setVoidTarget] = useState<CashCount | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  // Approving draft id
  const [approvingId, setApprovingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadPreview() {
      try {
        const res = await waseelApi.cashCounts.getPreview();
        if (cancelled) return;
        setPreview(res);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل الرصيد المتوقع للصندوق');
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }
    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  useEffect(() => {
    let cancelled = false;
    async function loadList() {
      try {
        const res = await waseelApi.cashCounts.list({
          status: statusFilter || undefined,
          page,
          limit,
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل سجل الجرد');
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }
    void loadList();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, page, limit, reloadTick]);

  function triggerReload() {
    setLoadingPreview(true);
    setLoadingList(true);
    setReloadTick((t) => t + 1);
  }

  function openCreateModal() {
    if (!preview) return;
    setCountRows(
      preview.items.map((i) => ({
        ...i,
        actualAmount: toDecimal(i.expectedAmount).gte(0)
          ? toDecimal(i.expectedAmount).toString()
          : '0',
        notes: '',
      })),
    );
    setCountNotes('');
    setCreateError(null);
    setCreateOpen(true);
  }

  async function submitCount(approveImmediately: boolean) {
    setCreateError(null);

    const payloadItems: Array<{ currencyId: string; actualAmount: number; notes?: string }> = [];
    for (const row of countRows) {
      const numeric = Number(row.actualAmount);
      if (!Number.isFinite(numeric) || numeric < 0) {
        setCreateError(`يرجى إدخال مبلغ فعلي صالح (0 أو أكبر) للعملة ${row.currencyCode}`);
        return;
      }
      payloadItems.push({
        currencyId: row.currencyId,
        actualAmount: numeric,
        notes: row.notes.trim() || undefined,
      });
    }

    setSaving(true);
    try {
      const created = await waseelApi.cashCounts.create({
        items: payloadItems,
        approveImmediately,
        notes: countNotes.trim() || undefined,
      });
      setCreateOpen(false);
      setSuccessMsg(
        approveImmediately
          ? `تم اعتماد الجرد ${created.referenceNo} وتحديث رصيد الأساس للجرد القادم`
          : `تم حفظ مسودة الجرد ${created.referenceNo} بنجاح`,
      );
      triggerReload();
    } catch (err) {
      setCreateError(err instanceof WaseelApiError ? err.message : 'تعذر حفظ الجرد');
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveDraft(count: CashCount) {
    setApprovingId(count.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await waseelApi.cashCounts.approve(count.id);
      setSuccessMsg(`تم اعتماد الجرد ${count.referenceNo} وتعيينه كأساس للجرد القادم`);
      triggerReload();
    } catch (err) {
      setError(err instanceof WaseelApiError ? err.message : 'تعذر اعتماد الجرد');
    } finally {
      setApprovingId(null);
    }
  }

  async function handleVoid(e: FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setVoidError(null);

    const parsed = reasonSchema.safeParse({ reason: voidReason });
    if (!parsed.success) {
      setVoidError(parsed.error.issues[0]?.message ?? 'السبب مطلوب');
      return;
    }

    setVoiding(true);
    try {
      await waseelApi.cashCounts.voidCount(voidTarget.id, parsed.data.reason);
      setVoidTarget(null);
      setVoidReason('');
      setSuccessMsg(`تم إلغاء الجرد ${voidTarget.referenceNo}`);
      triggerReload();
    } catch (err) {
      setVoidError(err instanceof WaseelApiError ? err.message : 'تعذر إلغاء الجرد');
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="جرد الصندوق"
        subtitle={
          preview?.baselineCount
            ? `يُحتسب المتوقع بدءاً من آخر جرد معتمد (${preview.baselineCount.referenceNo} — ${formatDateTime(preview.baselineCount.countedAt)})`
            : 'مطابقة النقد الفعلي في الصندوق لكل عملة مع المتوقع في النظام (تطابق / زيادة / نقص)'
        }
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={loadingPreview || loadingList}
              onClick={triggerReload}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              تحديث
            </Button>
            {canCreate && (
              <Button
                variant="primary"
                size="sm"
                disabled={!preview || preview.items.length === 0}
                onClick={openCreateModal}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                جرد جديد
              </Button>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      {/* Live Expected Cash Cards */}
      {preview && preview.items.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {preview.items.map((c) => (
            <Card key={c.currencyId}>
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-text">
                  {c.currencyCode} ({c.currencySymbol})
                </span>
                <span className="text-[11px] text-text-secondary">{c.currencyName}</span>
              </div>
              <div className="mt-2 text-[20px] font-semibold text-text tabular-nums">
                {formatMoney(c.expectedAmount, {
                  symbol: c.currencySymbol,
                  decimals: c.decimalPlaces,
                })}
              </div>
              <div className="mt-2 space-y-1 border-t border-divider pt-2 text-[11px] text-text-secondary tabular-nums">
                <div className="flex justify-between">
                  <span>أساس الجرد السابق:</span>
                  <span>{formatMoney(c.openingBaseline, { decimals: c.decimalPlaces })}</span>
                </div>
                <div className="flex justify-between text-success">
                  <span>+ قبض نقدي:</span>
                  <span>{formatMoney(c.cashReceipts, { decimals: c.decimalPlaces })}</span>
                </div>
                <div className="flex justify-between text-error">
                  <span>− دفع نقدي:</span>
                  <span>{formatMoney(c.cashPayouts, { decimals: c.decimalPlaces })}</span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Filter */}
      <Card>
        <div className="max-w-xs">
          <Select
            label="تصفية حسب حالة الجرد"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | CashCountStatus);
              setLoadingList(true);
              resetPage();
            }}
          >
            <option value="">جميع الحالات</option>
            <option value="APPROVED">معتمد</option>
            <option value="DRAFT">مسودة</option>
            <option value="VOIDED">ملغى</option>
          </Select>
        </div>
      </Card>

      {/* History Table */}
      <Card title="سجل عمليات الجرد" noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">المرجع والتاريخ</th>
                <th className="px-4 py-3">نتيجة المطابقة</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-4 py-3">بواسطة</th>
                <th className="px-4 py-3 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider tabular-nums">
              {loadingList && items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل سجل الجرد...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد عمليات جرد مسجلة بعد.
                  </td>
                </tr>
              ) : (
                items.map((count) => {
                  const statusMeta = CASH_COUNT_STATUS_META[count.status];
                  return (
                    <tr key={count.id} className="transition-colors hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-text">{count.referenceNo}</div>
                        <div className="text-[11px] text-text-secondary">
                          {formatDateTime(count.countedAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {count.items.map((item) => {
                            const vMeta = CASH_COUNT_VARIANCE_META[item.varianceType];
                            return (
                              <Badge key={item.id} tone={vMeta.tone}>
                                {item.currency.code}: {vMeta.ar}
                                {item.varianceType !== 'MATCHED' &&
                                  ` (${formatMoney(item.varianceAmount, {
                                    decimals: item.currency.decimalPlaces ?? 2,
                                    showSign: true,
                                  })})`}
                              </Badge>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusMeta.tone}>{statusMeta.ar}</Badge>
                        {count.voidReason && (
                          <div className="mt-0.5 text-[11px] text-error">{count.voidReason}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary">
                        <div>{count.createdBy?.fullName ?? '—'}</div>
                        {count.approvedBy && (
                          <div className="text-[11px] text-success">
                            اعتماد: {count.approvedBy.fullName}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setDetailTarget(count)}
                            icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            التفاصيل
                          </Button>
                          {canCreate && count.status === 'DRAFT' && (
                            <Button
                              variant="primary"
                              size="sm"
                              loading={approvingId === count.id}
                              onClick={() => void handleApproveDraft(count)}
                              icon={<CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                            >
                              اعتماد
                            </Button>
                          )}
                          {canVoid && count.status !== 'VOIDED' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setVoidTarget(count);
                                setVoidReason('');
                                setVoidError(null);
                              }}
                              icon={<Ban className="h-3.5 w-3.5 text-error" strokeWidth={1.75} />}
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
          disabled={loadingList}
          onPageChange={(next) => {
            setLoadingList(true);
            setPage(next);
          }}
        />
      </Card>

      {/* New Cash Count Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إجراء جرد جديد للصندوق"
        subtitle="أدخل المبلغ النقدي الفعلي الموجود في الصندوق لكل عملة لمقارنته مع المتوقع في النظام"
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          {createError && <Alert tone="error" message={createError} />}

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[680px] text-right text-[13px]">
              <thead>
                <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                  <th className="px-3 py-2.5">العملة</th>
                  <th className="px-3 py-2.5">المتوقع بالنظام</th>
                  <th className="px-3 py-2.5">المبلغ الفعلي بالصندوق</th>
                  <th className="px-3 py-2.5">الفرق والنتيجة</th>
                  <th className="px-3 py-2.5">ملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider tabular-nums">
                {countRows.map((row) => {
                  const expected = toDecimal(row.expectedAmount);
                  const actual = toDecimal(row.actualAmount);
                  const diff = actual.minus(expected);
                  const vType = diff.isZero()
                    ? 'MATCHED'
                    : diff.gt(0)
                      ? 'SURPLUS'
                      : 'SHORTAGE';
                  const vMeta = CASH_COUNT_VARIANCE_META[vType];

                  return (
                    <tr key={row.currencyId} className="bg-card">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-text">
                          {row.currencyCode} ({row.currencySymbol})
                        </div>
                        <div className="text-[11px] text-text-secondary">{row.currencyName}</div>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-text">
                        {formatMoney(row.expectedAmount, {
                          symbol: row.currencySymbol,
                          decimals: row.decimalPlaces,
                        })}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          dir="ltr"
                          value={row.actualAmount}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCountRows((prev) =>
                              prev.map((r) =>
                                r.currencyId === row.currencyId ? { ...r, actualAmount: val } : r,
                              ),
                            );
                          }}
                          className="w-36 rounded-xl border border-border bg-surface px-3 py-1.5 text-left text-[13px] font-semibold text-text tabular-nums focus:border-primary focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <Badge tone={vMeta.tone}>{vMeta.ar}</Badge>
                          {!diff.isZero() && (
                            <span
                              className={`text-[12px] font-semibold ${
                                diff.gt(0) ? 'text-primary' : 'text-error'
                              }`}
                            >
                              {formatMoney(diff, {
                                symbol: row.currencySymbol,
                                decimals: row.decimalPlaces,
                                showSign: true,
                              })}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          placeholder="اختياري..."
                          value={row.notes}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCountRows((prev) =>
                              prev.map((r) =>
                                r.currencyId === row.currencyId ? { ...r, notes: val } : r,
                              ),
                            );
                          }}
                          className="w-full min-w-[140px] rounded-xl border border-border bg-surface px-2.5 py-1.5 text-[12px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Input
            label="ملاحظات عامة على الجرد (اختياري)"
            placeholder="مثال: جرد نهاية اليوم..."
            value={countNotes}
            onChange={(e) => setCountNotes(e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={saving}
            >
              إلغاء
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={saving}
              onClick={() => void submitCount(false)}
            >
              حفظ كمسودة
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={saving}
              onClick={() => void submitCount(true)}
              icon={<ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />}
            >
              اعتماد الجرد الآن
            </Button>
          </div>
        </div>
      </Modal>

      {/* Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`تفاصيل الجرد ${detailTarget?.referenceNo ?? ''}`}
        subtitle={detailTarget ? formatDateTime(detailTarget.countedAt) : undefined}
        maxWidthClass="max-w-3xl"
      >
        {detailTarget && (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[600px] text-right text-[13px]">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                    <th className="px-3 py-2.5">العملة</th>
                    <th className="px-3 py-2.5">الأساس السابق</th>
                    <th className="px-3 py-2.5">قبض / دفع</th>
                    <th className="px-3 py-2.5">المتوقع</th>
                    <th className="px-3 py-2.5">الفعلي</th>
                    <th className="px-3 py-2.5">الفرق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider tabular-nums">
                  {detailTarget.items.map((item) => {
                    const dec = item.currency.decimalPlaces ?? 2;
                    const vMeta = CASH_COUNT_VARIANCE_META[item.varianceType];
                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5 font-semibold text-text">
                          {item.currency.code}
                        </td>
                        <td className="px-3 py-2.5 text-text-secondary">
                          {formatMoney(item.openingBaseline, { decimals: dec })}
                        </td>
                        <td className="px-3 py-2.5 text-[12px]">
                          <span className="text-success">
                            +{formatMoney(item.cashReceipts, { decimals: dec })}
                          </span>
                          {' / '}
                          <span className="text-error">
                            -{formatMoney(item.cashPayouts, { decimals: dec })}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-text">
                          {formatMoney(item.expectedAmount, {
                            symbol: item.currency.symbol,
                            decimals: dec,
                          })}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-text">
                          {formatMoney(item.actualAmount, {
                            symbol: item.currency.symbol,
                            decimals: dec,
                          })}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <Badge tone={vMeta.tone}>{vMeta.ar}</Badge>
                            {item.varianceType !== 'MATCHED' && (
                              <span className="text-[12px] font-semibold">
                                {formatMoney(item.varianceAmount, { decimals: dec, showSign: true })}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {detailTarget.notes && (
              <div className="rounded-xl border border-border bg-surface p-3 text-[13px] text-text-secondary">
                {detailTarget.notes}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Void Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`إلغاء الجرد ${voidTarget?.referenceNo ?? ''}`}
        subtitle="عند إلغاء جرد معتمد يعود النظام تلقائياً للاعتماد على الجرد المعتمد السابق كأساس"
      >
        <form onSubmit={handleVoid} className="space-y-4" noValidate>
          {voidError && <Alert tone="error" message={voidError} />}

          <Input
            label="سبب الإلغاء"
            placeholder="أدخل سبب إلغاء الجرد..."
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>
              تراجع
            </Button>
            <Button type="submit" variant="primary" loading={voiding}>
              تأكيد الإلغاء
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}