import { cancel, count, counts, ids, payout, prisma, receipt, reset, sellSyp, tick } from './world';

beforeEach(reset);
afterAll(() => prisma.$disconnect());

const now = () => new Date().toISOString();
const report = async (from: string, to = now()) => {
  const { currencies } = await counts.getDailyReport({ from, to });
  return (id: string) => currencies.find((c) => c.currencyId === id)!;
};

test('opening, movements and count differences add up to the closing balance', async () => {
  const from = now();
  await tick();
  await count(50, 500_000);
  await receipt(100);
  await payout(30);
  await sellSyp(10);
  const wrong = await receipt(999);
  await cancel(wrong.id);
  await tick();

  const day = await report(from);
  expect(day(ids.usd)).toMatchObject({
    opening: '0.0000', receipts: '100.0000', payouts: '30.0000', exchangeIn: '10.0000',
    reversals: '0.0000', countDifference: '50.0000', other: '0.0000', closing: '130.0000',
  });
  expect(day(ids.syp)).toMatchObject({
    exchangeOut: '140000.0000', countDifference: '500000.0000', other: '0.0000', closing: '360000.0000',
  });
});

test('a later cancellation does not change the earlier period', async () => {
  const start = now();
  await tick();
  const old = await receipt(100);
  await tick();
  const middle = now();
  await tick();
  await cancel(old.id);
  await tick();

  expect((await report(start, middle))(ids.usd)).toMatchObject({ receipts: '100.0000', closing: '100.0000' });
  expect((await report(middle))(ids.usd)).toMatchObject({
    opening: '100.0000', reversals: '-100.0000', other: '0.0000', closing: '0.0000',
  });
});
