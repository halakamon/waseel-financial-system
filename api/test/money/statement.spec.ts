import { cancel, ids, ledger, payout, prisma, receipt, reset, tick, transfers, vouchers } from './world';

beforeEach(reset);
afterAll(() => prisma.$disconnect());

const statement = (from?: string) =>
  ledger.getPartyStatement(ids.office, { currencyId: ids.usd, from });

/** A transfer with a fee, a payment each way, a cancelled payment and a conversion */
async function activity() {
  const other = await prisma.party.create({ data: { code: 'OFF-2', name: 'Office 2', type: 'COMPANY' } });
  await transfers.create(
    {
      senderPartyId: ids.office, receiverPartyId: other.id, currencyId: ids.usd,
      amount: 1000, feeAmount: 10,
      senderFullName: 'Sender Name', receiverFullName: 'Receiver Name',
    },
    ids.user,
  ); // owes us 1010
  await tick();
  const middle = new Date().toISOString();
  await tick();
  const office = { partyId: ids.office, method: 'BANK_TRANSFER' as const };
  await receipt(300, office); // 710
  await payout(50, office); // 760
  const wrong = await receipt(999, office);
  await cancel(wrong.id);
  await vouchers.create(
    {
      mode: 'PARTY_CONVERSION', partyId: ids.office, fromCurrencyId: ids.usd,
      fromAmount: 60, toCurrencyId: ids.syp,
    },
    ids.user,
  ); // 700
  return middle;
}

test('the running balance adds up and matches the balances screen', async () => {
  await activity();
  const s = await statement();
  expect(s.closingBalance).toBe('700.0000');
  expect(Number(s.totalDebit) - Number(s.totalCredit)).toBe(700);
  expect(s.entries.at(-1)!.runningBalance).toBe(s.closingBalance);
  const { items } = await ledger.getBalances({ partyId: ids.office, currencyId: ids.usd });
  expect(items[0].netBalance).toBe(s.closingBalance);
});

test('a cancelled payment is not listed', async () => {
  await activity();
  const s = await statement();
  expect(s.entries.map((e) => Number(e.debit) + Number(e.credit))).not.toContain(999);
});

test('a start date carries earlier entries into the opening balance', async () => {
  const middle = await activity();
  const s = await statement(middle);
  expect(s.openingBalance).toBe('1010.0000');
  expect(s.closingBalance).toBe('700.0000');
});
