import { count, drawer, ids, payments, payout, prisma, receipt, reset, sellSyp, tick } from './world';

beforeEach(reset);
afterAll(() => prisma.$disconnect());

test('a cash payment cannot exceed the drawer, and nothing is saved', async () => {
  await receipt(100);
  await expect(payout(101)).rejects.toThrow('رصيد الصندوق لا يكفي');
  expect(await prisma.payment.count()).toBe(1);
  await payout(100);
  expect(await drawer()).toBe(0);
});

test('a bank payment is not limited by the drawer', async () => {
  await payout(500, { method: 'BANK_TRANSFER' });
  expect(await drawer()).toBe(0);
});

test('the last count is the starting point', async () => {
  await receipt(100);
  await count(70); // 30 short
  await expect(payout(71)).rejects.toThrow('رصيد الصندوق لا يكفي');
  await payout(70);
  expect(await drawer()).toBe(0);
});

test('two payments at the same moment cannot both spend the same cash', async () => {
  await receipt(100);
  const results = await Promise.allSettled([payout(80), payout(80)]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await drawer()).toBe(20);
});

test('a walk-in exchange cannot hand out more than the drawer holds', async () => {
  await count(0, 1_000_000);
  await expect(sellSyp(100)).rejects.toThrow('رصيد الصندوق لا يكفي');
  await sellSyp(50);
  expect(await drawer(ids.usd)).toBe(50);
  expect(await drawer(ids.syp)).toBe(300_000);
});

describe('cash payment dates', () => {
  const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();

  test('a date before the last count is rejected', async () => {
    await count(100);
    await expect(receipt(10, { paidAt: minutes(-60) })).rejects.toThrow('يسبق آخر جرد');
    await expect(payout(10, { paidAt: minutes(-60) })).rejects.toThrow('يسبق آخر جرد');
    expect(await drawer()).toBe(100);
  });

  test('a date after the last count is accepted', async () => {
    await count(100);
    await tick();
    await receipt(10, { paidAt: new Date().toISOString() });
    expect(await drawer()).toBe(110);
  });

  test('a future date is rejected', async () => {
    await expect(receipt(10, { paidAt: minutes(60) })).rejects.toThrow('مستقبلي');
  });

  test('a bank payment can still be backdated', async () => {
    await count(100);
    await receipt(10, { method: 'BANK_TRANSFER', paidAt: minutes(-60) });
  });

  test('an offline entry synced late is accepted and does not move the drawer', async () => {
    const device = await prisma.syncDevice.create({ data: { userId: ids.user, deviceKey: 'd1' } });
    await count(100);
    await payments.create(
      { partyId: ids.person, currencyId: ids.usd, direction: 'RECEIPT', amount: 10, paidAt: minutes(-60) },
      ids.user,
      undefined,
      device.id,
    );
    expect(await drawer()).toBe(100);
  });
});
