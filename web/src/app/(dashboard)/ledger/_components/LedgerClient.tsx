'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { BalanceItem } from '@shared';
import { Printer, RefreshCw } from 'lucide-react';
import { useReferenceStore } from '@/lib/platform';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { BalancesTab } from './BalancesTab';
import { StatementTab, type StatementRequest } from './StatementTab';

type LedgerTab = 'balances' | 'statement';

export default function LedgerClient() {
  const searchParams = useSearchParams();
  const initialPartyId = searchParams.get('partyId') ?? '';
  const initialCurrencyId = searchParams.get('currencyId') ?? '';

  const [activeTab, setActiveTab] = useState<LedgerTab>(() =>
    initialPartyId ? 'statement' : 'balances',
  );
  const [balReloadTick, setBalReloadTick] = useState(0);

  const [stmtPartyId, setStmtPartyId] = useState(initialPartyId);
  const [stmtCurrencyId, setStmtCurrencyId] = useState(initialCurrencyId);
  const [stmtFrom, setStmtFrom] = useState('');
  const [stmtTo, setStmtTo] = useState('');
  const [stmtRequest, setStmtRequest] = useState<StatementRequest | null>(() =>
    initialPartyId && initialCurrencyId
      ? { partyId: initialPartyId, currencyId: initialCurrencyId, from: '', to: '', tick: 1 }
      : null,
  );
  const [hasPrintableStatement, setHasPrintableStatement] = useState(false);

  useEffect(() => {
    void useReferenceStore.getState().refreshAll();
  }, []);

  function handleOpenStatementFromBalance(item: BalanceItem) {
    setStmtPartyId(item.partyId);
    setStmtCurrencyId(item.currencyId);
    setActiveTab('statement');
    setStmtRequest({
      partyId: item.partyId,
      currencyId: item.currencyId,
      from: stmtFrom,
      to: stmtTo,
      tick: Date.now(),
    });
  }

  function handleRefresh() {
    if (activeTab === 'balances') {
      setBalReloadTick((t) => t + 1);
    } else if (stmtPartyId && stmtCurrencyId) {
      setStmtRequest({
        partyId: stmtPartyId,
        currencyId: stmtCurrencyId,
        from: stmtFrom,
        to: stmtTo,
        tick: Date.now(),
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="الأرصدة وكشف الحساب"
          subtitle="الأرصدة الحية متعددة العملات وكشف الحساب التفصيلي القابل للطباعة (DFD 7.0)"
          action={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRefresh}
                icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
              >
                تحديث
              </Button>
              {activeTab === 'statement' && hasPrintableStatement && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => window.print()}
                  icon={<Printer className="h-4 w-4" strokeWidth={1.75} />}
                >
                  طباعة كشف الحساب
                </Button>
              )}
            </>
          }
        />
      </div>

      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            { key: 'balances', label: 'الأرصدة متعددة العملات' },
            { key: 'statement', label: 'كشف الحساب (قابل للطباعة)' },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-xl border px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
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

      {activeTab === 'balances' ? (
        <BalancesTab
          reloadTick={balReloadTick}
          onOpenStatement={handleOpenStatementFromBalance}
        />
      ) : (
        <StatementTab
          partyId={stmtPartyId}
          currencyId={stmtCurrencyId}
          from={stmtFrom}
          to={stmtTo}
          request={stmtRequest}
          onPartyChange={setStmtPartyId}
          onCurrencyChange={setStmtCurrencyId}
          onFromChange={setStmtFrom}
          onToChange={setStmtTo}
          onRequestSubmit={setStmtRequest}
          onPrintableChange={setHasPrintableStatement}
        />
      )}
    </div>
  );
}