import {
  cancel, count, drawer, ids, payout, prisma, receipt, reset, sellSyp, transfers, voidVoucher,
} from './world';

beforeEach(reset);
afterAll(() => prisma.$disconnect());

test('a cancelled payment is kept, with who and why, and leaves the drawer', async () => {
  const p = await receipt(100);
  await cancel(p.id);
  const saved = await prisma.payment.findUniqueOrThrow({ where: { id: p.id } });
  expect(saved).toMatchObject({ cancelledById: ids.user, cancelReason: 'test reason' });
  expect(saved.cancelledAt).not.toBeNull();
  expect(await drawer()).toBe(0);
  await expect(cancel(p.id)).rejects.toThrow('ملغى مسبقاً');
});

test('a receipt cannot be cancelled once its cash has been paid out', async () => {
  const p = await receipt(100);
  await payout(60);
  await expect(cancel(p.id)).rejects.toThrow('رصيد الصندوق لا يكفي');
  expect(await drawer()).toBe(40);
});

test('cancelling after a count moves the current drawer', async () => {
  const taken = await receipt(100);
  const given = await payout(30);
  await count(70);
  await cancel(given.id);
  expect(await drawer()).toBe(100);
  await cancel(taken.id);
  expect(await drawer()).toBe(0);
});

test('cancelling a payout puts the transfer back to unpaid', async () => {
  const other = await prisma.party.create({ data: { code: 'OFF-2', name: 'Office 2', type: 'COMPANY' } });
  const t = await transfers.create(
    {
      senderPartyId: other.id, receiverPartyId: ids.office, currencyId: ids.usd, amount: 100,
      senderFeeAmount: 0, receiverFeeAmount: 0,
      receiverFullName: 'Receiver Name', receiverPhone: '+963944111111', receiverNationalId: '0102030405',
    },
    ids.user,
  );
  const status = async () => (await prisma.transfer.findUniqueOrThrow({ where: { id: t.id } })).status;
  const pay = (amount: number) =>
    payout(amount, {
      partyId: ids.office, method: 'BANK_TRANSFER',
      allocations: [{ transferId: t.id, allocatedAmount: amount }],
    });

  const first = await pay(40);
  const second = await pay(60);
  expect(await status()).toBe('PAID');
  await cancel(second.id);
  expect(await status()).toBe('PARTIALLY_PAID');
  await cancel(first.id);
  expect(await status()).toBe('PENDING');
});

test('a payment inside an active settlement cannot be cancelled', async () => {
  const p = await receipt(100);
  await prisma.settlement.create({
    data: {
      referenceNo: 'STL-1', partyId: ids.person, currencyId: ids.usd, totalAmount: 100,
      createdById: ids.user, items: { create: { paymentId: p.id, settledAmount: 100 } },
    },
  });
  await expect(cancel(p.id)).rejects.toThrow('STL-1');
});

test('cancelling a walk-in voucher returns both currencies', async () => {
  await count(0, 2_000_000);
  const v = await sellSyp(100);
  await voidVoucher(v.id);
  expect(await drawer(ids.usd)).toBe(0);
  expect(await drawer(ids.syp)).toBe(2_000_000);
});

test('cancelling a voucher after a count moves the current drawer', async () => {
  await count(0, 2_000_000);
  const v = await sellSyp(100);
  await count(100, 600_000);
  await voidVoucher(v.id);
  expect(await drawer(ids.usd)).toBe(0);
  expect(await drawer(ids.syp)).toBe(2_000_000);
});

test('a voucher cannot be cancelled once the cash it brought in is spent', async () => {
  await count(0, 2_000_000);
  const v = await sellSyp(100);
  await payout(100);
  await expect(voidVoucher(v.id)).rejects.toThrow('رصيد الصندوق لا يكفي');
  const saved = await prisma.exchangeVoucher.findUniqueOrThrow({ where: { id: v.id } });
  expect(saved.status).toBe('POSTED');
});
