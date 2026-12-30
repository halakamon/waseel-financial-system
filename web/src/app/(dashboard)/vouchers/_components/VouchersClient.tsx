"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  EXCHANGE_VOUCHER_MODE_META,
  EXCHANGE_VOUCHER_STATUS_META,
  formatDateTime,
  formatMoney,
  hasPermission,
  reasonSchema,
  usePagination,
  WaseelApiError,
  type ExchangeVoucher,
  type ExchangeVoucherMode,
  type ExchangeVoucherQuote,
  type ExchangeVoucherStatus,
  type PaginationMeta,
} from "@shared";
import { ArrowLeftRight, Ban, Plus, RefreshCw } from "lucide-react";
import { useAuthStore, useReferenceStore, waseelApi } from "@/lib/platform";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { VoucherLimit } from "./VoucherLimit";

export default function VouchersClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, "payments:create");
  const canVoid = hasPermission(user, "transfers:cancel");

  const parties = useReferenceStore((s) => s.parties);
  const currencies = useReferenceStore((s) => s.currencies).filter(
    (c) => c.isActive,
  );

  const [items, setItems] = useState<ExchangeVoucher[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState<"" | ExchangeVoucherMode>("");
  const [statusFilter, setStatusFilter] = useState<"" | ExchangeVoucherStatus>(
    "",
  );
  const { page, limit, setPage, resetPage } = usePagination(1, 15);
  const [reloadTick, setReloadTick] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create modal
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ExchangeVoucherMode>("WALK_IN");
  const [partyId, setPartyId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [fromCurrencyId, setFromCurrencyId] = useState("");
  const [toCurrencyId, setToCurrencyId] = useState("");
  const [fromAmount, setFromAmount] = useState("100");
  const [overrideRate, setOverrideRate] = useState("");
  const [affectsCashVault, setAffectsCashVault] = useState(true);
  const [notes, setNotes] = useState("");
  const [quote, setQuote] = useState<ExchangeVoucherQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [overLimit, setOverLimit] = useState(false);

  // Void modal
  const [voidTarget, setVoidTarget] = useState<ExchangeVoucher | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void refreshQuote(fromCurrencyId, toCurrencyId, fromAmount, overrideRate);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fromCurrencyId, toCurrencyId, fromAmount, overrideRate]);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await waseelApi.exchangeVouchers.list({
          mode: modeFilter || undefined,
          status: statusFilter || undefined,
          page,
          limit,
        });
        if (cancelled) return;
        setItems(res.items);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof WaseelApiError
            ? err.message
            : "تعذر تحميل سندات الصرف",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [modeFilter, statusFilter, page, limit, reloadTick]);

  async function refreshQuote(
    nextFrom = fromCurrencyId,
    nextTo = toCurrencyId,
    nextAmount = fromAmount,
    nextOverride = overrideRate,
  ) {
    const amt = Number(nextAmount);
    if (
      !nextFrom ||
      !nextTo ||
      nextFrom === nextTo ||
      !Number.isFinite(amt) ||
      amt <= 0
    ) {
      setQuote(null);
      return;
    }
    const parsedOverride = nextOverride.trim()
      ? Number(nextOverride)
      : undefined;
    setQuoting(true);
    try {
      const q = await waseelApi.exchangeVouchers.quote({
        fromCurrencyId: nextFrom,
        toCurrencyId: nextTo,
        fromAmount: amt,
        overrideRate:
          parsedOverride &&
          Number.isFinite(parsedOverride) &&
          parsedOverride > 0
            ? parsedOverride
            : undefined,
      });
      setQuote(q);
    } catch {
      setQuote(null);
    } finally {
      setQuoting(false);
    }
  }

  function openCreateModal() {
    const usd = currencies.find((c) => c.code === "USD");
    const syp = currencies.find((c) => c.code === "SYP" || c.isBase);
    const first = usd?.id ?? currencies[0]?.id ?? "";
    const second =
      (syp && syp.id !== first ? syp.id : undefined) ??
      currencies.find((c) => c.id !== first)?.id ??
      "";
    setMode("WALK_IN");
    setPartyId("");
    setCustomerName("");
    setFromCurrencyId(first);
    setToCurrencyId(second);
    setFromAmount("100");
    setOverrideRate("");
    setAffectsCashVault(true);
    setNotes("");
    setFormError(null);
    setQuote(null);
    setOpen(true);
    void refreshQuote(first, second, "100", "");
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const amt = Number(fromAmount);
    if (!fromCurrencyId || !toCurrencyId || fromCurrencyId === toCurrencyId) {
      setFormError("اختر عملتين مختلفتين للتحويل");
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError("أدخل مبلغاً صالحاً أكبر من صفر");
      return;
    }
    if (mode === "PARTY_CONVERSION" && !partyId) {
      setFormError("اختر الطرف صاحب الذمة لتحويل العملة");
      return;
    }

    const parsedOverride = overrideRate.trim()
      ? Number(overrideRate)
      : undefined;
    setSaving(true);
    try {
      const created = await waseelApi.exchangeVouchers.create({
        mode,
        partyId: mode === "PARTY_CONVERSION" ? partyId : undefined,
        customerName:
          mode === "WALK_IN" ? customerName.trim() || undefined : undefined,
        fromCurrencyId,
        fromAmount: amt,
        toCurrencyId,
        appliedRate:
          parsedOverride &&
          Number.isFinite(parsedOverride) &&
          parsedOverride > 0
            ? parsedOverride
            : undefined,
        affectsCashVault: mode === "WALK_IN" ? true : affectsCashVault,
        notes: notes.trim() || undefined,
      });
      setOpen(false);
      setSuccessMsg(`تم ترحيل سند الصرف ${created.referenceNo} بنجاح`);
      setLoading(true);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setFormError(
        err instanceof WaseelApiError ? err.message : "تعذر ترحيل سند الصرف",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleVoid(e: FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setVoidError(null);
    const parsed = reasonSchema.safeParse({ reason: voidReason });
    if (!parsed.success) {
      setVoidError(parsed.error.issues[0]?.message ?? "السبب مطلوب");
      return;
    }
    setVoiding(true);
    try {
      await waseelApi.exchangeVouchers.voidVoucher(
        voidTarget.id,
        parsed.data.reason,
      );
      setVoidTarget(null);
      setVoidReason("");
      setSuccessMsg(`تم إلغاء سند الصرف ${voidTarget.referenceNo}`);
      setLoading(true);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setVoidError(
        err instanceof WaseelApiError ? err.message : "تعذر إلغاء السند",
      );
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="سندات الصرف"
        subtitle="تصريف العملات للعملاء الخارجيين أو تحويل عملة ضمن ذمة طرف مع إمكانية تحريك الصندوق النقدي"
        action={
          <>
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
            {canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
              >
                سند صرف جديد
              </Button>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="النوع"
            value={modeFilter}
            onChange={(e) => {
              setModeFilter(e.target.value as "" | ExchangeVoucherMode);
              setLoading(true);
              resetPage();
            }}
          >
            <option value="">جميع الأنواع</option>
            <option value="WALK_IN">عميل خارجي</option>
            <option value="PARTY_CONVERSION">تحويل عملة ذمة</option>
          </Select>
          <Select
            label="الحالة"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "" | ExchangeVoucherStatus);
              setLoading(true);
              resetPage();
            }}
          >
            <option value="">جميع الحالات</option>
            <option value="POSTED">مرحّل</option>
            <option value="VOIDED">ملغى</option>
          </Select>
        </div>
      </Card>

      <Card noPadding>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-right text-[14px]">
            <thead>
              <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                <th className="px-4 py-3">المرجع والتاريخ</th>
                <th className="px-4 py-3">النوع والطرف</th>
                <th className="px-4 py-3">التحويل</th>
                <th className="px-4 py-3">سعر الصرف</th>
                <th className="px-4 py-3">الصندوق والحالة</th>
                <th className="px-4 py-3 text-left">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider tabular-nums">
              {loading && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-text-secondary"
                  >
                    جارٍ تحميل سندات الصرف...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-text-secondary"
                  >
                    لا توجد سندات صرف مسجلة.
                  </td>
                </tr>
              ) : (
                items.map((v) => {
                  const modeMeta = EXCHANGE_VOUCHER_MODE_META[v.mode];
                  const stMeta = EXCHANGE_VOUCHER_STATUS_META[v.status];
                  return (
                    <tr
                      key={v.id}
                      className="transition-colors hover:bg-surface/60"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-text">
                          {v.referenceNo}
                        </div>
                        <div className="text-[11px] text-text-secondary">
                          {formatDateTime(v.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={modeMeta.tone}>{modeMeta.ar}</Badge>
                        <div className="mt-1 text-[12px] text-text">
                          {v.party?.name ?? v.customerName ?? "عميل عابر"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-medium text-text">
                          <span>
                            {formatMoney(v.fromAmount, {
                              symbol: v.fromCurrency.symbol,
                            })}
                          </span>
                          <ArrowLeftRight className="h-3.5 w-3.5 text-text-secondary" />
                          <span>
                            {formatMoney(v.toAmount, {
                              symbol: v.toCurrency.symbol,
                            })}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[13px] text-text">
                        {formatMoney(v.appliedRate, { decimals: 6 })}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={stMeta.tone}>{stMeta.ar}</Badge>
                          {v.affectsCashVault && (
                            <Badge tone="neutral">يحرّك الصندوق</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-left">
                        {canVoid && v.status === "POSTED" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setVoidTarget(v);
                              setVoidReason("");
                              setVoidError(null);
                            }}
                            icon={
                              <Ban
                                className="h-3.5 w-3.5 text-error"
                                strokeWidth={1.75}
                              />
                            }
                          >
                            إلغاء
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
          onPageChange={(next) => {
            setLoading(true);
            setPage(next);
          }}
        />
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="إنشاء سند صرف"
        subtitle="معاينة السعر وتعديله قبل الترحيل"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError && <Alert tone="error" message={formError} />}

          <Select
            label="نوع السند"
            value={mode}
            onChange={(e) => {
              const nextMode = e.target.value as ExchangeVoucherMode;
              setMode(nextMode);
              setAffectsCashVault(nextMode === "WALK_IN");
            }}
          >
            <option value="WALK_IN">عميل خارجي (نقد مقابل نقد)</option>
            <option value="PARTY_CONVERSION">تحويل عملة ضمن ذمة طرف</option>
          </Select>

          {mode === "PARTY_CONVERSION" ? (
            <Select
              label="الطرف (ذمة)"
              value={partyId}
              onChange={(e) => setPartyId(e.target.value)}
            >
              <option value="">اختر الطرف</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </Select>
          ) : (
            <Input
              label="اسم العميل (اختياري)"
              placeholder="عميل عابر..."
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="من عملة"
              value={fromCurrencyId}
              onChange={(e) => {
                const val = e.target.value;
                setFromCurrencyId(val);
                void refreshQuote(val, toCurrencyId, fromAmount, overrideRate);
              }}
            >
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="إلى عملة"
              value={toCurrencyId}
              onChange={(e) => {
                const val = e.target.value;
                setToCurrencyId(val);
                void refreshQuote(
                  fromCurrencyId,
                  val,
                  fromAmount,
                  overrideRate,
                );
              }}
            >
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="المبلغ المحوّل"
              type="number"
              step="any"
              dir="ltr"
              value={fromAmount}
              onChange={(e) => {
                const val = e.target.value;
                setFromAmount(val);
                void refreshQuote(
                  fromCurrencyId,
                  toCurrencyId,
                  val,
                  overrideRate,
                );
              }}
            />
            <Input
              label="سعر الصرف (اختياري للتعديل اليدوي)"
              type="number"
              step="any"
              dir="ltr"
              placeholder={quote ? quote.systemRate : "تلقائي"}
              value={overrideRate}
              onChange={(e) => {
                const val = e.target.value;
                setOverrideRate(val);
                void refreshQuote(
                  fromCurrencyId,
                  toCurrencyId,
                  fromAmount,
                  val,
                );
              }}
            />
          </div>

          {quote && (
            <div className="rounded-xl border border-border bg-surface p-3 text-[13px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-text-secondary">المبلغ المستحق:</span>
                <span className="font-semibold text-text">
                  {quote.appliedRate}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-text-secondary">سعر الصرف:</span>
                <span className="font-semibold text-success">
                  {formatMoney(quote.toAmount, {
                    decimals:
                      currencies.find((c) => c.id === quote.toCurrencyId)
                        ?.decimalPlaces ?? 2,
                  })}{" "}
                  {quote.toCurrencyCode}
                </span>
              </div>
              {quoting && (
                <div className="mt-1 text-[11px] text-text-secondary">
                  جارٍ التحديث...
                </div>
              )}
            </div>
          )}

          {mode === "PARTY_CONVERSION" && (
            <label className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-3 cursor-pointer">
              <div>
                <div className="text-[14px] font-medium text-text">
                  تحريك الصندوق النقدي الفعلي
                </div>
                <div className="text-[12px] text-text-secondary">
                  يُدرج التحويل ضمن أساس جرد الصندوق القادم
                </div>
              </div>
              <input
                type="checkbox"
                checked={affectsCashVault}
                onChange={(e) => setAffectsCashVault(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          )}

          <VoucherLimit
            partyId={mode === "PARTY_CONVERSION" && partyId ? partyId : null}
            fromCurrencyId={fromCurrencyId}
            toCurrencyId={toCurrencyId}
            fromAmount={fromAmount}
            toAmount={quote?.toAmount}
            usesCash={mode === "WALK_IN" || affectsCashVault}
            onChange={setOverLimit}
          />

          <Input
            label="ملاحظات (اختياري)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={overLimit}
            >
              اخراج سند الصرف
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`إلغاء سند الصرف ${voidTarget?.referenceNo ?? ""}`}
      >
        <form onSubmit={handleVoid} className="space-y-4" noValidate>
          {voidError && <Alert tone="error" message={voidError} />}
          <Input
            label="سبب الإلغاء"
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setVoidTarget(null)}
            >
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
