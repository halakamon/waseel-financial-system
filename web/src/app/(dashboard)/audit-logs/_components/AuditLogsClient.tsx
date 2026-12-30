'use client';

import { useEffect, useState } from 'react';
import {
  formatDateTime,
  useDebouncedValue,
  usePagination,
  WaseelApiError,
  type AuditLog,
  type BadgeTone,
  type PaginationMeta,
} from '@shared';
import { Eye, RefreshCw, Search } from 'lucide-react';
import { waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';

const ENTITY_OPTIONS = [
  'USER',
  'PARTY',
  'CURRENCY',
  'EXCHANGE_RATE',
  'TRANSFER',
  'PAYMENT',
  'SETTLEMENT',
  'SYNC_DEVICE',
];

function getActionTone(action: string): BadgeTone {
  const upper = action.toUpperCase();
  if (upper.includes('CREATE') || upper.includes('APPROVE') || upper.includes('SYNC')) {
    return 'success';
  }
  if (upper.includes('REJECT') || upper.includes('VOID') || upper.includes('CANCEL') || upper.includes('DELETE')) {
    return 'danger';
  }
  if (upper.includes('SUBMIT') || upper.includes('UPDATE')) {
    return 'warning';
  }
  return 'info';
}

export default function AuditLogsClient() {
  const { page, limit, setPage, resetPage } = usePagination(1, 25);
  const [entityType, setEntityType] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const debouncedAction = useDebouncedValue(actionFilter, 300);

  const [items, setItems] = useState<AuditLog[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await waseelApi.auditLogs.list({
          page,
          limit,
          entityType: entityType || undefined,
          action: debouncedAction.trim() || undefined,
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل سجل التدقيق');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, entityType, debouncedAction, reloadTick]);

  function triggerReload() {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="سجل التدقيق"
        subtitle="تتبع كامل غير قابل للتعديل لجميع العمليات الحساسة وتغييرات البيانات"
        action={
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={triggerReload}
            icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
          >
            تحديث
          </Button>
        }
      />

      {error && <Alert tone="error" message={error} />}

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="نوع الكيان"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setLoading(true);
              resetPage();
            }}
          >
            <option value="">جميع الكيانات</option>
            {ENTITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </Select>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
              تصفية حسب الإجراء (Action)
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setLoading(true);
                  resetPage();
                }}
                placeholder="مثال: APPROVE أو CREATE أو VOID"
                dir="ltr"
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-left text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>
      </Card>

      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-right text-[13px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">التاريخ والوقت</th>
                <th className="px-4 py-3">المنفّذ</th>
                <th className="px-4 py-3">الكيان والمعرّف</th>
                <th className="px-4 py-3">الإجراء</th>
                <th className="px-4 py-3">عنوان IP</th>
                <th className="px-4 py-3 text-left">البيانات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل سجل التدقيق...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد سجلات تدقيق مطابقة.
                  </td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-surface/60">
                    <td className="px-4 py-3 text-text-secondary tabular-nums">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-text">{log.actor?.fullName || 'النظام'}</div>
                      {log.actor?.email && (
                        <div className="text-[11px] text-text-secondary">{log.actor.email}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-text">{log.entityType}</div>
                      <div className="max-w-[180px] truncate text-[11px] text-text-secondary tabular-nums">
                        {log.entityId}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={getActionTone(log.action)}>{log.action}</Badge>
                    </td>
                    <td className="px-4 py-3 text-text-secondary tabular-nums">
                      {log.ipAddress || '—'}
                    </td>
                    <td className="px-4 py-3 text-left">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedLog(log)}
                        icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      >
                        عرض التغيير
                      </Button>
                    </td>
                  </tr>
                ))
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

      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog ? `${selectedLog.entityType} — ${selectedLog.action}` : 'تفاصيل السجل'}
        subtitle={
          selectedLog
            ? `${selectedLog.actor?.fullName ?? 'النظام'} • ${formatDateTime(selectedLog.createdAt)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {selectedLog && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3.5 text-[12px]">
              <div>
                <span className="text-text-secondary">معرّف الكيان:</span>
                <div className="mt-0.5 break-all font-mono text-text">{selectedLog.entityId}</div>
              </div>
              <div>
                <span className="text-text-secondary">عنوان IP:</span>
                <div className="mt-0.5 font-mono text-text">{selectedLog.ipAddress || '—'}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <div className="text-[12px] font-medium text-text-secondary">قبل التعديل (Before)</div>
                <pre
                  dir="ltr"
                  className="max-h-72 overflow-auto rounded-xl border border-border bg-surface p-3 text-left text-[12px] text-text-secondary"
                >
                  {selectedLog.beforeData
                    ? JSON.stringify(selectedLog.beforeData, null, 2)
                    : 'null'}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="text-[12px] font-medium text-text-secondary">بعد التعديل (After)</div>
                <pre
                  dir="ltr"
                  className="max-h-72 overflow-auto rounded-xl border border-border bg-surface p-3 text-left text-[12px] text-text"
                >
                  {selectedLog.afterData
                    ? JSON.stringify(selectedLog.afterData, null, 2)
                    : 'null'}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}