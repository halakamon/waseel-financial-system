import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaymentDirection,
  PaymentMethod,
  Prisma,
  TransferStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExchangeRatesService } from '../currencies/exchange-rates.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { QueryPaymentsDto } from './dto/query-payments.dto';
import { assertCash, lockCash } from '../../common/cash-guard';

interface LockedTransferRow {
  id: string;
  reference_no: string;
  sender_party_id: string;
  receiver_party_id: string;
  currency_id: string;
  fee_currency_id: string;
  fee_direction: string;
  fee_party_side: string;
  amount: string;
  fee_amount: string;
  status: TransferStatus;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exchangeRatesService: ExchangeRatesService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    dto: CreatePaymentDto,
    actorId: string,
    ipAddress?: string,
    syncDeviceId?: string,
  ) {
    const [party, rateInfo] = await Promise.all([
      this.prisma.party.findUnique({ where: { id: dto.partyId } }),
      this.exchangeRatesService.resolveRateToBase(dto.currencyId),
    ]);

    if (!party || !party.isActive) {
      throw new BadRequestException('Party not found or inactive');
    }

    const paymentAmount = new Prisma.Decimal(dto.amount.toString());
    const allocations = dto.allocations ?? [];

    // Validate no duplicate transferIds and sum <= payment amount
    const seenTransferIds = new Set<string>();
    let allocatedSum = new Prisma.Decimal(0);
    for (const item of allocations) {
      if (seenTransferIds.has(item.transferId)) {
        throw new BadRequestException(
          `Duplicate transferId in allocations: ${item.transferId}`,
        );
      }
      seenTransferIds.add(item.transferId);
      allocatedSum = allocatedSum.plus(
        new Prisma.Decimal(item.allocatedAmount.toString()),
      );
    }

    if (allocatedSum.gt(paymentAmount)) {
      throw new BadRequestException(
        `Total allocated amount (${allocatedSum.toFixed(4)}) exceeds payment amount (${paymentAmount.toFixed(4)})`,
      );
    }

    const referenceNo = this.generateReferenceNo(
      dto.direction === PaymentDirection.RECEIPT ? 'RCP' : 'PAY',
    );

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          referenceNo,
          partyId: dto.partyId,
          currencyId: dto.currencyId,
          direction: dto.direction,
          method: dto.method ?? PaymentMethod.CASH,
          amount: paymentAmount,
          appliedRateToBase: rateInfo.rateToBase,
          paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
          notes: dto.notes?.trim() || null,
          createdById: actorId,
          syncDeviceId: syncDeviceId ?? null,
          clientMutationId: dto.clientMutationId ?? null,
        },
      });

      if (
        payment.direction === PaymentDirection.PAYOUT &&
        payment.method === PaymentMethod.CASH
      ) {
        await lockCash(tx, [payment.currencyId]);
        await assertCash(tx, payment.currencyId, payment.amount);
      }

      if (allocations.length > 0) {
        // Lock all referenced transfers in deterministic UUID order to prevent deadlocks
        const sortedIds = Array.from(seenTransferIds).sort();
        const lockedRows = await tx.$queryRaw<LockedTransferRow[]>`
          SELECT id, reference_no,
                 CASE WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL THEN sender_person_party_id ELSE sender_party_id END AS sender_party_id,
                 CASE WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL THEN receiver_person_party_id ELSE receiver_party_id END AS receiver_party_id,
                 currency_id, fee_currency_id, fee_direction::text, fee_party_side::text, amount::text, fee_amount::text, status
          FROM transfers
          WHERE id = ANY(${sortedIds}::uuid[])
          ORDER BY id ASC
          FOR UPDATE
        `;

        if (lockedRows.length !== sortedIds.length) {
          throw new BadRequestException(
            'One or more referenced transfers were not found',
          );
        }

        const transferMap = new Map(lockedRows.map((row) => [row.id, row]));

        for (const item of allocations) {
          const transfer = transferMap.get(item.transferId)!;
          if (transfer.status === TransferStatus.CANCELLED) {
            throw new BadRequestException(
              `Transfer ${transfer.reference_no} is cancelled`,
            );
          }
          if (transfer.currency_id !== dto.currencyId) {
            throw new BadRequestException(
              `Transfer ${transfer.reference_no} currency does not match payment currency`,
            );
          }

          const allocAmount = new Prisma.Decimal(
            item.allocatedAmount.toString(),
          );

          if (dto.direction === PaymentDirection.RECEIPT) {
            if (transfer.sender_party_id !== dto.partyId) {
              throw new BadRequestException(
                `RECEIPT allocation requires party to be sender of transfer ${transfer.reference_no}`,
              );
            }
          } else {
            if (transfer.receiver_party_id !== dto.partyId) {
              throw new BadRequestException(
                `PAYOUT allocation requires party to be receiver of transfer ${transfer.reference_no}`,
              );
            }
            if (transfer.status === TransferStatus.PAID) {
              throw new BadRequestException(
                `Transfer ${transfer.reference_no} is already PAID`,
              );
            }
          }

          // Sum existing allocations for the same payment direction
          const existingSumResult = await tx.paymentAllocation.aggregate({
            where: {
              transferId: transfer.id,
              payment: { direction: dto.direction },
            },
            _sum: { allocatedAmount: true },
          });

          let alreadyAllocated =
            existingSumResult._sum.allocatedAmount ?? new Prisma.Decimal(0);
          if (dto.direction === PaymentDirection.PAYOUT) {
            const custodySum = await tx.accountEntry.aggregate({
              where: {
                transferId: transfer.id,
                entryType: 'CUSTODY_DEPOSIT',
                status: 'POSTED',
              },
              _sum: { amount: true },
            });
            alreadyAllocated = alreadyAllocated.plus(
              custodySum._sum.amount ?? new Prisma.Decimal(0),
            );
          }
          const principalDec = new Prisma.Decimal(transfer.amount);
          const feeDec = new Prisma.Decimal(transfer.fee_amount);
          const sameFeeCurrency =
            transfer.fee_currency_id === transfer.currency_id && feeDec.gt(0);
          const maxCap =
            dto.direction === PaymentDirection.RECEIPT
              ? sameFeeCurrency && transfer.fee_party_side === 'SENDER'
                ? transfer.fee_direction === 'FOR_SYSTEM'
                  ? principalDec.plus(feeDec)
                  : Prisma.Decimal.max(
                      new Prisma.Decimal(0),
                      principalDec.minus(feeDec),
                    )
                : principalDec
              : sameFeeCurrency && transfer.fee_party_side === 'RECEIVER'
                ? transfer.fee_direction === 'BY_SYSTEM'
                  ? principalDec.plus(feeDec)
                  : Prisma.Decimal.max(
                      new Prisma.Decimal(0),
                      principalDec.minus(feeDec),
                    )
                : principalDec;

          const newTotal = alreadyAllocated.plus(allocAmount);
          if (newTotal.gt(maxCap)) {
            const remaining = maxCap.minus(alreadyAllocated);
            throw new BadRequestException(
              `Allocation for transfer ${transfer.reference_no} exceeds remaining amount (${remaining.toFixed(4)})`,
            );
          }

          await tx.paymentAllocation.create({
            data: {
              paymentId: payment.id,
              transferId: transfer.id,
              allocatedAmount: allocAmount,
            },
          });

          // Payout allocations drive transfer delivery status (PENDING -> PARTIALLY_PAID -> PAID)
          if (dto.direction === PaymentDirection.PAYOUT) {
            const nextStatus = newTotal.gte(maxCap)
              ? TransferStatus.PAID
              : TransferStatus.PARTIALLY_PAID;

            if (nextStatus !== transfer.status) {
              await tx.transfer.update({
                where: { id: transfer.id },
                data: { status: nextStatus },
              });

              await tx.transferStatusHistory.create({
                data: {
                  transferId: transfer.id,
                  fromStatus: transfer.status,
                  toStatus: nextStatus,
                  reason: `Payout ${payment.referenceNo} (${allocAmount.toFixed(4)})`,
                  changedById: actorId,
                },
              });
            }
          }
        }
      }

      const fullPayment = await tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: {
          party: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          allocations: {
            include: {
              transfer: {
                select: {
                  id: true,
                  referenceNo: true,
                  senderFullName: true,
                  receiverFullName: true,
                  status: true,
                },
              },
            },
          },
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Payment',
          entityId: payment.id,
          action: 'CREATE',
          afterData: {
            referenceNo: payment.referenceNo,
            partyId: payment.partyId,
            currencyId: payment.currencyId,
            direction: payment.direction,
            method: payment.method,
            amount: payment.amount.toString(),
            allocationCount: allocations.length,
          },
          ipAddress,
        },
        tx,
      );

      return fullPayment;
    });
  }

  async findAll(query: QueryPaymentsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {
      ...(query.partyId ? { partyId: query.partyId } : {}),
      ...(query.currencyId ? { currencyId: query.currencyId } : {}),
      ...(query.direction ? { direction: query.direction } : {}),
      ...(query.method ? { method: query.method } : {}),
      ...(query.search?.trim()
        ? {
            referenceNo: { contains: query.search.trim(), mode: 'insensitive' },
          }
        : {}),
      ...(query.from || query.to
        ? {
            paidAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { paidAt: 'desc' },
        include: {
          party: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          createdBy: { select: { id: true, fullName: true } },
          _count: { select: { allocations: true } },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        party: { select: { id: true, code: true, name: true, type: true } },
        currency: {
          select: { id: true, code: true, name: true, symbol: true },
        },
        createdBy: { select: { id: true, fullName: true, email: true } },
        allocations: {
          include: {
            transfer: {
              select: {
                id: true,
                referenceNo: true,
                senderFullName: true,
                receiverFullName: true,
                amount: true,
                feeAmount: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }

  private generateReferenceNo(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${suffix}`;
  }
}
