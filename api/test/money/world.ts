import { PrismaService } from '../../src/database/prisma.service';
import { AuditService } from '../../src/modules/audit/audit.service';
import { CashCountsService } from '../../src/modules/cash-counts/cash-counts.service';
import { ExchangeRatesService } from '../../src/modules/currencies/exchange-rates.service';
import { ExchangeVouchersService } from '../../src/modules/exchange-vouchers/exchange-vouchers.service';
import { LedgerService } from '../../src/modules/ledger/ledger.service';
import { PaymentsService } from '../../src/modules/payments/payments.service';
import { TransfersService } from '../../src/modules/transfers/transfers.service';

export const prisma = new PrismaService();
const audit = new AuditService(prisma);
const rates = new ExchangeRatesService(prisma, {} as never, audit);

export const payments = new PaymentsService(prisma, rates, audit);
export const vouchers = new ExchangeVouchersService(prisma, audit, rates);
export const counts = new CashCountsService(prisma, audit);
export const transfers = new TransfersService(prisma, rates, audit);
export const ledger = new LedgerService(prisma);

export let ids: { user: string; usd: string; syp: string; office: string; person: string };

/** Timestamps are compared to the millisecond, so keep a count and the next entry apart */
export const tick = () => new Promise((resolve) => setTimeout(resolve, 15));

/** Empties the test database and adds a user, two currencies (1 USD = 14000 SYP) and two parties */
export async function reset() {
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database()::text AS name`;
  if (!name.endsWith('_test')) throw new Error(`Refusing to empty the database "${name}"`);

  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename::text AS tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`,
  );

  const role = await prisma.role.create({ data: { name: 'ADMIN' } });
  const user = await prisma.user.create({
    data: { fullName: 'Tester', email: 'tester@test.local', passwordHash: 'x', roleId: role.id },
  });
  const usd = await prisma.currency.create({
    data: { code: 'USD', name: 'US Dollar', symbol: '$', isBase: true },
  });
  const syp = await prisma.currency.create({
    data: { code: 'SYP', name: 'Syrian Pound', symbol: 'SYP', decimalPlaces: 0 },
  });
  await prisma.exchangeRate.create({
    data: { baseCurrencyId: usd.id, quoteCurrencyId: syp.id, rate: 14000 },
  });
  const office = await prisma.party.create({
    data: { code: 'OFF-1', name: 'Office', type: 'COMPANY' },
  });
  const person = await prisma.party.create({
    data: { code: 'PER-1', name: 'Person', type: 'INDIVIDUAL' },
  });
  ids = { user: user.id, usd: usd.id, syp: syp.id, office: office.id, person: person.id };
}

type PaymentInput = Partial<Parameters<PaymentsService['create']>[0]>;

export const receipt = (amount: number, extra: PaymentInput = {}) =>
  payments.create(
    { partyId: ids.person, currencyId: ids.usd, direction: 'RECEIPT', amount, ...extra },
    ids.user,
  );
export const payout = (amount: number, extra: PaymentInput = {}) =>
  receipt(amount, { direction: 'PAYOUT', ...extra });
export const cancel = (id: string) => payments.cancel(id, { reason: 'test reason' }, ids.user);

/** Walk-in exchange: we take USD into the drawer and hand out SYP */
export const sellSyp = (usdAmount: number) =>
  vouchers.create(
    { mode: 'WALK_IN', fromCurrencyId: ids.usd, fromAmount: usdAmount, toCurrencyId: ids.syp },
    ids.user,
  );
export const voidVoucher = (id: string) =>
  vouchers.voidVoucher(id, { reason: 'test reason' }, ids.user);

/** What the جرد screen says should be in the drawer */
export async function drawer(currencyId = ids.usd) {
  const preview = await counts.getPreview();
  return Number(preview.items.find((i) => i.currencyId === currencyId)!.expectedAmount);
}

export async function count(usd: number, syp = 0) {
  await tick();
  await counts.create(
    {
      approveImmediately: true,
      items: [
        { currencyId: ids.usd, actualAmount: usd },
        { currencyId: ids.syp, actualAmount: syp },
      ],
    },
    ids.user,
  );
  await tick();
}
