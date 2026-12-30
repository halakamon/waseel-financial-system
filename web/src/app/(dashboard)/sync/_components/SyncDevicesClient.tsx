'use client';

import { useEffect, useState } from 'react';
import { formatDateTime, WaseelApiError, type SyncDevice } from '@shared';
import { RefreshCw, Smartphone } from 'lucide-react';
import { waseelApi } from '@/lib/platform';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';

export default function SyncDevicesClient() {
  const [devices, setDevices] = useState<SyncDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const list = await waseelApi.sync.listDevices();
        if (cancelled) return;
        setDevices(list);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل أجهزة المزامنة');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const syncedCount = devices.filter((d) => Boolean(d.lastSyncedAt)).length;
  const totalLogs = devices.reduce((acc, d) => acc + (d._count?.syncLogs ?? 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="أجهزة المزامنة"
        subtitle="شاشة مراقبة للقراءة فقط لمتابعة الأجهزة المسجّلة وآخر مزامنة للعمل دون إنترنت (DFD 8.0)"
        action={
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => {
              setLoading(true);
              setReloadTick((t) => t + 1);
            }}
            icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
          >
            تحديث
          </Button>
        }
      />

      {error && <Alert tone="error" message={error} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <div className="text-[12px] text-text-secondary">الأجهزة المسجّلة</div>
          <div className="mt-1.5 text-[22px] font-semibold text-text tabular-nums">
            {devices.length}
          </div>
        </Card>
        <Card>
          <div className="text-[12px] text-text-secondary">أجهزة قامت بالمزامنة</div>
          <div className="mt-1.5 text-[22px] font-semibold text-success tabular-nums">
            {syncedCount}
          </div>
        </Card>
        <Card>
          <div className="text-[12px] text-text-secondary">إجمالي عمليات المزامنة المسجّلة</div>
          <div className="mt-1.5 text-[22px] font-semibold text-text tabular-nums">
            {totalLogs}
          </div>
        </Card>
      </div>

      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">الجهاز والمفتاح</th>
                <th className="px-4 py-3">المنصة</th>
                <th className="px-4 py-3">المستخدم</th>
                <th className="px-4 py-3">عدد السجلات</th>
                <th className="px-4 py-3">آخر مزامنة</th>
                <th className="px-4 py-3">تاريخ التسجيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && devices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل الأجهزة...
                  </td>
                </tr>
              ) : devices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد أجهزة مزامنة مسجّلة حتى الآن.
                  </td>
                </tr>
              ) : (
                devices.map((device) => (
                  <tr key={device.id} className="transition-colors hover:bg-surface/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-text">
                        <Smartphone className="h-4 w-4 text-text-secondary" strokeWidth={1.75} />
                        <span>{device.deviceName || 'جهاز غير مسمّى'}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
                        {device.deviceKey}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{device.platform || '—'}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-text">{device.user?.fullName || '—'}</div>
                      {device.user?.email && (
                        <div className="text-[11px] text-text-secondary">{device.user.email}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-text tabular-nums">
                      {device._count?.syncLogs ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      {device.lastSyncedAt ? (
                        <span className="text-[13px] text-success tabular-nums">
                          {formatDateTime(device.lastSyncedAt)}
                        </span>
                      ) : (
                        <Badge tone="warning">لم تتم المزامنة بعد</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-text-secondary tabular-nums">
                      {formatDateTime(device.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}