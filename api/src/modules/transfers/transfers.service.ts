import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentDirection, Prisma, TransferStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExchangeRatesService } from '../currencies/exchange-rates.service';
import { CancelTransferDto } from './dto/cancel-transfer.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { QueryTransfersDto } from './dto/query-transfers.dto';

@Injectable()
export class TransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exchangeRatesService: ExchangeRatesService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    dto: CreateTransferDto,
    actorId: string,
    ipAddress?: string,
    syncDeviceId?: string,
  ) {
    if (dto.senderPartyId === dto.receiverPartyId) {
      throw new BadRequestException('Sender and receiver parties must be distinct');
    }

    const [sender, receiver, rateInfo] = await Promise.all([
      this.prisma.party.findUnique({ where: { id: dto.senderPartyId } }),
      this.prisma.party.findUnique({ where: { id: dto.receiverPartyId } }),
      this.exchangeRatesService.resolveRateToBase(dto.currencyId),
    ]);

    if (!sender || !sender.isActive) {
      throw new BadRequestException('Sender party not found or inactive');
    }
    if (!receiver || !receiver.isActive) {
      throw new BadRequestException('Receiver party not found or inactive');
    }

    const amount = new Prisma.Decimal(dto.amount.toString());
    const feeAmount = new Prisma.Decimal((dto.feeAmount ?? 0).toString());
    const baseEquivalentAmount = amount.div(rateInfo.rateToBase).toDecimalPlaces(4);
    const referenceNo = this.generateReferenceNo('TRF');

    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.transfer.create({
        data: {
          referenceNo,
          senderPartyId: dto.senderPartyId,
          receiverPartyId: dto.receiverPartyId,
          currencyId: dto.currencyId,
          amount,
          feeAmount,
          exchangeRateId: rateInfo.exchangeRateId,
          appliedRateToBase: rateInfo.rateToBase,
          baseEquivalentAmount,
          status: TransferStatus.PENDING,
          recordedAt: dto.recordedAt ? new Date(dto.recordedAt) : new Date(),
          notes: dto.notes?.trim() || null,
          createdById: actorId,
          syncDeviceId: syncDeviceId ?? null,
          clientMutationId: dto.clientMutationId ?? null,
        },
        include: {
          senderParty: { select: { id: true, code: true, name: true } },
          receiverParty: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
        },
      });

      await tx.transferStatusHistory.create({
        data: {
          transferId: transfer.id,
          fromStatus: null,
          toStatus: TransferStatus.PENDING,
          reason: 'Transfer created',
          changedById: actorId,
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Transfer',
          entityId: transfer.id,
          action: 'CREATE',
          afterData: {
            referenceNo: transfer.referenceNo,
            senderPartyId: transfer.senderPartyId,
            receiverPartyId: transfer.receiverPartyId,
            currencyId: transfer.currencyId,
            amount: transfer.amount.toString(),
            feeAmount: transfer.feeAmount.toString(),
            appliedRateToBase: transfer.appliedRateToBase.toString(),
            baseEquivalentAmount: transfer.baseEquivalentAmount.toString(),
          },
          ipAddress,
        },
        tx,
      );

      return transfer;
    });
  }

  async findAll(query: QueryTransfersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.TransferWhereInput = {
      ...(query.partyId
        ? { OR: [{ senderPartyId: query.partyId }, { receiverPartyId: query.partyId }] }
        : {}),
      ...(query.senderPartyId ? { senderPartyId: query.senderPartyId } : {}),
      ...(query.receiverPartyId ? { receiverPartyId: query.receiverPartyId } : {}),
      ...(query.currencyId ? { currencyId: query.currencyId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search?.trim()
        ? { referenceNo: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
      ...(query.from || query.to
        ? {
            recordedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.transfer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { recordedAt: 'desc' },
        include: {
          senderParty: { select: { id: true, code: true, name: true } },
          receiverParty: { select: { id: true, code: true, name: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.transfer.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const transfer = await this.prisma.transfer.findUnique({
      where: { id },
      include: {
        senderParty: { select: { id: true, code: true, name: true, type: true } },
        receiverParty: { select: { id: true, code: true, name: true, type: true } },
        currency: { select: { id: true, code: true, name: true, symbol: true } },
        exchangeRate: true,
        createdBy: { select: { id: true, fullName: true, email: true } },
        statusHistory: {
          orderBy: { changedAt: 'asc' },
          include: { changedBy: { select: { id: true, fullName: true } } },
        },
        paymentAllocations: {
          include: {
            payment: {
              select: { id: true, referenceNo: true, direction: true, method: true, paidAt: true },
            },
          },
        },
      },
    });

    if (!transfer) {
      throw new NotFoundException('Transfer not found');
    }

    let totalReceivedFromSender = new Prisma.Decimal(0);
    let totalPaidToReceiver = new Prisma.Decimal(0);

    for (const alloc of transfer.paymentAllocations) {
      if (alloc.payment.direction === PaymentDirection.RECEIPT) {
        totalReceivedFromSender = totalReceivedFromSender.plus(alloc.allocatedAmount);
      } else {
        totalPaidToReceiver = totalPaidToReceiver.plus(alloc.allocatedAmount);
      }
    }

    const senderTotalDue = transfer.amount.plus(transfer.feeAmount);

    return {
      ...transfer,
      allocationSummary: {
        senderTotalDue: senderTotalDue.toFixed(4),
        receivedFromSender: totalReceivedFromSender.toFixed(4),
        remainingFromSender: senderTotalDue.minus(totalReceivedFromSender).toFixed(4),
        receiverTotalDue: transfer.amount.toFixed(4),
        paidToReceiver: totalPaidToReceiver.toFixed(4),
        remainingToReceiver: transfer.amount.minus(totalPaidToReceiver).toFixed(4),
      },
    };
  }

  async cancel(id: string, dto: CancelTransferDto, actorId: string, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: TransferStatus }>>`
        SELECT id, status FROM transfers WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Transfer not found');
      }

      const currentStatus = locked[0].status;
      if (currentStatus === TransferStatus.CANCELLED) {
        throw new BadRequestException('Transfer is already cancelled');
      }
      if (currentStatus !== TransferStatus.PENDING) {
        throw new BadRequestException(
          `Only PENDING transfers can be cancelled (current status: ${currentStatus})`,
        );
      }

      const [allocationCount, activeSettlementItemCount] = await Promise.all([
        tx.paymentAllocation.count({ where: { transferId: id } }),
        tx.settlementItem.count({
          where: { transferId: id, settlement: { status: { not: 'VOIDED' } } },
        }),
      ]);

      if (allocationCount > 0) {
        throw new BadRequestException('Cannot cancel a transfer that has payment allocations');
      }
      if (activeSettlementItemCount > 0) {
        throw new BadRequestException('Cannot cancel a transfer linked to an active settlement');
      }

      const updated = await tx.transfer.update({
        where: { id },
        data: { status: TransferStatus.CANCELLED },
      });

      await tx.transferStatusHistory.create({
        data: {
          transferId: id,
          fromStatus: currentStatus,
          toStatus: TransferStatus.CANCELLED,
          reason: dto.reason.trim(),
          changedById: actorId,
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Transfer',
          entityId: id,
          action: 'CANCEL',
          beforeData: { status: currentStatus },
          afterData: { status: TransferStatus.CANCELLED, reason: dto.reason.trim() },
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