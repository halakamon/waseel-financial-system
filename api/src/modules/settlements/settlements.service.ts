import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SettlementStatus, TransferStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { QuerySettlementsDto } from './dto/query-settlements.dto';
import { VoidSettlementDto } from './dto/void-settlement.dto';

interface LockedTransferRow {
  id: string;
  reference_no: string;
  sender_party_id: string;
  receiver_party_id: string;
  currency_id: string;
  amount: string;
  fee_amount: string;
  status: TransferStatus;
}

interface LockedPaymentRow {
  id: string;
  reference_no: string;
  party_id: string;
  currency_id: string;
  amount: string;
}

@Injectable()
export class SettlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    dto: CreateSettlementDto,
    actorId: string,
    ipAddress?: string,
    syncDeviceId?: string,
  ) {
    const [party, currency] = await Promise.all([
      this.prisma.party.findUnique({ where: { id: dto.partyId } }),
      this.prisma.currency.findUnique({ where: { id: dto.currencyId } }),
    ]);

    if (!party || !party.isActive) {
      throw new BadRequestException('Party not found or inactive');
    }
    if (!currency || !currency.isActive) {
      throw new BadRequestException('Currency not found or inactive');
    }

    const transferIds = new Set<string>();
    const paymentIds = new Set<string>();
    let totalAmount = new Prisma.Decimal(0);

    for (const item of dto.items) {
      const hasTransfer = Boolean(item.transferId);
      const hasPayment = Boolean(item.paymentId);
      if (hasTransfer === hasPayment) {
        throw new BadRequestException(
          'Each settlement item must reference strictly one of transferId or paymentId',
        );
      }

      if (item.transferId) {
        if (transferIds.has(item.transferId)) {
          throw new BadRequestException(`Duplicate transferId in settlement: ${item.transferId}`);
        }
        transferIds.add(item.transferId);
      }
      if (item.paymentId) {
        if (paymentIds.has(item.paymentId)) {
          throw new BadRequestException(`Duplicate paymentId in settlement: ${item.paymentId}`);
        }
        paymentIds.add(item.paymentId);
      }

      totalAmount = totalAmount.plus(new Prisma.Decimal(item.settledAmount.toString()));
    }

    const referenceNo = this.generateReferenceNo('STL');

    return this.prisma.$transaction(async (tx) => {
      const transferMap = new Map<string, LockedTransferRow>();
      const paymentMap = new Map<string, LockedPaymentRow>();

      // Lock referenced transfers in deterministic UUID order
      if (transferIds.size > 0) {
        const sortedTransferIds = Array.from(transferIds).sort();
        const rows = await tx.$queryRaw<LockedTransferRow[]>`
          SELECT id, reference_no, sender_party_id, receiver_party_id,
                 currency_id, amount::text, fee_amount::text, status
          FROM transfers
          WHERE id = ANY(${sortedTransferIds}::uuid[])
          ORDER BY id ASC
          FOR UPDATE
        `;

        if (rows.length !== sortedTransferIds.length) {
          throw new BadRequestException('One or more referenced transfers were not found');
        }
        for (const row of rows) {
          transferMap.set(row.id, row);
        }
      }

      // Lock referenced payments in deterministic UUID order
      if (paymentIds.size > 0) {
        const sortedPaymentIds = Array.from(paymentIds).sort();
        const rows = await tx.$queryRaw<LockedPaymentRow[]>`
          SELECT id, reference_no, party_id, currency_id, amount::text
          FROM payments
          WHERE id = ANY(${sortedPaymentIds}::uuid[])
          ORDER BY id ASC
          FOR UPDATE
        `;

        if (rows.length !== sortedPaymentIds.length) {
          throw new BadRequestException('One or more referenced payments were not found');
        }
        for (const row of rows) {
          paymentMap.set(row.id, row);
        }
      }

      // Validate ownership, currency, status, and remaining settleable cap
      for (const item of dto.items) {
        const settledAmount = new Prisma.Decimal(item.settledAmount.toString());

        if (item.transferId) {
          const transfer = transferMap.get(item.transferId)!;
          if (transfer.status === TransferStatus.CANCELLED) {
            throw new BadRequestException(`Transfer ${transfer.reference_no} is cancelled`);
          }
          if (transfer.currency_id !== dto.currencyId) {
            throw new BadRequestException(
              `Transfer ${transfer.reference_no} currency does not match settlement currency`,
            );
          }

          const isSender = transfer.sender_party_id === dto.partyId;
          const isReceiver = transfer.receiver_party_id === dto.partyId;
          if (!isSender && !isReceiver) {
            throw new BadRequestException(
              `Transfer ${transfer.reference_no} does not belong to the settlement party`,
            );
          }

          const existingSum = await tx.settlementItem.aggregate({
            where: {
              transferId: transfer.id,
              settlement: { partyId: dto.partyId, status: { not: SettlementStatus.VOIDED } },
            },
            _sum: { settledAmount: true },
          });

          const alreadySettled = existingSum._sum.settledAmount ?? new Prisma.Decimal(0);
          const cap = isSender
            ? new Prisma.Decimal(transfer.amount).plus(new Prisma.Decimal(transfer.fee_amount))
            : new Prisma.Decimal(transfer.amount);

          if (alreadySettled.plus(settledAmount).gt(cap)) {
            throw new BadRequestException(
              `Settled amount for transfer ${transfer.reference_no} exceeds remaining settleable amount (${cap.minus(alreadySettled).toFixed(4)})`,
            );
          }
        } else if (item.paymentId) {
          const payment = paymentMap.get(item.paymentId)!;
          if (payment.currency_id !== dto.currencyId) {
            throw new BadRequestException(
              `Payment ${payment.reference_no} currency does not match settlement currency`,
            );
          }
          if (payment.party_id !== dto.partyId) {
            throw new BadRequestException(
              `Payment ${payment.reference_no} does not belong to the settlement party`,
            );
          }

          const existingSum = await tx.settlementItem.aggregate({
            where: {
              paymentId: payment.id,
              settlement: { status: { not: SettlementStatus.VOIDED } },
            },
            _sum: { settledAmount: true },
          });

          const alreadySettled = existingSum._sum.settledAmount ?? new Prisma.Decimal(0);
          const cap = new Prisma.Decimal(payment.amount);

          if (alreadySettled.plus(settledAmount).gt(cap)) {
            throw new BadRequestException(
              `Settled amount for payment ${payment.reference_no} exceeds remaining settleable amount (${cap.minus(alreadySettled).toFixed(4)})`,
            );
          }
        }
      }

      const settlement = await tx.settlement.create({
        data: {
          referenceNo,
          partyId: dto.partyId,
          currencyId: dto.currencyId,
          totalAmount,
          status: SettlementStatus.POSTED,
          settledAt: dto.settledAt ? new Date(dto.settledAt) : new Date(),
          notes: dto.notes?.trim() || null,
          createdById: actorId,
          syncDeviceId: syncDeviceId ?? null,
          clientMutationId: dto.clientMutationId ?? null,
          items: {
            create: dto.items.map((item) => ({
              transferId: item.transferId ?? null,
              paymentId: item.paymentId ?? null,
              settledAmount: new Prisma.Decimal(item.settledAmount.toString()),
            })),
          },
        },
        include: {
          party: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          items: {
            include: {
              transfer: { select: { id: true, referenceNo: true, amount: true, status: true } },
              payment: { select: { id: true, referenceNo: true, amount: true, direction: true } },
            },
          },
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Settlement',
          entityId: settlement.id,
          action: 'CREATE',
          afterData: {
            referenceNo: settlement.referenceNo,
            partyId: settlement.partyId,
            currencyId: settlement.currencyId,
            totalAmount: settlement.totalAmount.toString(),
            itemCount: dto.items.length,
          },
          ipAddress,
        },
        tx,
      );

      return settlement;
    });
  }

  async findAll(query: QuerySettlementsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.SettlementWhereInput = {
      ...(query.partyId ? { partyId: query.partyId } : {}),
      ...(query.currencyId ? { currencyId: query.currencyId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search?.trim()
        ? { referenceNo: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
      ...(query.from || query.to
        ? {
            settledAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.settlement.findMany({
        where,
        skip,
        take: limit,
        orderBy: { settledAt: 'desc' },
        include: {
          party: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          createdBy: { select: { id: true, fullName: true } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.settlement.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const settlement = await this.prisma.settlement.findUnique({
      where: { id },
      include: {
        party: { select: { id: true, code: true, name: true, type: true } },
        currency: { select: { id: true, code: true, name: true, symbol: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        items: {
          include: {
            transfer: {
              select: { id: true, referenceNo: true, amount: true, feeAmount: true, status: true },
            },
            payment: {
              select: { id: true, referenceNo: true, amount: true, direction: true, method: true },
            },
          },
        },
      },
    });

    if (!settlement) {
      throw new NotFoundException('Settlement not found');
    }

    return settlement;
  }

  async voidSettlement(id: string, dto: VoidSettlementDto, actorId: string, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: SettlementStatus }>>`
        SELECT id, status FROM settlements WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Settlement not found');
      }

      const currentStatus = locked[0].status;
      if (currentStatus === SettlementStatus.VOIDED) {
        throw new BadRequestException('Settlement is already voided');
      }

      const updated = await tx.settlement.update({
        where: { id },
        data: { status: SettlementStatus.VOIDED },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Settlement',
          entityId: id,
          action: 'VOID',
          beforeData: { status: currentStatus },
          afterData: { status: SettlementStatus.VOIDED, reason: dto.reason.trim() },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  private generateReferenceNo(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${suffix}`;
  }
}