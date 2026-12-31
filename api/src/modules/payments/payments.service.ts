import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaymentDirection,
  PaymentMethod,
  Prisma,
  SettlementStatus,
  TransferStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExchangeRatesService } from '../currencies/exchange-rates.service';
import { CancelPaymentDto } from './dto/cancel-payment.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { QueryPaymentsDto } from './dto/query-payments.dto';
import { assertCash, lockCash } from '../../common/cash-guard';

interface LockedTransferRow {
  id: string;
  reference_no: string;
  sender_party_id: string;
  receiver_party_id: string;
  currency_id: string;
  receiver_currency_id: string;
  receiver_amount: string;
  sender_fee_currency_id: string;
  sender_fee_direction: string;
  sender_fee_amount: string;
  receiver_fee_currency_id: string;
  receiver_fee_direction: string;
  receiver_fee_amount: string;
  amount: string;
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

    const isCash = (dto.method ?? PaymentMethod.CASH) === PaymentMethod.CASH;
    const now = new Date();
    let paidAt = dto.paidAt ? new Date(dto.paidAt) : now;
    if (isCash && paidAt > now) {
      // Tolerate a device clock that runs slightly ahead; a later date would be counted twice after a جرد
      if (paidAt.getTime() - now.getTime() > 5 * 60_000) {
        throw new BadRequestException('لا يمكن تسجيل حركة نقدية بتاريخ مستقبلي');
      }
      paidAt = now;
    }

