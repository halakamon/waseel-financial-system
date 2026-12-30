import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export async function lockCash(
  tx: Prisma.TransactionClient,
  currencyIds: string[],
) {
  for (const id of [...currencyIds].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cash:${id}`}))`;
  }
}

/** Call after writing an outgoing movement; throwing rolls the whole operation back. */
export async function assertCash(
  tx: Prisma.TransactionClient,
  currencyId: string,
  requested: Prisma.Decimal,
) {
  const last = await tx.cashCount.findFirst({
    where: { status: 'APPROVED' },
    orderBy: { countedAt: 'desc' },
    include: { items: { where: { currencyId } } },
  });
  const since = last ? { gt: last.countedAt } : undefined;
  const cash = { currencyId, method: 'CASH' as const, paidAt: since };
  const voucher = {
    status: 'POSTED' as const,
    affectsCashVault: true,
    createdAt: since,
  };

  const [receipts, payouts, taken, given] = await Promise.all([
    tx.payment.aggregate({
      where: { ...cash, direction: 'RECEIPT' },
      _sum: { amount: true },
    }),
    tx.payment.aggregate({
      where: { ...cash, direction: 'PAYOUT' },
      _sum: { amount: true },
    }),
    tx.exchangeVoucher.aggregate({
      where: { ...voucher, fromCurrencyId: currencyId },
      _sum: { fromAmount: true },
    }),
    tx.exchangeVoucher.aggregate({
      where: { ...voucher, toCurrencyId: currencyId },
      _sum: { toAmount: true },
    }),
  ]);

  const zero = new Prisma.Decimal(0);
  const left = (last?.items[0]?.actualAmount ?? zero)
    .plus(receipts._sum.amount ?? zero)
    .minus(payouts._sum.amount ?? zero)
    .plus(taken._sum.fromAmount ?? zero)
    .minus(given._sum.toAmount ?? zero);

  if (left.lt(0)) {
    throw new BadRequestException(
      `رصيد الصندوق لا يكفي، المتاح: ${left.plus(requested).toString()}`,
    );
  }
}
