'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  formatDateTime,
  formatMoney,
  hasPermission,
  partySchema,
  POSITION_META,
  toDecimal,
  useDebouncedValue,
  usePagination,
  WaseelApiError,
  type PaginationMeta,
  type Party,
  type PartyType,
} from '@shared';
import {
  BookOpenText,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react';
import { getDomainLabel, PARTY_TYPE_OPTIONS } from '@/lib/domain-options';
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

type ActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

interface PartyFormState {
  name: string;
  type: string;
  phone: string;
  nationalId: string;
  address: string;
  notes: string;
  isActive: boolean;
}

const EMPTY_FORM: PartyFormState = {
  name: '',
  type: PARTY_TYPE_OPTIONS[0]?.value ?? 'INDIVIDUAL',
  phone: '',
  nationalId: '',
  address: '',
  notes: '',
  isActive: true,
};

export default function PartiesPage() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'parties:create');
  const canUpdate = hasPermission(user, 'parties:update');
  const canReadLedger = hasPermission(user, 'ledger:read');

  const { page, limit, setPage, resetPage } = usePagination(1, 20);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('ALL');

  const [items, setItems] = useState<Party[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);
  const [form, setForm] = useState<PartyFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Detail & live balances modal state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailParty, setDetailParty] = useState<Party | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await waseelApi.parties.list({
          page,
          limit,
          search: debouncedSearch.trim() || undefined,
          type: (typeFilter || undefined) as PartyType | undefined,
          isActive:
            activeFilter === 'ALL' ? undefined : activeFilter === 'ACTIVE',
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل قائمة الأطراف');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [page, limit, debouncedSearch, typeFilter, activeFilter, reloadTick]);

  function triggerReload() {
    setLoading(true);
    setReloadTick((t) => t + 1);
  }

  function openCreateModal() {
    setEditingParty(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(party: Party) {
    setEditingParty(party);
    setForm({
      name: party.name,
      type: party.type,
      phone: party.phone ?? '',
      nationalId: party.nationalId ?? '',
      address: party.address ?? '',
      notes: party.notes ?? '',
      isActive: party.isActive,
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  async function openDetailModal(party: Party) {
    setDetailParty(party);
    setDetailError(null);
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const full = await waseelApi.parties.getById(party.id);
      setDetailParty(full);
    } catch (err) {
      setDetailError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل أرصدة الطرف');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = partySchema.safeParse(form);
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
      const payload = {
        name: parsed.data.name,
        type: parsed.data.type as PartyType,
        phone: parsed.data.phone || undefined,
        nationalId: parsed.data.nationalId || undefined,
        address: parsed.data.address || undefined,
        notes: parsed.data.notes || undefined,
      };

      if (editingParty) {
        await waseelApi.parties.update(editingParty.id, {
          ...payload,
          isActive: form.isActive,
        });
        setSuccessMsg(`تم تحديث بيانات الطرف "${parsed.data.name}" بنجاح`);
      } else {
        await waseelApi.parties.create(payload);
        setSuccessMsg(`تم إضافة الطرف "${parsed.data.name}" بنجاح`);
      }

      setFormOpen(false);
      triggerReload();
      void useReferenceStore.getState().refreshParties();
    } catch (err) {
      setFormError(err instanceof WaseelApiError ? err.message : 'تعذر حفظ بيانات الطرف');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الأطراف والعملاء"
        subtitle="إدارة العملاء والوكلاء والشركات ومتابعة أرصدتهم متعددة العملات"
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
                إضافة طرف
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
          <div className="md:col-span-5">
            <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
              بحث بالاسم أو الرمز أو الهاتف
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
                placeholder="ابحث عن طرف..."
                className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <Select
              label="نوع الطرف"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setLoading(true);
                resetPage();
              }}
            >
              <option value="">الكل</option>
              {PARTY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-4">
            <span className="mb-1.5 block text-[13px] font-medium text-text-secondary">الحالة</span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { value: 'ALL', label: 'الكل' },
                  { value: 'ACTIVE', label: 'نشط' },
                  { value: 'INACTIVE', label: 'موقوف' },
                ] as const
              ).map((chip) => {
                const selected = activeFilter === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => {
                      setActiveFilter(chip.value);
                      setLoading(true);
                      resetPage();
                    }}
                    className={`rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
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
        </div>
      </Card>

      {/* Parties Table */}
      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">الرمز</th>
                <th className="px-4 py-3">الاسم</th>
                <th className="px-4 py-3">النوع</th>
                <th className="px-4 py-3">الهاتف</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-4 py-3 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    جارٍ تحميل الأطراف...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                    لا توجد نتائج مطابقة للبحث الحالي.
                  </td>
                </tr>
              ) : (
                items.map((party) => (
                  <tr key={party.id} className="transition-colors hover:bg-surface/60">
                    <td className="px-4 py-3 font-medium text-text-secondary tabular-nums">
                      {party.code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-text">{party.name}</div>
                      {party.address && (
                        <div className="text-[12px] text-text-secondary">{party.address}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{getDomainLabel(party.type)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-text-secondary tabular-nums" dir="ltr">
                      <span className="block text-right">{party.phone || '—'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={party.isActive ? 'success' : 'danger'}>
                        {party.isActive ? 'نشط' : 'موقوف'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void openDetailModal(party)}
                          icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
                        >
                          الأرصدة
                        </Button>
                        {canUpdate && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditModal(party)}
                            icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                          >
                            تعديل
                          </Button>
                        )}
                      </div>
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

      {/* Create / Edit Party Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingParty ? `تعديل الطرف: ${editingParty.name}` : 'إضافة طرف جديد'}
        subtitle={
          editingParty ? `الرمز: ${editingParty.code}` : 'سيتم توليد رمز تلقائي للطرف عند الحفظ'
        }
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          {formError && <Alert tone="error" message={formError} />}

          <Input
            label="اسم الطرف"
            name="name"
            placeholder="مثال: شركة النور للتجارة"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            error={fieldErrors.name}
          />

          <Select
            label="النوع"
            name="type"
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            error={fieldErrors.type}
          >
            {PARTY_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Input
            label="رقم الهاتف (اختياري)"
            name="phone"
            dir="ltr"
            placeholder="+9639..."
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            error={fieldErrors.phone}
            className="text-left"
          />

          <Input
            label="الرقم الوطني (اختياري للأفراد)"
            name="nationalId"
            dir="ltr"
            placeholder="01020304050"
            value={form.nationalId}
            onChange={(e) => setForm((f) => ({ ...f, nationalId: e.target.value }))}
            error={fieldErrors.nationalId}
            className="text-left"
          />

          <Input
            label="العنوان (اختياري)"
            name="address"
            placeholder="المدينة / المنطقة"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            error={fieldErrors.address}
          />

          <div className="space-y-1.5">
            <label htmlFor="party-notes" className="block text-[13px] font-medium text-text-secondary">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="party-notes"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="أي ملاحظات إضافية عن الطرف..."
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
            />
          </div>

          {editingParty && (
            <label className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-3 cursor-pointer">
              <div>
                <div className="text-[14px] font-medium text-text">حالة الطرف نشط</div>
                <div className="text-[12px] text-text-secondary">
                  إيقاف الطرف يمنع استخدامه في الحوالات والدفعات الجديدة
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
            </label>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingParty ? 'حفظ التعديلات' : 'إضافة الطرف'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Party Details & Live Balances Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailParty?.name ?? 'تفاصيل الطرف'}
        subtitle={detailParty ? `${detailParty.code} • ${getDomainLabel(detailParty.type)}` : undefined}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          {detailError && <Alert tone="error" message={detailError} />}

          {detailParty && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3.5 text-[13px]">
              <div>
                <div className="text-text-secondary">الهاتف</div>
                <div className="mt-0.5 font-medium text-text tabular-nums">
                  {detailParty.phone || '—'}
                </div>
              </div>
              <div>
                <div className="text-text-secondary">الحالة</div>
                <div className="mt-0.5">
                  <Badge tone={detailParty.isActive ? 'success' : 'danger'}>
                    {detailParty.isActive ? 'نشط' : 'موقوف'}
                  </Badge>
                </div>
              </div>
              <div>
                <div className="text-text-secondary">الرقم الوطني</div>
                <div className="mt-0.5 font-medium text-text tabular-nums">{detailParty.nationalId || '—'}</div>
              </div>
              <div>
                <div className="text-text-secondary">العنوان</div>
                <div className="mt-0.5 font-medium text-text">{detailParty.address || '—'}</div>
              </div>
              <div>
                <div className="text-text-secondary">تاريخ الإضافة</div>
                <div className="mt-0.5 font-medium text-text tabular-nums">
                  {formatDateTime(detailParty.createdAt)}
                </div>
              </div>
              {detailParty.notes && (
                <div className="col-span-2 border-t border-divider pt-2.5">
                  <div className="text-text-secondary">ملاحظات</div>
                  <div className="mt-0.5 text-text">{detailParty.notes}</div>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-text">
              <Wallet className="h-4 w-4 text-primary" strokeWidth={1.75} />
              <span>الأرصدة الحالية حسب العملة</span>
            </div>

            {detailLoading ? (
              <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                جارٍ جلب الأرصدة...
              </div>
            ) : detailParty?.balances && detailParty.balances.length > 0 ? (
              <div className="divide-y divide-divider rounded-xl border border-border bg-surface">
                {detailParty.balances.map((b) => {
                  const val = toDecimal(b.netBalance);
                  const pos =
                    b.position ??
                    (val.isZero() ? 'SETTLED' : val.isPositive() ? 'RECEIVABLE' : 'PAYABLE');
                  const metaPos = POSITION_META[pos];
                  const amountColor = val.isZero()
                    ? 'text-text'
                    : val.isPositive()
                      ? 'text-success'
                      : 'text-error';

                  return (
                    <div
                      key={b.currencyId}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <div className="text-[14px] font-medium text-text">
                          {b.currencyCode} ({b.currencySymbol})
                        </div>
                        <div className="mt-0.5">
                          <Badge tone={metaPos.tone}>{metaPos.ar}</Badge>
                        </div>
                      </div>
                      <div className="text-left">
                        <div className={`text-[18px] font-semibold tabular-nums ${amountColor}`}>
                          {formatMoney(b.netBalance, {
                            symbol: b.currencySymbol,
                            decimals: 2,
                            showSign: true,
                          })}
                        </div>
                        {canReadLedger && detailParty && (
                          <Link
                            href={`/ledger?partyId=${detailParty.id}&currencyId=${b.currencyId}`}
                            className="mt-1 inline-flex items-center gap-1 text-[12px] text-primary hover:underline"
                          >
                            <BookOpenText className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>كشف الحساب</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-surface p-4 text-center text-[13px] text-text-secondary">
                لا توجد حركات مالية مسجلة لهذا الطرف بعد.
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}