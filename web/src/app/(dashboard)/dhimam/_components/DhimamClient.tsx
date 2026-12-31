'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ACCOUNT_ENTRY_DIRECTION_META,
  ACCOUNT_ENTRY_TYPE_META,
  createAccountEntrySchema,
  depositCustodySchema,
  formatDateOnly,
  formatDateTime,
  formatMoney,
  hasPermission,
  reasonSchema,
  toDecimal,
  useDebouncedValue,
  usePagination,
  WaseelApiError,
  type AccountEntry,
  type AccountEntryDirection,
  type Currency,
  type DhimamOverviewResponse,
  type PaginationMeta,
  type Party,
  type UnclaimedTransferItem,
} from '@shared';
import {
  ArrowLeftRight,
  Ban,
  BookOpenText,
  Clock,
  Landmark,
  Plus,
  RefreshCw,
  Search,
  Wallet,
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

type TabKey = 'balances' | 'unclaimed' | 'entries';

export default function DhimamClient() {
  const user = useAuthStore((s) => s.user);
  const canCreate = hasPermission(user, 'transfers:create');
  const canVoid = hasPermission(user, 'transfers:cancel');

  const [activeTab, setActiveTab] = useState<TabKey>('balances');
  const [parties, setParties] = useState<Party[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Tab 1: Overview balances
  const [partyTypeFilter, setPartyTypeFilter] = useState<'' | 'COMPANY' | 'INDIVIDUAL'>('');
  const [positionFilter, setPositionFilter] = useState<'' | 'RECEIVABLE' | 'PAYABLE'>('');
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [searchBalances, setSearchBalances] = useState('');
  const debouncedBalancesSearch = useDebouncedValue(searchBalances, 300);
  const [overview, setOverview] = useState<DhimamOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Tab 2: Unclaimed custody
  const unclaimedPag = usePagination(1, 20);
  const [unclaimedOfficeId, setUnclaimedOfficeId] = useState('');
  const [unclaimedCurrencyId, setUnclaimedCurrencyId] = useState('');
  const [unclaimedSearch, setUnclaimedSearch] = useState('');
  const debouncedUnclaimedSearch = useDebouncedValue(unclaimedSearch, 300);
  const [unclaimedItems, setUnclaimedItems] = useState<UnclaimedTransferItem[]>([]);
  const [unclaimedMeta, setUnclaimedMeta] = useState<PaginationMeta | null>(null);
  const [loadingUnclaimed, setLoadingUnclaimed] = useState(true);

  // Tab 3: Standalone entries
  const entriesPag = usePagination(1, 20);
  const [entryTypeFilter, setEntryTypeFilter] = useState('');
  const [entryCurrencyFilter, setEntryCurrencyFilter] = useState('');
  const [entrySearch, setEntrySearch] = useState('');
  const debouncedEntrySearch = useDebouncedValue(entrySearch, 300);
  const [entries, setEntries] = useState<AccountEntry[]>([]);
  const [entriesMeta, setEntriesMeta] = useState<PaginationMeta | null>(null);
  const [loadingEntries, setLoadingEntries] = useState(true);

  // Create entry modal (Opening Balance / Direct Obligation / Dhimma Transfer)
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryForm, setEntryForm] = useState({
    entryType: 'DIRECT_OBLIGATION' as 'OPENING_BALANCE' | 'DIRECT_OBLIGATION' | 'DHIMMA_TRANSFER',
    partyId: '',
    counterpartyId: '',
    direction: 'RECEIVABLE' as AccountEntryDirection,
    currencyId: '',
    amount: '',
    dueDate: '',
    notes: '',
  });
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});
  const [entryApiError, setEntryApiError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);

  // Custody deposit modal
  const [depositTarget, setDepositTarget] = useState<UnclaimedTransferItem | null>(null);
  const [depositForm, setDepositForm] = useState({ personPartyId: '', amount: '', notes: '' });
  const [depositErrors, setDepositErrors] = useState<Record<string, string>>({});
  const [depositApiError, setDepositApiError] = useState<string | null>(null);
  const [depositing, setDepositing] = useState(false);

  // Void entry modal
  const [voidTarget, setVoidTarget] = useState<AccountEntry | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  // Reference data
  useEffect(() => {
    let cancelled = false;
    async function loadRefs() {
      try {
        const [firstParties, currRes] = await Promise.all([
          waseelApi.parties.list({ page: 1, limit: 100 }),
          waseelApi.currencies.list(),
        ]);
        if (cancelled) return;

        const allParties = [...firstParties.items];
        const totalPages = firstParties.meta?.totalPages ?? 1;
        if (totalPages > 1) {
          const rest = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, i) =>
              waseelApi.parties.list({ page: i + 2, limit: 100 }),
            ),
          );
          if (cancelled) return;
          for (const res of rest) {
            allParties.push(...res.items);
          }
        }

        setParties(allParties.filter((p) => p.isActive));
        setCurrencies(currRes.filter((c) => c.isActive));
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل قائمة الأطراف والعملات');
      }
    }
    void loadRefs();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load overview
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await waseelApi.dhimam.getOverview({
          partyType: partyTypeFilter || undefined,
          position: positionFilter || undefined,
          currencyId: currencyFilter || undefined,
          search: debouncedBalancesSearch.trim() || undefined,
        });
        if (cancelled) return;
        setOverview(res);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل بيانات الذمم');
      } finally {
        if (!cancelled) setLoadingOverview(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [partyTypeFilter, positionFilter, currencyFilter, debouncedBalancesSearch, reloadTick]);

  // Load unclaimed transfers
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await waseelApi.dhimam.getUnclaimed({
          officePartyId: unclaimedOfficeId || undefined,
          currencyId: unclaimedCurrencyId || undefined,
          search: debouncedUnclaimedSearch.trim() || undefined,
          page: unclaimedPag.page,
          limit: unclaimedPag.limit,
        });
        if (cancelled) return;
        setUnclaimedItems(res.items);
        setUnclaimedMeta(res.meta);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل الحوالات غير المستلمة');
      } finally {
        if (!cancelled) setLoadingUnclaimed(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [
    unclaimedOfficeId,
    unclaimedCurrencyId,
    debouncedUnclaimedSearch,
    unclaimedPag.page,
    unclaimedPag.limit,
    reloadTick,
  ]);

  // Load account entries
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await waseelApi.dhimam.listEntries({
          entryType: (entryTypeFilter || undefined) as AccountEntry['entryType'] | undefined,
          currencyId: entryCurrencyFilter || undefined,
          search: debouncedEntrySearch.trim() || undefined,
          page: entriesPag.page,
          limit: entriesPag.limit,
        });
        if (cancelled) return;
        setEntries(res.items);
        setEntriesMeta(res.meta);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof WaseelApiError ? err.message : 'تعذر تحميل قيود الذمم');
      } finally {
        if (!cancelled) setLoadingEntries(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [
    entryTypeFilter,
    entryCurrencyFilter,
    debouncedEntrySearch,
    entriesPag.page,
    entriesPag.limit,
    reloadTick,
  ]);

  const officeParties = useMemo(() => parties.filter((p) => p.type === 'COMPANY'), [parties]);
  const individualParties = useMemo(() => parties.filter((p) => p.type === 'INDIVIDUAL'), [parties]);

  function triggerReload() {
    setLoadingOverview(true);
    setLoadingUnclaimed(true);
    setLoadingEntries(true);
    setReloadTick((t) => t + 1);
  }

  function openEntryModal(mode: 'OPENING_BALANCE' | 'DIRECT_OBLIGATION' | 'DHIMMA_TRANSFER') {
    const defaultCurrency = currencies.find((c) => c.isBase)?.id ?? currencies[0]?.id ?? '';
    setEntryForm({
      entryType: mode,
      partyId: '',
      counterpartyId: '',
      direction: 'RECEIVABLE',
      currencyId: defaultCurrency,
      amount: '',
      dueDate: '',
      notes: '',
    });
    setEntryErrors({});
    setEntryApiError(null);
    setEntryModalOpen(true);
  }

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault();
    setEntryErrors({});
    setEntryApiError(null);

    const parsed = createAccountEntrySchema.safeParse(entryForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setEntryErrors(errs);
      return;
    }

    setSavingEntry(true);
    try {
      const created = await waseelApi.dhimam.createEntry({
        entryType: parsed.data.entryType,
        partyId: parsed.data.partyId,
        counterpartyId: parsed.data.counterpartyId || undefined,
        direction: parsed.data.direction,
        currencyId: parsed.data.currencyId,
        amount: parsed.data.amount,
        dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate).toISOString() : undefined,
        notes: parsed.data.notes || undefined,
      });
      setEntryModalOpen(false);
      setSuccessMsg(`تم تسجيل القيد ${created.referenceNo} بنجاح وتحديث الذمم`);
      triggerReload();
    } catch (err) {
      setEntryApiError(err instanceof WaseelApiError ? err.message : 'تعذر حفظ القيد');
    } finally {
      setSavingEntry(false);
    }
  }

  function openDepositModal(item: UnclaimedTransferItem) {
    setDepositTarget(item);
    setDepositForm({
      personPartyId: item.receiverPersonParty?.id ?? '',
      amount: toDecimal(item.remainingUnclaimed).toString(),
      notes: '',
    });
    setDepositErrors({});
    setDepositApiError(null);
  }

  async function handleDepositCustody(e: FormEvent) {
    e.preventDefault();
    if (!depositTarget) return;
    setDepositErrors({});
    setDepositApiError(null);

    const parsed = depositCustodySchema.safeParse(depositForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = issue.message;
      }
      setDepositErrors(errs);
      return;
    }

    setDepositing(true);
    try {
      const created = await waseelApi.transfers.depositToPerson(depositTarget.id, {
        personPartyId: parsed.data.personPartyId,
        amount: parsed.data.amount,
        notes: parsed.data.notes || undefined,
      });
      setDepositTarget(null);
      setSuccessMsg(
        `تم ترحيل الأمانة (${created.referenceNo}) من مكتب ${depositTarget.receiverParty.name} إلى ذمة الشخص بنجاح`,
      );
      triggerReload();
    } catch (err) {
      setDepositApiError(err instanceof WaseelApiError ? err.message : 'تعذر إيداع الأمانة في الذمة');
    } finally {
      setDepositing(false);
    }
  }

  async function handleVoidEntry(e: FormEvent) {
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
      await waseelApi.dhimam.voidEntry(voidTarget.id, parsed.data.reason);
      setVoidTarget(null);
      setVoidReason('');
      setSuccessMsg(`تم إلغاء القيد ${voidTarget.referenceNo} وإعادة احتساب الأرصدة`);
      triggerReload();
    } catch (err) {
      setVoidError(err instanceof WaseelApiError ? err.message : 'تعذر إلغاء القيد');
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الذمم والأمانات"
        subtitle="إدارة ذمم المكاتب والأشخاص، متابعة الحوالات غير المستلمة المحتجزة لدى المكاتب، والتحويل المباشر بين الذمم"
        action={
          <>
            <Link href="/vouchers">
              <Button variant="secondary" size="sm">
                تحويل عملة / سند صرف
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              loading={loadingOverview || loadingUnclaimed}
              onClick={triggerReload}
              icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
            >
              تحديث
            </Button>
            {canCreate && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openEntryModal('DHIMMA_TRANSFER')}
                  icon={<ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} />}
                >
                  تحويل بين ذمتين
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openEntryModal('DIRECT_OBLIGATION')}
                  icon={<Plus className="h-4 w-4" strokeWidth={1.75} />}
                >
                  ذمة مباشرة / رصيد افتتاحي
                </Button>
              </>
            )}
          </>
        }
      />

      {error && <Alert tone="error" message={error} />}
      {successMsg && <Alert tone="success" message={successMsg} />}

      {/* Per-Currency Totals Strip */}
      {overview && overview.totalsByCurrency.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {overview.totalsByCurrency.map((t) => (
            <Card key={t.currencyId}>
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-text">
                  ملخص {t.currencyCode} ({t.currencySymbol})
                </span>
                {t.totalUnclaimedCount > 0 && (
                  <Badge tone="warning">
                    {t.totalUnclaimedCount} أمانات غير مستلمة
                  </Badge>
                )}
              </div>

              <div className="mt-3 space-y-2 text-[12px] tabular-nums">
                <div className="flex items-center justify-between border-b border-divider pb-1.5">
                  <span className="text-text-secondary">صافي ذمم المكاتب</span>
                  <span className="font-semibold text-text">
                    {formatMoney(t.officesNet, {
                      symbol: t.currencySymbol,
                      decimals: t.decimalPlaces,
                      showSign: true,
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-divider pb-1.5">
                  <span className="text-text-secondary">صافي ذمم الأشخاص</span>
                  <span className="font-semibold text-text">
                    {formatMoney(t.peopleNet, {
                      symbol: t.currencySymbol,
                      decimals: t.decimalPlaces,
                      showSign: true,
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-text-secondary">محتجز لدى المكاتب لمستلمين</span>
                  <span className="font-semibold text-warning">
                    {formatMoney(t.totalUnclaimedHeld, {
                      symbol: t.currencySymbol,
                      decimals: t.decimalPlaces,
                    })}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'balances', label: 'ذمم المكاتب والأشخاص', icon: Wallet },
            {
              key: 'unclaimed',
              label: `أمانات الحوالات غير المستلمة${unclaimedMeta ? ` (${unclaimedMeta.total})` : ''}`,
              icon: Clock,
            },
            { key: 'entries', label: 'القيود المباشرة والتحويل بين الذمم', icon: Landmark },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                selected
                  ? 'border-primary/40 bg-primary-tint text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Balances */}
      {activeTab === 'balances' && (
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
                  بحث بالاسم أو الرمز
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={searchBalances}
                    onChange={(e) => {
                      setSearchBalances(e.target.value);
                      setLoadingOverview(true);
                    }}
                    placeholder="اسم المكتب أو الشخص..."
                    className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <Select
                label="نوع الطرف"
                value={partyTypeFilter}
                onChange={(e) => {
                  setPartyTypeFilter(e.target.value as '' | 'COMPANY' | 'INDIVIDUAL');
                  setLoadingOverview(true);
                }}
              >
                <option value="">الكل (مكاتب وأشخاص)</option>
                <option value="COMPANY">المكاتب فقط</option>
                <option value="INDIVIDUAL">الأشخاص فقط</option>
              </Select>

              <Select
                label="اتجاه الذمة"
                value={positionFilter}
                onChange={(e) => {
                  setPositionFilter(e.target.value as '' | 'RECEIVABLE' | 'PAYABLE');
                  setLoadingOverview(true);
                }}
              >
                <option value="">جميع الذمم</option>
                <option value="RECEIVABLE">ذمم لنا (مدينون)</option>
                <option value="PAYABLE">ذمم علينا (دائنون)</option>
              </Select>

              <Select
                label="العملة"
                value={currencyFilter}
                onChange={(e) => {
                  setCurrencyFilter(e.target.value);
                  setLoadingOverview(true);
                }}
              >
                <option value="">جميع العملات</option>
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card noPadding>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-right text-[14px]">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                    <th className="px-4 py-3">الطرف</th>
                    <th className="px-4 py-3">العملة</th>
                    <th className="px-4 py-3">صافي الذمة الكلي</th>
                    <th className="px-4 py-3">محتجز لمستلمين (أمانات)</th>
                    <th className="px-4 py-3">صافي الذمة الخاصة</th>
                    <th className="px-4 py-3 text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider tabular-nums">
                  {loadingOverview && !overview ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        جارٍ تحميل الذمم...
                      </td>
                    </tr>
                  ) : !overview || overview.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        لا توجد ذمم مطابقة للفلاتر الحالية.
                      </td>
                    </tr>
                  ) : (
                    overview.items.map((item) => {
                      const hasUnclaimed = toDecimal(item.unclaimedHeld).gt(0);
                      return (
                        <tr
                          key={`${item.partyId}-${item.currencyId}`}
                          className="transition-colors hover:bg-surface/60"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-text">{item.partyName}</span>
                              <Badge tone={item.partyType === 'INDIVIDUAL' ? 'info' : 'neutral'}>
                                {item.partyType === 'INDIVIDUAL' ? 'شخص' : 'مكتب'}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-text-secondary">{item.partyCode}</div>
                          </td>
                          <td className="px-4 py-3 font-medium text-text">{item.currencyCode}</td>
                          <td className="px-4 py-3">
                            <div
                              className={`font-semibold ${
                                item.position === 'RECEIVABLE'
                                  ? 'text-success'
                                  : item.position === 'PAYABLE'
                                    ? 'text-error'
                                    : 'text-text-secondary'
                              }`}
                            >
                              {formatMoney(item.netBalance, {
                                symbol: item.currencySymbol,
                                decimals: item.decimalPlaces,
                                showSign: true,
                              })}
                            </div>
                            <div className="text-[11px] text-text-secondary">
                              {item.position === 'RECEIVABLE'
                                ? 'لنا (مدين)'
                                : item.position === 'PAYABLE'
                                  ? 'علينا (دائن)'
                                  : 'متوازن'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {hasUnclaimed ? (
                              <div>
                                <div className="font-semibold text-warning">
                                  {formatMoney(item.unclaimedHeld, {
                                    symbol: item.currencySymbol,
                                    decimals: item.decimalPlaces,
                                  })}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUnclaimedOfficeId(item.partyId);
                                    setUnclaimedCurrencyId(item.currencyId);
                                    setActiveTab('unclaimed');
                                  }}
                                  className="text-[11px] text-primary hover:underline cursor-pointer"
                                >
                                  عرض {item.unclaimedCount} حوالة غير مستلمة
                                </button>
                              </div>
                            ) : (
                              <span className="text-text-secondary">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-text">
                              {formatMoney(item.ownBalance, {
                                symbol: item.currencySymbol,
                                decimals: item.decimalPlaces,
                                showSign: true,
                              })}
                            </div>
                            {hasUnclaimed && (
                              <div className="text-[11px] text-text-secondary">
                                بعد فصل أمانات المستلمين
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-left">
                            <Link
                              href="/ledger"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-text hover:border-primary/40 hover:text-primary"
                            >
                              <BookOpenText className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>كشف الحساب</span>
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: Unclaimed Transfers (Custody) */}
      {activeTab === 'unclaimed' && (
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
                  بحث بالمرجع أو اسم المستلم
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={unclaimedSearch}
                    onChange={(e) => {
                      setUnclaimedSearch(e.target.value);
                      setLoadingUnclaimed(true);
                      unclaimedPag.resetPage();
                    }}
                    placeholder="رقم المرجع أو اسم المستلم..."
                    className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <Select
                label="المكتب المحتجز لديه الأمانة"
                value={unclaimedOfficeId}
                onChange={(e) => {
                  setUnclaimedOfficeId(e.target.value);
                  setLoadingUnclaimed(true);
                  unclaimedPag.resetPage();
                }}
              >
                <option value="">جميع المكاتب</option>
                {officeParties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </Select>

              <Select
                label="العملة"
                value={unclaimedCurrencyId}
                onChange={(e) => {
                  setUnclaimedCurrencyId(e.target.value);
                  setLoadingUnclaimed(true);
                  unclaimedPag.resetPage();
                }}
              >
                <option value="">جميع العملات</option>
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card noPadding>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-right text-[14px]">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                    <th className="px-4 py-3">الحوالة والتاريخ</th>
                    <th className="px-4 py-3">في ذمة المكتب (أمانة)</th>
                    <th className="px-4 py-3">لصالح المستلم</th>
                    <th className="px-4 py-3">إجمالي المستحق</th>
                    <th className="px-4 py-3">المتبقي كأمانة</th>
                    <th className="px-4 py-3 text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider tabular-nums">
                  {loadingUnclaimed && unclaimedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        جارٍ تحميل الحوالات غير المستلمة...
                      </td>
                    </tr>
                  ) : unclaimedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        لا توجد حوالات غير مستلمة حالياً.
                      </td>
                    </tr>
                  ) : (
                    unclaimedItems.map((item) => {
                      const dec = item.currency.decimalPlaces ?? 2;
                      return (
                        <tr key={item.id} className="transition-colors hover:bg-surface/60">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-text">{item.referenceNo}</div>
                            <div className="text-[11px] text-text-secondary">
                              {formatDateTime(item.recordedAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-text">{item.receiverParty.name}</div>
                            <div className="text-[11px] text-text-secondary">
                              من مكتب: {item.senderParty.name}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-text">
                              {item.receiverFullName || item.receiverPersonParty?.name || '—'}
                            </div>
                            {(item.receiverPhone || item.receiverNationalId) && (
                              <div className="text-[11px] text-text-secondary tabular-nums">
                                {item.receiverPhone ? `هاتف: ${item.receiverPhone}` : ''}
                                {item.receiverPhone && item.receiverNationalId ? ' • ' : ''}
                                {item.receiverNationalId ? `رقم وطني: ${item.receiverNationalId}` : ''}
                              </div>
                            )}
                            {item.receiverPersonParty ? (
                              <Badge tone="info">حساب ذمة: {item.receiverPersonParty.name}</Badge>
                            ) : (
                              <span className="text-[11px] text-text-secondary">
                                المرسل: {item.senderFullName || '—'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-text-secondary">
                            <div>
                              {formatMoney(item.receiverTotalDue, {
                                symbol: item.currency.symbol,
                                decimals: dec,
                              })}
                            </div>
                            {(toDecimal(item.paidCash).gt(0) ||
                              toDecimal(item.depositedToAccount).gt(0)) && (
                              <div className="text-[11px]">
                                سُلّم/أودِع:{' '}
                                {formatMoney(
                                  toDecimal(item.paidCash).plus(item.depositedToAccount),
                                  { symbol: item.currency.symbol, decimals: dec },
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-warning">
                            {formatMoney(item.remainingUnclaimed, {
                              symbol: item.currency.symbol,
                              decimals: dec,
                            })}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              {canCreate && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => openDepositModal(item)}
                                >
                                  إيداع في ذمة شخص
                                </Button>
                              )}
                              <Link
                                href="/payments"
                                className="inline-flex items-center rounded-xl border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-text hover:border-primary/40 hover:text-primary"
                              >
                                تسليم نقدي
                              </Link>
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
              meta={unclaimedMeta}
              disabled={loadingUnclaimed}
              onPageChange={(next) => {
                setLoadingUnclaimed(true);
                unclaimedPag.setPage(next);
              }}
            />
          </Card>
        </div>
      )}

      {/* TAB 3: Standalone Entries & Dhimma Transfers */}
      {activeTab === 'entries' && (
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-text-secondary">
                  بحث بالمرجع أو الطرف أو الملاحظات
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={entrySearch}
                    onChange={(e) => {
                      setEntrySearch(e.target.value);
                      setLoadingEntries(true);
                      entriesPag.resetPage();
                    }}
                    placeholder="OPN / DHM / DTR / CST..."
                    className="w-full rounded-xl border border-border bg-surface py-2.5 ps-10 pe-3.5 text-[14px] text-text placeholder:text-text-secondary focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <Select
                label="نوع القيد"
                value={entryTypeFilter}
                onChange={(e) => {
                  setEntryTypeFilter(e.target.value);
                  setLoadingEntries(true);
                  entriesPag.resetPage();
                }}
              >
                <option value="">جميع الأنواع</option>
                <option value="OPENING_BALANCE">رصيد افتتاحي</option>
                <option value="DIRECT_OBLIGATION">ذمة مباشرة / دين</option>
                <option value="DHIMMA_TRANSFER">تحويل بين ذمتين</option>
                <option value="CUSTODY_DEPOSIT">إيداع أمانة في ذمة</option>
              </Select>

              <Select
                label="العملة"
                value={entryCurrencyFilter}
                onChange={(e) => {
                  setEntryCurrencyFilter(e.target.value);
                  setLoadingEntries(true);
                  entriesPag.resetPage();
                }}
              >
                <option value="">جميع العملات</option>
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card noPadding>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-right text-[14px]">
                <thead>
                  <tr className="border-b border-divider bg-surface text-[12px] font-medium text-text-secondary">
                    <th className="px-4 py-3">المرجع والنوع</th>
                    <th className="px-4 py-3">الأطراف</th>
                    <th className="px-4 py-3">المبلغ</th>
                    <th className="px-4 py-3">التاريخ / الاستحقاق</th>
                    <th className="px-4 py-3">الحالة</th>
                    <th className="px-4 py-3 text-left">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider tabular-nums">
                  {loadingEntries && entries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        جارٍ تحميل القيود...
                      </td>
                    </tr>
                  ) : entries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-secondary">
                        لا توجد قيود ذمم مسجلة بعد.
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry) => {
                      const typeMeta = ACCOUNT_ENTRY_TYPE_META[entry.entryType];
                      const dirMeta = ACCOUNT_ENTRY_DIRECTION_META[entry.direction];
                      const isTwoParty =
                        entry.entryType === 'DHIMMA_TRANSFER' ||
                        entry.entryType === 'CUSTODY_DEPOSIT';

                      return (
                        <tr key={entry.id} className="transition-colors hover:bg-surface/60">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-text">{entry.referenceNo}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <Badge tone={typeMeta.tone}>{typeMeta.ar}</Badge>
                              {!isTwoParty && <Badge tone={dirMeta.tone}>{dirMeta.ar}</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {isTwoParty && entry.counterparty ? (
                              <div className="font-medium text-text">
                                {entry.party.name} ← {entry.counterparty.name}
                              </div>
                            ) : (
                              <div className="font-medium text-text">{entry.party.name}</div>
                            )}
                            {entry.transfer && (
                              <div className="text-[11px] text-text-secondary">
                                حوالة: {entry.transfer.referenceNo}
                              </div>
                            )}
                            {entry.notes && (
                              <div className="mt-0.5 text-[12px] text-text-secondary">
                                {entry.notes}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-text">
                            {formatMoney(entry.amount, {
                              symbol: entry.currency.symbol,
                              decimals: entry.currency.decimalPlaces ?? 2,
                            })}
                          </td>
                          <td className="px-4 py-3 text-[12px] text-text-secondary">
                            <div>{formatDateTime(entry.recordedAt)}</div>
                            {entry.dueDate && (
                              <div className="text-warning">
                                استحقاق: {formatDateOnly(entry.dueDate)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={entry.status === 'POSTED' ? 'success' : 'danger'}>
                              {entry.status === 'POSTED' ? 'مُرحّل' : 'ملغى'}
                            </Badge>
                            {entry.voidReason && (
                              <div className="mt-0.5 text-[11px] text-error">{entry.voidReason}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-left">
                            {canVoid && entry.status === 'POSTED' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setVoidTarget(entry);
                                  setVoidReason('');
                                  setVoidError(null);
                                }}
                                icon={<Ban className="h-3.5 w-3.5 text-error" strokeWidth={1.75} />}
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
              meta={entriesMeta}
              disabled={loadingEntries}
              onPageChange={(next) => {
                setLoadingEntries(true);
                entriesPag.setPage(next);
              }}
            />
          </Card>
        </div>
      )}

      {/* Create Entry Modal */}
      <Modal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        title={
          entryForm.entryType === 'DHIMMA_TRANSFER'
            ? 'تحويل مباشر بين ذمتين'
            : 'تسجيل ذمة مباشرة / رصيد افتتاحي'
        }
        subtitle="يؤثر القيد مباشرة على رصيد الذمم وكشف الحساب"
      >
        <form onSubmit={handleCreateEntry} className="space-y-4" noValidate>
          {entryApiError && <Alert tone="error" message={entryApiError} />}

          <Select
            label="نوع العملية"
            value={entryForm.entryType}
            onChange={(e) =>
              setEntryForm((f) => ({
                ...f,
                entryType: e.target.value as
                  | 'OPENING_BALANCE'
                  | 'DIRECT_OBLIGATION'
                  | 'DHIMMA_TRANSFER',
              }))
            }
          >
            <option value="DIRECT_OBLIGATION">ذمة مباشرة / دين / سلفة</option>
            <option value="OPENING_BALANCE">رصيد افتتاحي مدوّر</option>
            <option value="DHIMMA_TRANSFER">تحويل مباشر من ذمة إلى ذمة</option>
          </Select>

          <Select
            label={entryForm.entryType === 'DHIMMA_TRANSFER' ? 'من ذمة (الطرف المحوِّل)' : 'الطرف (مكتب أو شخص)'}
            value={entryForm.partyId}
            onChange={(e) => setEntryForm((f) => ({ ...f, partyId: e.target.value }))}
            error={entryErrors.partyId}
          >
            <option value="">اختر الطرف</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.type === 'INDIVIDUAL' ? 'شخص' : 'مكتب'} — {p.code})
              </option>
            ))}
          </Select>

          {entryForm.entryType === 'DHIMMA_TRANSFER' ? (
            <Select
              label="إلى ذمة (الطرف المستفيد)"
              value={entryForm.counterpartyId}
              onChange={(e) => setEntryForm((f) => ({ ...f, counterpartyId: e.target.value }))}
              error={entryErrors.counterpartyId}
            >
              <option value="">اختر الطرف المستفيد</option>
              {parties
                .filter((p) => p.id !== entryForm.partyId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.type === 'INDIVIDUAL' ? 'شخص' : 'مكتب'} — {p.code})
                  </option>
                ))}
            </Select>
          ) : (
            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-text-secondary">
                اتجاه الذمة
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['RECEIVABLE', 'PAYABLE'] as const).map((dir) => {
                  const selected = entryForm.direction === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setEntryForm((f) => ({ ...f, direction: dir }))}
                      className={`rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary/40 bg-primary-tint text-primary'
                          : 'border-border bg-surface text-text-secondary hover:text-text'
                      }`}
                    >
                      {dir === 'RECEIVABLE' ? 'لنا (على الطرف / مدين)' : 'علينا (للطرف / دائن)'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="العملة"
              value={entryForm.currencyId}
              onChange={(e) => setEntryForm((f) => ({ ...f, currencyId: e.target.value }))}
              error={entryErrors.currencyId}
            >
              <option value="">اختر العملة</option>
              {currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </Select>

            <Input
              label="المبلغ"
              type="number"
              step="any"
              dir="ltr"
              placeholder="500"
              value={entryForm.amount}
              onChange={(e) => setEntryForm((f) => ({ ...f, amount: e.target.value }))}
              error={entryErrors.amount}
              className="text-left tabular-nums"
            />
          </div>

          {entryForm.entryType === 'DIRECT_OBLIGATION' && (
            <Input
              label="تاريخ الاستحقاق (اختياري)"
              type="date"
              value={entryForm.dueDate}
              onChange={(e) => setEntryForm((f) => ({ ...f, dueDate: e.target.value }))}
            />
          )}

          <Input
            label="ملاحظات (اختياري)"
            placeholder="سبب القيد أو تفاصيل إضافية..."
            value={entryForm.notes}
            onChange={(e) => setEntryForm((f) => ({ ...f, notes: e.target.value }))}
          />

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setEntryModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={savingEntry}>
              ترحيل القيد
            </Button>
          </div>
        </form>
      </Modal>

      {/* Deposit Unclaimed Custody to Person Dhimma Modal */}
      <Modal
        open={Boolean(depositTarget)}
        onClose={() => setDepositTarget(null)}
        title="إيداع أمانة الحوالة في ذمة شخص"
        subtitle={
          depositTarget
            ? `الحوالة ${depositTarget.referenceNo} — محتجزة حالياً لدى ${depositTarget.receiverParty.name} لصالح ${depositTarget.receiverFullName || 'المستلم'}`
            : ''
        }
      >
        <form onSubmit={handleDepositCustody} className="space-y-4" noValidate>
          {depositApiError && <Alert tone="error" message={depositApiError} />}

          {individualParties.length === 0 && (
            <div className="rounded-xl border border-warning/40 bg-warning-tint px-3.5 py-2.5 text-[13px] text-warning">لا يوجد أشخاص (INDIVIDUAL) مسجلون بعد. أضف الشخص أولاً من شاشة الأطراف والعملاء ليتم الإيداع في ذمته.</div>
          )}

          <Select
            label="حساب ذمة الشخص المستلم"
            value={depositForm.personPartyId}
            onChange={(e) => setDepositForm((f) => ({ ...f, personPartyId: e.target.value }))}
            error={depositErrors.personPartyId}
          >
            <option value="">اختر الشخص</option>
            {individualParties
              .filter((p) => p.id !== depositTarget?.receiverParty.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
          </Select>

          <Input
            label={`المبلغ المراد إيداعه (${depositTarget?.currency.code ?? ''})`}
            type="number"
            step="any"
            dir="ltr"
            value={depositForm.amount}
            onChange={(e) => setDepositForm((f) => ({ ...f, amount: e.target.value }))}
            error={depositErrors.amount}
            className="text-left tabular-nums"
          />

          <Input
            label="ملاحظات (اختياري)"
            placeholder="مثال: بطلب من المستلم للاحتفاظ بالمبلغ في ذمته"
            value={depositForm.notes}
            onChange={(e) => setDepositForm((f) => ({ ...f, notes: e.target.value }))}
          />

          <div className="flex items-center justify-end gap-2 border-t border-divider pt-4">
            <Button type="button" variant="secondary" onClick={() => setDepositTarget(null)}>
              إلغاء
            </Button>
            <Button type="submit" variant="primary" loading={depositing}>
              تأكيد الإيداع في الذمة
            </Button>
          </div>
        </form>
      </Modal>

      {/* Void Entry Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`إلغاء القيد ${voidTarget?.referenceNo ?? ''}`}
        subtitle="سيتم عكس أثر هذا القيد من الأرصدة وكشف الحساب فوراً"
      >
        <form onSubmit={handleVoidEntry} className="space-y-4" noValidate>
          {voidError && <Alert tone="error" message={voidError} />}

          <Input
            label="سبب الإلغاء"
            placeholder="أدخل سبب الإلغاء..."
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