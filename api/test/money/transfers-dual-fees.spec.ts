import { ids, ledger, prisma, reset, transfers } from './world';

beforeEach(reset);
afterAll(() => prisma.$disconnect());

async function balance(partyId: string, currencyId: string) {
  const { items } = await ledger.getBalances({ partyId, currencyId, nonZeroOnly: false });
  return Number(items[0]?.netBalance ?? 0);
}

test('office sender can omit sender person, while walk-in receiver requires name, phone, and nationalId', async () => {
  const office2 = await prisma.party.create({ data: { code: 'OFF-2', name: 'Office 2', type: 'COMPANY' } });

  await expect(
    transfers.create(
      {
        senderPartyId: ids.office,
        receiverPartyId: office2.id,
        currencyId: ids.usd,
        amount: 500,
        senderFeeAmount: 5,
        receiverFeeAmount: 0,
        receiverFullName: 'Walk-in Only Name',
      },
      ids.user,
    ),
  ).rejects.toThrow('رقم هاتف المستلم');

  const ok = await transfers.create(
    {
      senderPartyId: ids.office,
      receiverPartyId: office2.id,
      currencyId: ids.usd,
      amount: 500,
      senderFeeAmount: 5,
      receiverFeeAmount: 3,
      receiverFullName: 'Walk-in Receiver',
      receiverPhone: '+963944123456',
      receiverNationalId: '01020304050',
    },
    ids.user,
  );

  expect(ok.senderFullName).toBeNull();
  expect(ok.receiverPhone).toBe('+963944123456');
  expect(ok.receiverNationalId).toBe('01020304050');
  expect(await balance(ids.office, ids.usd)).toBe(505);
  expect(await balance(office2.id, ids.usd)).toBe(-497);
});

test('independent sender and receiver fees support opposite directions and different currencies', async () => {
  const person2 = await prisma.party.create({
    data: { code: 'PER-2', name: 'Receiver Person', type: 'INDIVIDUAL', phone: '+963955000111', nationalId: '99887766' },
  });

  await transfers.create(
    {
      senderPartyId: ids.person,
      receiverPartyId: person2.id,
      currencyId: ids.usd,
      amount: 1000,
      senderFeeAmount: 20,
      senderFeeDirection: 'BY_SYSTEM',
      receiverFeeAmount: 140_000,
      receiverFeeCurrencyId: ids.syp,
      receiverFeeDirection: 'FOR_SYSTEM',
    },
    ids.user,
  );

  // Sender takes 20 USD commission from system -> owes 980 USD
  expect(await balance(ids.person, ids.usd)).toBe(980);
  // Receiver receives 1000 USD principal, and pays 140,000 SYP fee in SYP
  expect(await balance(person2.id, ids.usd)).toBe(-1000);
  expect(await balance(person2.id, ids.syp)).toBe(140_000);
});

test('registered person linked under an office routes dhimma to the person, not the office', async () => {
  const office2 = await prisma.party.create({ data: { code: 'OFF-2', name: 'Office 2', type: 'COMPANY' } });

  await transfers.create(
    {
      senderPartyId: ids.office,
      receiverPartyId: office2.id,
      receiverPersonPartyId: ids.person,
      currencyId: ids.usd,
      amount: 300,
      senderFeeAmount: 10,
      receiverFeeAmount: 5,
      receiverFeeDirection: 'BY_SYSTEM',
    },
    ids.user,
  );

  expect(await balance(ids.office, ids.usd)).toBe(310);
  expect(await balance(office2.id, ids.usd)).toBe(0);
  expect(await balance(ids.person, ids.usd)).toBe(-305);
});