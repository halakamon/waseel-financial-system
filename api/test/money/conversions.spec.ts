import { AuditService } from '../../src/modules/audit/audit.service';
import { DhimamService } from '../../src/modules/dhimam/dhimam.service';
import { drawer, ids, ledger, payout, prisma, reset, voidVoucher, vouchers } from './world';

beforeEach(reset);
afterAll(() => prisma.$disconnect());

/** The person owes us 100 USD: we paid it out by bank, so the drawer is untouched */
const owe = () => payout(100, { method: 'BANK_TRANSFER' });

const convert = (amount: number, extra: object = {}) =>
  vouchers.create(
    {
      mode: 'PARTY_CONVERSION', partyId: ids.person, fromCurrencyId: ids.usd,
      fromAmount: amount, toCurrencyId: ids.syp, ...extra,
    },
    ids.user,
  );

async function balance(currencyId: string) {
  const { items } = await ledger.getBalances({ partyId: ids.person, currencyId });
  return Number(items[0]?.netBalance ?? 0);
}

test('a conversion moves the debt between currencies, not the drawer', async () => {
  await owe();
  await convert(40);
  expect(await balance(ids.usd)).toBe(60);
  expect(await balance(ids.syp)).toBe(560_000);
  expect(await drawer(ids.usd)).toBe(0);
  expect(await drawer(ids.syp)).toBe(0);
});

test('a manual rate is used when given', async () => {
  await owe();
  await convert(100, { appliedRate: 14100 });
  expect(await balance(ids.syp)).toBe(1_410_000);
});

test('the drawer option is refused on a conversion', async () => {
  await owe();
  await expect(convert(40, { affectsCashVault: true })).rejects.toThrow('تحريك الصندوق غير متاح');
});

test('more than the balance cannot be converted', async () => {
  await owe();
  await expect(convert(101)).rejects.toThrow('أكبر من رصيد الذمة');
});

test('cancelling a conversion restores both balances', async () => {
  await owe();
  const v = await convert(40);
  await voidVoucher(v.id);
  expect(await balance(ids.usd)).toBe(100);
  expect(await balance(ids.syp)).toBe(0);
});

test('one side of a conversion cannot be voided on its own', async () => {
  await owe();
  const v = await convert(40);
  const dhimam = new DhimamService(prisma, new AuditService(prisma));
  for (const id of [v.fromEntryId!, v.toEntryId!]) {
    await expect(dhimam.voidEntry(id, { reason: 'test reason' }, ids.user)).rejects.toThrow(v.referenceNo);
  }
  expect(await balance(ids.usd)).toBe(60);
});