    return this.prisma.$transaction(async (tx) => {
      // The drawer ignores anything dated before the last count, so a backdated cash entry would skip the guard.
      // Offline entries are accepted: that cash had already moved when the count was taken.
      if (isCash && dto.paidAt && !syncDeviceId) {
        const lastCount = await tx.cashCount.findFirst({
          where: { status: { not: 'VOIDED' } },
          orderBy: { countedAt: 'desc' },
        });
        if (lastCount && paidAt <= lastCount.countedAt) {
          throw new BadRequestException(
            `لا يمكن تسجيل حركة نقدية بتاريخ يسبق آخر جرد (${lastCount.referenceNo})`,
          );
        }
      }

      const payment = await tx.payment.create({
        data: {
          referenceNo,
          partyId: dto.partyId,
          currencyId: dto.currencyId,
          direction: dto.direction,
          method: dto.method ?? PaymentMethod.CASH,
          amount: paymentAmount,
          appliedRateToBase: rateInfo.rateToBase,
          paidAt,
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
                 currency_id, receiver_currency_id, receiver_amount::text, sender_fee_currency_id, sender_fee_direction::text, sender_fee_amount::text, receiver_fee_currency_id, receiver_fee_direction::text, receiver_fee_amount::text, amount::text, status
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
          const expectedCurrencyId =
            dto.direction === PaymentDirection.RECEIPT
              ? transfer.currency_id
              : transfer.receiver_currency_id;
          if (expectedCurrencyId !== dto.currencyId) {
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
              payment: { direction: dto.direction, cancelledAt: null },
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
          const senderPrincipalDec = new Prisma.Decimal(transfer.amount);
          const receiverPrincipalDec = new Prisma.Decimal(transfer.receiver_amount);
          const senderFeeDec = new Prisma.Decimal(transfer.sender_fee_amount);
          const receiverFeeDec = new Prisma.Decimal(transfer.receiver_fee_amount);
          const maxCap =
            dto.direction === PaymentDirection.RECEIPT
              ? transfer.sender_fee_currency_id === transfer.currency_id && senderFeeDec.gt(0)
                ? transfer.sender_fee_direction === 'FOR_SYSTEM'
                  ? senderPrincipalDec.plus(senderFeeDec)
                  : Prisma.Decimal.max(new Prisma.Decimal(0), senderPrincipalDec.minus(senderFeeDec))
                : senderPrincipalDec
              : transfer.receiver_fee_currency_id === transfer.receiver_currency_id && receiverFeeDec.gt(0)
                ? transfer.receiver_fee_direction === 'BY_SYSTEM'
                  ? receiverPrincipalDec.plus(receiverFeeDec)
                  : Prisma.Decimal.max(new Prisma.Decimal(0), receiverPrincipalDec.minus(receiverFeeDec))
                : receiverPrincipalDec;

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

  async cancel(
    id: string,
    dto: CancelPaymentDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const reason = dto.reason.trim();
    if (reason.length < 3) {
      throw new BadRequestException('سبب الإلغاء مطلوب');
    }

    // Allocations never change after creation, so they are safe to read before locking
    const existing = await this.prisma.payment.findUnique({
      where: { id },
      include: { allocations: true },
    });
    if (!existing) {
      throw new NotFoundException('Payment not found');
    }

    const takesCashOut =
      existing.direction === PaymentDirection.RECEIPT &&
      existing.method === PaymentMethod.CASH;
    const transferIds = existing.allocations.map((a) => a.transferId).sort();

    return this.prisma.$transaction(async (tx) => {
      // Same lock order as create(): drawer, then transfers, then the payment
      if (takesCashOut) await lockCash(tx, [existing.currencyId]);
      if (transferIds.length > 0) {
        await tx.$queryRaw`
          SELECT id FROM transfers
          WHERE id = ANY(${transferIds}::uuid[])
          ORDER BY id ASC
          FOR UPDATE
        `;
      }
      const locked = await tx.$queryRaw<{ cancelled_at: Date | null }[]>`
        SELECT cancelled_at FROM payments WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (locked[0]?.cancelled_at) {
        throw new BadRequestException('السند ملغى مسبقاً');
      }

      const settled = await tx.settlementItem.findFirst({
        where: {
          paymentId: id,
          settlement: {
            status: {
              notIn: [SettlementStatus.REJECTED, SettlementStatus.VOIDED],
            },
          },
        },
        include: { settlement: { select: { referenceNo: true } } },
      });
      if (settled) {
        throw new BadRequestException(
          `السند مرتبط بالتسوية ${settled.settlement.referenceNo}، ألغِ التسوية أولاً`,
        );
      }

      await tx.payment.update({
        where: { id },
        data: {
          cancelledAt: new Date(),
          cancelledById: actorId,
          cancelReason: reason,
        },
      });

      // Cancelling a receipt hands cash back, so the drawer must cover it
      if (takesCashOut) {
        await assertCash(tx, existing.currencyId, existing.amount);
      }

      if (existing.direction === PaymentDirection.PAYOUT) {
        for (const transferId of transferIds) {
          await this.recalculateTransferStatus(
            tx,
            transferId,
            `إلغاء سند الدفع ${existing.referenceNo}`,
            actorId,
          );
        }
      }

      await this.auditService.record(
        {
          actorId,
          entityType: 'Payment',
          entityId: id,
          action: 'CANCEL',
          beforeData: {
            referenceNo: existing.referenceNo,
            direction: existing.direction,
            method: existing.method,
            amount: existing.amount.toString(),
          },
          afterData: { cancelled: true, reason },
          ipAddress,
        },
        tx,
      );

      return tx.payment.findUniqueOrThrow({
        where: { id },
        include: {
          party: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          cancelledBy: { select: { id: true, fullName: true } },
        },
      });
    });
  }

  private async recalculateTransferStatus(
    tx: Prisma.TransactionClient,
    transferId: string,
    reason: string,
    actorId: string,
  ) {
    const transfer = await tx.transfer.findUniqueOrThrow({
      where: { id: transferId },
    });
    if (transfer.status === TransferStatus.CANCELLED) return;

    const [payouts, custody] = await Promise.all([
      tx.paymentAllocation.aggregate({
        where: {
          transferId,
          payment: { direction: PaymentDirection.PAYOUT, cancelledAt: null },
        },
        _sum: { allocatedAmount: true },
      }),
      tx.accountEntry.aggregate({
        where: { transferId, entryType: 'CUSTODY_DEPOSIT', status: 'POSTED' },
        _sum: { amount: true },
      }),
    ]);
    const zero = new Prisma.Decimal(0);
    const covered = (payouts._sum.allocatedAmount ?? zero).plus(
      custody._sum.amount ?? zero,
    );

    const sameCurrencyFee =
      transfer.receiverFeeCurrencyId === transfer.receiverCurrencyId &&
      transfer.receiverFeeAmount.gt(0);
    const receiverDue = !sameCurrencyFee
      ? transfer.receiverAmount
      : transfer.receiverFeeDirection === 'BY_SYSTEM'
        ? transfer.receiverAmount.plus(transfer.receiverFeeAmount)
        : Prisma.Decimal.max(zero, transfer.receiverAmount.minus(transfer.receiverFeeAmount));

    const nextStatus = covered.lte(0)
      ? TransferStatus.PENDING
      : covered.gte(receiverDue)
        ? TransferStatus.PAID
        : TransferStatus.PARTIALLY_PAID;
    if (nextStatus === transfer.status) return;

    await tx.transfer.update({
      where: { id: transferId },
      data: { status: nextStatus },
    });
    await tx.transferStatusHistory.create({
      data: {
        transferId,
        fromStatus: transfer.status,
        toStatus: nextStatus,
        reason,
        changedById: actorId,
      },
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
          cancelledBy: { select: { id: true, fullName: true } },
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
        cancelledBy: { select: { id: true, fullName: true } },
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
