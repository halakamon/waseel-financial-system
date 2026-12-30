import { count, ids, prisma, reset, vouchers } from './world';

beforeEach(async () => {
  await reset();
  await prisma.currency.update({ where: { id: ids.syp }, data: { buyRate: 13900, sellRate: 14100 } });
});
afterAll(() => prisma.$disconnect());

const quote = (fromCurrencyId: string, toCurrencyId: string, fromAmount: number) =>
  vouchers.quote({ fromCurrencyId, toCurrencyId, fromAmount });

test('each direction uses its own rate', async () => {
  expect((await quote(ids.usd, ids.syp, 100)).toAmount).toBe('1390000.0000');
  expect((await quote(ids.syp, ids.usd, 1_410_000)).toAmount).toBe('100.0000');
});

const sell = (appliedRate: number, isAdmin = false) =>
  vouchers.create(
    { mode: 'WALK_IN', fromCurrencyId: ids.usd, fromAmount: 10, toCurrencyId: ids.syp, appliedRate },
    ids.user,
    undefined,
    isAdmin,
  );

test('a cashier can move the rate up to 1%', async () => {
  await count(0, 1_000_000);
  await sell(14000); // 0.72% from 13900
  await expect(sell(14100)).rejects.toThrow('أكثر من 1%'); // 1.44%
});

test('an admin can go beyond 1%', async () => {
  await count(0, 1_000_000);
  await sell(14100, true);
});
