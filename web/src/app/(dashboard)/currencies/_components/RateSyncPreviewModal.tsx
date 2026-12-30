'use client';

import { useState, type FormEvent } from 'react';
import {
  formatDateTime,
  formatMoney,
  toDecimal,
  WaseelApiError,
  type ApplyRateSyncItem,
  type RateSyncPreviewResponse,
} from '@shared';
import { RotateCcw } from 'lucide-react';
import { getDomainLabel } from '@/lib/domain-options';
import { waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface EditableSyncRow {
  quoteCurrencyId: string;
  code: string;
  name: string;
  symbol: string;
  currentRate: string | null;
  currentSource: string | null;
  fetchedRate: string | null;
  availableInApi: boolean;
  selected: boolean;
  editedRate: string;
}

interface RateSyncPreviewModalProps {
  open: boolean;
  preview: RateSyncPreviewResponse | null;
  preselectCurrencyId?: string | null;
  onClose: () => void;
  onApplied: (updatedCount: number) => void;
}

function stripTrailingZeros(value: string | null): string {
  if (!value) return '';
  const dec = toDecimal(value);
  return dec.gt(0) ? dec.toString() : '';
}

function buildInitialRows(
  preview: RateSyncPreviewResponse | null,
  preselectCurrencyId?: string | null,
): EditableSyncRow[] {
  if (!preview) return [];
  return preview.items.map((item) => ({
    quoteCurrencyId: item.quoteCurrencyId,
    code: item.code,
    name: item.name,
    symbol: item.symbol,
    currentRate: item.currentRate,
    currentSource: item.currentSource,
    fetchedRate: item.fetchedRate,
    availableInApi: item.availableInApi,
    selected: preselectCurrencyId
      ? item.quoteCurrencyId === preselectCurrencyId
      : item.availableInApi && item.currentSource !== 'MANUAL',
    editedRate: stripTrailingZeros(item.fetchedRate ?? item.currentRate),
  }));
}

function isManuallyEdited(row: EditableSyncRow): boolean {
  if (!row.availableInApi || !row.fetchedRate) return true;
  if (!row.editedRate.trim()) return true;
  const edited = toDecimal(row.editedRate);
  const fetched = toDecimal(row.fetchedRate);
  return !edited.eq(fetched);
}

export function RateSyncPreviewModal({
  open,
  preview,
  preselectCurrencyId,
  onClose,
  onApplied,
}: RateSyncPreviewModalProps) {
  const [rows, setRows] = useState<EditableSyncRow[]>(() =>
    buildInitialRows(preview, preselectCurrencyId),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!preview) return null;

  const selectedRows = rows.filter((r) => r.selected);
  const apiCount = selectedRows.filter((r) => !isManuallyEdited(r)).length;
  const manualCount = selectedRows.length - apiCount;

  function toggleRow(id: string) {
    setRows((prev) =>
      prev.map((r) => (r.quoteCurrencyId === id ? { ...r, selected: !r.selected } : r)),
    );
  }

  function updateRate(id: string, value: string) {
    setRows((prev) =>
      prev.map((r) =>
        r.quoteCurrencyId === id ? { ...r, editedRate: value, selected: true } : r,
      ),
    );
  }

  function selectAllAvailable() {
    setRows((prev) => prev.map((r) => ({ ...r, selected: r.availableInApi || r.selected })));
  }

  function clearSelection() {
    setRows((prev) => prev.map((r) => ({ ...r, selected: false })));
  }

  function resetToApiValues() {
    setRows((prev) =>
      prev.map((r) =>
        r.fetchedRate ? { ...r, editedRate: stripTrailingZeros(r.fetchedRate) } : r,
      ),
    );
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (selectedRows.length === 0) {
      setError('اختر عملة واحدة على الأقل لاعتماد سعرها، أو اضغط إلغاء لتجاهل المزامنة');
      return;
    }

    const payload: ApplyRateSyncItem[] = [];
    for (const row of selectedRows) {
      const numeric = Number(row.editedRate);
      if (!Number.isFinite(numeric) || numeric <= 0) {
        setError(`يرجى إدخال سعر صرف صالح أكبر من صفر للعملة ${row.code}`);
        return;
      }
      const editedManually = isManuallyEdited(row);
      payload.push({
        quoteCurrencyId: row.quoteCurrencyId,
        rate: numeric,
        fetchedRate: row.fetchedRate ? Number(row.fetchedRate) : undefined,
        source: editedManually ? 'MANUAL' : 'API',
      });
    }

    setSaving(true);
    try {
      const res = await waseelApi.currencies.applySyncRates(payload);
      onApplied(res.updatedCount);
    } catch (err) {
      setError(err instanceof WaseelApiError ? err.message : 'تعذر اعتماد أسعار الصرف');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="مراجعة وتعديل أسعار الصرف قبل الاعتماد"
      subtitle={`مقابل 1 ${preview.baseCurrency.code} (${preview.baseCurrency.name}) • تم الجلب: ${formatDateTime(preview.fetchedAt)}`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleConfirm} className="space-y-4" noValidate>
        {error && <Alert tone="error" message={error} />}

        {rows.some((r) => r.currentSource === 'MANUAL') && (
          <Alert
            tone="info"
            message="الأسعار اليدوية محمية وغير محددة. حدّد العملة فقط إذا أردت استبدال سعرها."
          />
        )}

        {preview.skippedCodes.length > 0 && (
          <div className="rounded-xl border border-warning/40 bg-warning-tint px-3.5 py-2.5 text-[12px] text-warning">
            العملات التالية لم تتوفر في الـ API الخارجي ويمكنك تعديلها يدوياً أو تخطيها:{' '}
            <strong>{preview.skippedCodes.join(', ')}</strong>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={selectAllAvailable}>
              تحديد المتوفر من الـ API
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={clearSelection}>
              إلغاء التحديد
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetToApiValues}
              icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />}
            >
              استعادة قيم الـ API
            </Button>
          </div>
          <div className="text-[12px] text-text-secondary">
            المحدد: <strong className="text-text">{selectedRows.length}</strong> / {rows.length}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] text-right text-[13px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="w-10 px-3 py-2.5 text-center">اعتماد</th>
                <th className="px-3 py-2.5">العملة</th>
                <th className="px-3 py-2.5">السعر الحالي</th>
                <th className="px-3 py-2.5">سعر الـ API</th>
                <th className="px-3 py-2.5">السعر الجديد (قابل للتعديل)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider tabular-nums">
              {rows.map((row) => {
                const editedManually = isManuallyEdited(row);
                const newDec = toDecimal(row.editedRate);
                const currDec = row.currentRate ? toDecimal(row.currentRate) : null;
                const diff =
                  currDec && currDec.gt(0) && newDec.gt(0) ? newDec.minus(currDec) : null;
                const pct =
                  diff && currDec && currDec.gt(0)
                    ? diff.div(currDec).mul(100).toDecimalPlaces(2)
                    : null;

                return (
                  <tr
                    key={row.quoteCurrencyId}
                    className={`transition-colors ${
                      row.selected ? 'bg-card' : 'bg-surface/40 opacity-60'
                    }`}
                  >
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={() => toggleRow(row.quoteCurrencyId)}
                        className="h-4 w-4 accent-primary cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-text">
                        {row.code} <span className="text-text-secondary">({row.symbol})</span>
                      </div>
                      <div className="text-[11px] text-text-secondary">{row.name}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-text">
                        {row.currentRate ? formatMoney(row.currentRate, { decimals: 4 }) : 'غير محدد'}
                      </div>
                      {row.currentSource && (
                        <div className="text-[11px] text-text-secondary">
                          {getDomainLabel(row.currentSource)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {row.availableInApi && row.fetchedRate ? (
                        <div className="font-medium text-text">
                          {formatMoney(row.fetchedRate, { decimals: 4 })}
                        </div>
                      ) : (
                        <Badge tone="warning">غير متوفر</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          dir="ltr"
                          value={row.editedRate}
                          onChange={(e) => updateRate(row.quoteCurrencyId, e.target.value)}
                          placeholder="0.0000"
                          className="w-32 rounded-xl border border-border bg-surface px-3 py-1.5 text-left text-[13px] font-semibold text-text tabular-nums focus:border-primary focus:outline-none"
                        />
                        {row.selected && (
                          <Badge tone={editedManually ? 'warning' : 'success'}>
                            {editedManually ? 'يدوي' : 'API'}
                          </Badge>
                        )}
                      </div>
                      {diff && pct && !diff.isZero() && (
                        <div
                          className={`mt-1 text-[11px] ${
                            diff.gt(0) ? 'text-success' : 'text-error'
                          }`}
                        >
                          التغيّر: {formatMoney(diff, { decimals: 4, showSign: true })} (
                          {pct.gt(0) ? '+' : ''}
                          {pct.toString()}%)
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4">
          <div className="text-[12px] text-text-secondary">
            {selectedRows.length > 0 ? (
              <>
                سيتم اعتماد <strong className="text-text">{selectedRows.length}</strong> عملات (
                <span className="text-success">{apiCount} من الـ API</span>
                {manualCount > 0 && (
                  <>
                    {' • '}
                    <span className="text-warning">{manualCount} تعديل يدوي</span>
                  </>
                )}
                )
              </>
            ) : (
              'لم يتم تحديد أي عملة بعد'
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              إلغاء
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={selectedRows.length === 0}
            >
              تأكيد واعتماد الأسعار
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}