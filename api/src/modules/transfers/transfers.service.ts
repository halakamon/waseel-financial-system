import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentDirection, Prisma, SettlementStatus, TransferStatus, AccountEntryStatus, AccountEntryType, FeeDirection, FeePartySide, SettlementMode } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExchangeRatesService } from '../currencies/exchange-rates.service';
import { CancelTransferDto } from './dto/cancel-transfer.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { QueryTransfersDto } from './dto/query-transfers.dto';

export interface TransferSettlementSummary {
  isSettled: boolean;
  settlementState: 'UNSETTLED' | 'PARTIALLY_SETTLED' | 'SETTLED';
  senderTotalDue: string;
  senderSettled: string;
  senderPending: string;
  senderRemainingToSettle: string;
  receiverTotalDue: string;
  receiverSettled: string;
  receiverPending: string;
  receiverRemainingToSettle: string;
}

interface TransferSettlementAggRow {
  transfer_id: string;
  party_id: string;
  status: string;
  sum_amount: string;
}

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

    const senderFullName = dto.senderFullName?.trim() ?? '';
    const receiverFullName = dto.receiverFullName?.trim() ?? '';
    if (senderFullName.length < 2) {
      throw new BadRequestException('Sender full name is required (at least 2 characters)');
    }
    if (receiverFullName.length < 2) {
      throw new BadRequestException('Receiver full name is required (at least 2 characters)');
    }

    const senderSettlementMode = dto.senderSettlementMode ?? SettlementMode.CASH;
    const receiverSettlementMode = dto.receiverSettlementMode ?? SettlementMode.CASH;

    if (senderSettlementMode === SettlementMode.ACCOUNT && !dto.senderPersonPartyId) {
      throw new BadRequestException('Sender person account is required when sender settlement mode is ACCOUNT');
    }
    if (receiverSettlementMode === SettlementMode.ACCOUNT && !dto.receiverPersonPartyId) {
      throw new BadRequestException('Receiver person account is required when receiver settlement mode is ACCOUNT');
    }
    if (
      senderSettlementMode === SettlementMode.ACCOUNT &&
      receiverSettlementMode === SettlementMode.ACCOUNT &&
      dto.senderPersonPartyId === dto.receiverPersonPartyId
    ) {
      throw new BadRequestException('Sender and receiver person accounts must be distinct');
    }

    const [sender, receiver, senderPerson, receiverPerson, rateInfo] = await Promise.all([
      this.prisma.party.findUnique({ where: { id: dto.senderPartyId } }),
      this.prisma.party.findUnique({ where: { id: dto.receiverPartyId } }),
      dto.senderPersonPartyId
        ? this.prisma.party.findUnique({ where: { id: dto.senderPersonPartyId } })
        : Promise.resolve(null),
      dto.receiverPersonPartyId
        ? this.prisma.party.findUnique({ where: { id: dto.receiverPersonPartyId } })
        : Promise.resolve(null),
      this.exchangeRatesService.resolveRateToBase(dto.currencyId),
    ]);

    if (!sender || !sender.isActive) {
      throw new BadRequestException('Sender party not found or inactive');
    }
    if (!receiver || !receiver.isActive) {
      throw new BadRequestException('Receiver party not found or inactive');
    }
    if (dto.senderPersonPartyId && (!senderPerson || !senderPerson.isActive)) {
      throw new BadRequestException('Sender person party not found or inactive');
    }
    if (dto.receiverPersonPartyId && (!receiverPerson || !receiverPerson.isActive)) {
      throw new BadRequestException('Receiver person party not found or inactive');
    }

    const amount = new Prisma.Decimal(dto.amount.toString());
    const feeAmount = new Prisma.Decimal((dto.feeAmount ?? 0).toString());
    const feeCurrencyId = dto.feeCurrencyId ?? dto.currencyId;
    const feeDirection = dto.feeDirection ?? FeeDirection.FOR_SYSTEM;
    const feePartySide = dto.feePartySide ?? FeePartySide.SENDER;

    const feeRateInfo =
      feeCurrencyId === dto.currencyId
        ? rateInfo
        : await this.exchangeRatesService.resolveRateToBase(feeCurrencyId);

    const isSameCurrencyDeduction =
      feeCurrencyId === dto.currencyId &&
      ((feeDirection === FeeDirection.FOR_SYSTEM && feePartySide === FeePartySide.RECEIVER) ||
        (feeDirection === FeeDirection.BY_SYSTEM && feePartySide === FeePartySide.SENDER));

    if (isSameCurrencyDeduction && feeAmount.gt(amount)) {
      throw new BadRequestException('Same-currency deducted fee cannot exceed the transfer amount');
    }

    const baseEquivalentAmount = amount.div(rateInfo.rateToBase).toDecimalPlaces(4);
    const feeBaseEquivalentAmount = feeAmount.gt(0)
      ? feeAmount.div(feeRateInfo.rateToBase).toDecimalPlaces(4)
      : new Prisma.Decimal(0);
    const referenceNo = this.generateReferenceNo('TRF');

    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.transfer.create({
        data: {
          referenceNo,
          senderPartyId: dto.senderPartyId,
          receiverPartyId: dto.receiverPartyId,
          senderPersonPartyId: dto.senderPersonPartyId ?? null,
          receiverPersonPartyId: dto.receiverPersonPartyId ?? null,
          senderSettlementMode,
          receiverSettlementMode,
          senderFullName,
          receiverFullName,
          currencyId: dto.currencyId,
          amount,
          feeAmount,
          feeCurrencyId,
          feeDirection,
          feePartySide,
          feeAppliedRateToBase: feeRateInfo.rateToBase,
          feeBaseEquivalentAmount,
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
          senderPersonParty: { select: { id: true, code: true, name: true, type: true } },
          receiverPersonParty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          feeCurrency: { select: { id: true, code: true, symbol: true } },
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
            senderFullName: transfer.senderFullName,
            receiverFullName: transfer.receiverFullName,
            currencyId: transfer.currencyId,
            amount: transfer.amount.toString(),
            feeAmount: transfer.feeAmount.toString(),
            feeCurrencyId: transfer.feeCurrencyId,
            feeDirection: transfer.feeDirection,
            feePartySide: transfer.feePartySide,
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

    let settledFilter: Prisma.StringFilter | undefined;
    if (query.isSettled !== undefined) {
      const settledIds = await this.getFullySettledTransferIds();
      if (query.isSettled) {
        if (settledIds.length === 0) {
          return { items: [], meta: { total: 0, page, limit, totalPages: 0 } };
        }
        settledFilter = { in: settledIds };
      } else if (settledIds.length > 0) {
        settledFilter = { notIn: settledIds };
      }
    }

    const where: Prisma.TransferWhereInput = {
      ...(settledFilter ? { id: settledFilter } : {}),
      AND: [
        ...(query.partyId
          ? [{ OR: [{ senderPartyId: query.partyId }, { receiverPartyId: query.partyId }, { senderPersonPartyId: query.partyId }, { receiverPersonPartyId: query.partyId }] }]
          : []),
        ...(query.search?.trim()
          ? [
              {
                OR: [
                  { referenceNo: { contains: query.search.trim(), mode: 'insensitive' as const } },
                  { senderFullName: { contains: query.search.trim(), mode: 'insensitive' as const } },
                  { receiverFullName: { contains: query.search.trim(), mode: 'insensitive' as const } },
                ],
              },
            ]
          : []),
      ],
      ...(query.senderPartyId ? { senderPartyId: query.senderPartyId } : {}),
      ...(query.receiverPartyId ? { receiverPartyId: query.receiverPartyId } : {}),
      ...(query.currencyId ? { currencyId: query.currencyId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            recordedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.transfer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { recordedAt: 'desc' },
        include: {
          senderParty: { select: { id: true, code: true, name: true } },
          receiverParty: { select: { id: true, code: true, name: true } },
          senderPersonParty: { select: { id: true, code: true, name: true, type: true } },
          receiverPersonParty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true } },
          feeCurrency: { select: { id: true, code: true, symbol: true } },
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.transfer.count({ where }),
    ]);

    const summaryMap = await this.buildSettlementSummaries(rows);
    const items = rows.map((row) => {
      const settlementSummary = summaryMap.get(row.id)!;
      return {
        ...row,
        isSettled: settlementSummary.isSettled,
        settlementSummary,
      };
    });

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
        senderPersonParty: { select: { id: true, code: true, name: true, type: true } },
        receiverPersonParty: { select: { id: true, code: true, name: true, type: true } },
        currency: { select: { id: true, code: true, name: true, symbol: true } },
        feeCurrency: { select: { id: true, code: true, name: true, symbol: true } },
        exchangeRate: true,
        createdBy: { select: { id: true, fullName: true, email: true } },
        statusHistory: {
          orderBy: { changedAt: 'asc' },
          include: { changedBy: { select: { id: true, fullName: true } } },
        },
        paymentAllocations: {
          where: { payment: { cancelledAt: null } },
          include: {
            payment: {
              select: { id: true, referenceNo: true, direction: true, method: true, paidAt: true },
            },
          },
        },
        accountEntries: {
          where: { entryType: AccountEntryType.CUSTODY_DEPOSIT, status: AccountEntryStatus.POSTED },
          select: { id: true, referenceNo: true, amount: true, recordedAt: true, counterparty: { select: { id: true, code: true, name: true } } },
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

    for (const custody of transfer.accountEntries) {
      totalPaidToReceiver = totalPaidToReceiver.plus(custody.amount);
    }

    const { senderDue: senderTotalDue, receiverDue: receiverTotalDue } = this.computeTransferDues(transfer);
    const summaryMap = await this.buildSettlementSummaries([transfer]);
    const settlementSummary = summaryMap.get(transfer.id)!;

    return {
      ...transfer,
      isSettled: settlementSummary.isSettled,
      allocationSummary: {
        senderTotalDue: senderTotalDue.toFixed(4),
        receivedFromSender: totalReceivedFromSender.toFixed(4),
        remainingFromSender: senderTotalDue.minus(totalReceivedFromSender).toFixed(4),
        receiverTotalDue: receiverTotalDue.toFixed(4),
        paidToReceiver: totalPaidToReceiver.toFixed(4),
        remainingToReceiver: receiverTotalDue.minus(totalPaidToReceiver).toFixed(4),
      },
      settlementSummary,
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
        tx.paymentAllocation.count({
          where: { transferId: id, payment: { cancelledAt: null } },
        }),
        tx.settlementItem.count({
          where: {
            transferId: id,
            settlement: {
              status: { notIn: [SettlementStatus.REJECTED, SettlementStatus.VOIDED] },
            },
          },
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

  private async getFullySettledTransferIds(): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      WITH posted_sums AS (
        SELECT
          si.transfer_id,
          s.party_id,
          SUM(si.settled_amount) AS total_settled
        FROM settlement_items si
        JOIN settlements s ON s.id = si.settlement_id
        WHERE si.transfer_id IS NOT NULL
          AND s.status = 'POSTED'
        GROUP BY si.transfer_id, s.party_id
      )
      SELECT t.id
      FROM transfers t
      LEFT JOIN posted_sums ps_s
        ON ps_s.transfer_id = t.id
        AND ps_s.party_id = (
          CASE
            WHEN t.sender_settlement_mode = 'ACCOUNT' AND t.sender_person_party_id IS NOT NULL
              THEN t.sender_person_party_id
            ELSE t.sender_party_id
          END
        )
      LEFT JOIN posted_sums ps_r
        ON ps_r.transfer_id = t.id
        AND ps_r.party_id = (
          CASE
            WHEN t.receiver_settlement_mode = 'ACCOUNT' AND t.receiver_person_party_id IS NOT NULL
              THEN t.receiver_person_party_id
            ELSE t.receiver_party_id
          END
        )
      WHERE t.status <> 'CANCELLED'
        AND COALESCE(ps_s.total_settled, 0) >= (
          CASE
            WHEN t.fee_currency_id = t.currency_id AND t.fee_party_side = 'SENDER' AND t.fee_direction = 'FOR_SYSTEM'
              THEN t.amount + t.fee_amount
            WHEN t.fee_currency_id = t.currency_id AND t.fee_party_side = 'SENDER' AND t.fee_direction = 'BY_SYSTEM'
              THEN GREATEST(0, t.amount - t.fee_amount)
            ELSE t.amount
          END
        )
        AND COALESCE(ps_r.total_settled, 0) >= (
          CASE
            WHEN t.fee_currency_id = t.currency_id AND t.fee_party_side = 'RECEIVER' AND t.fee_direction = 'BY_SYSTEM'
              THEN t.amount + t.fee_amount
            WHEN t.fee_currency_id = t.currency_id AND t.fee_party_side = 'RECEIVER' AND t.fee_direction = 'FOR_SYSTEM'
              THEN GREATEST(0, t.amount - t.fee_amount)
            ELSE t.amount
          END
        )
    `;
    return rows.map((r) => r.id);
  }

  private computeTransferDues(t: {
    currencyId: string;
    feeCurrencyId: string;
    feeDirection: FeeDirection;
    feePartySide: FeePartySide;
    amount: Prisma.Decimal;
    feeAmount: Prisma.Decimal;
  }): { senderDue: Prisma.Decimal; receiverDue: Prisma.Decimal } {
    const zero = new Prisma.Decimal(0);
    if (t.feeCurrencyId !== t.currencyId || t.feeAmount.lte(0)) {
      return { senderDue: t.amount, receiverDue: t.amount };
    }
    const senderDue =
      t.feePartySide === FeePartySide.SENDER
        ? t.feeDirection === FeeDirection.FOR_SYSTEM
          ? t.amount.plus(t.feeAmount)
          : Prisma.Decimal.max(zero, t.amount.minus(t.feeAmount))
        : t.amount;
    const receiverDue =
      t.feePartySide === FeePartySide.RECEIVER
        ? t.feeDirection === FeeDirection.BY_SYSTEM
          ? t.amount.plus(t.feeAmount)
          : Prisma.Decimal.max(zero, t.amount.minus(t.feeAmount))
        : t.amount;
    return { senderDue, receiverDue };
  }

  private async buildSettlementSummaries(
    transfers: Array<{
      id: string;
      senderPartyId: string;
      receiverPartyId: string;
      senderPersonPartyId?: string | null;
      receiverPersonPartyId?: string | null;
      senderSettlementMode?: SettlementMode;
      receiverSettlementMode?: SettlementMode;
      currencyId: string;
      feeCurrencyId: string;
      feeDirection: FeeDirection;
      feePartySide: FeePartySide;
      amount: Prisma.Decimal;
      feeAmount: Prisma.Decimal;
      status: TransferStatus;
    }>,
  ): Promise<Map<string, TransferSettlementSummary>> {
    const result = new Map<string, TransferSettlementSummary>();
    if (transfers.length === 0) return result;

    const ids = transfers.map((t) => t.id);
    const aggRows = await this.prisma.$queryRaw<TransferSettlementAggRow[]>`
      SELECT
        si.transfer_id,
        s.party_id,
        s.status::text AS status,
        COALESCE(SUM(si.settled_amount), 0)::numeric(18,4)::text AS sum_amount
      FROM settlement_items si
      JOIN settlements s ON s.id = si.settlement_id
      WHERE si.transfer_id = ANY(${ids}::uuid[])
        AND s.status NOT IN ('REJECTED', 'VOIDED')
      GROUP BY si.transfer_id, s.party_id, s.status
    `;

    const grouped = new Map<string, TransferSettlementAggRow[]>();
    for (const row of aggRows) {
      const list = grouped.get(row.transfer_id) ?? [];
      list.push(row);
      grouped.set(row.transfer_id, list);
    }

    const zero = new Prisma.Decimal(0);
    for (const t of transfers) {
      let senderPosted = zero;
      let senderPending = zero;
      let receiverPosted = zero;
      let receiverPending = zero;

      for (const row of grouped.get(t.id) ?? []) {
        const amt = new Prisma.Decimal(row.sum_amount);
        const effSender = t.senderSettlementMode === SettlementMode.ACCOUNT && t.senderPersonPartyId ? t.senderPersonPartyId : t.senderPartyId;
        const effReceiver = t.receiverSettlementMode === SettlementMode.ACCOUNT && t.receiverPersonPartyId ? t.receiverPersonPartyId : t.receiverPartyId;
        if (row.party_id === effSender) {
          if (row.status === 'POSTED') senderPosted = senderPosted.plus(amt);
          else senderPending = senderPending.plus(amt);
        } else if (row.party_id === effReceiver) {
          if (row.status === 'POSTED') receiverPosted = receiverPosted.plus(amt);
          else receiverPending = receiverPending.plus(amt);
        }
      }

      const { senderDue, receiverDue } = this.computeTransferDues(t);
      const isSettled =
        t.status !== TransferStatus.CANCELLED &&
        senderPosted.gte(senderDue) &&
        receiverPosted.gte(receiverDue);
      const settlementState = isSettled
        ? 'SETTLED'
        : senderPosted.gt(0) || receiverPosted.gt(0)
          ? 'PARTIALLY_SETTLED'
          : 'UNSETTLED';

      result.set(t.id, {
        isSettled,
        settlementState,
        senderTotalDue: senderDue.toFixed(4),
        senderSettled: senderPosted.toFixed(4),
        senderPending: senderPending.toFixed(4),
        senderRemainingToSettle: Prisma.Decimal.max(
          zero,
          senderDue.minus(senderPosted).minus(senderPending),
        ).toFixed(4),
        receiverTotalDue: receiverDue.toFixed(4),
        receiverSettled: receiverPosted.toFixed(4),
        receiverPending: receiverPending.toFixed(4),
        receiverRemainingToSettle: Prisma.Decimal.max(
          zero,
          receiverDue.minus(receiverPosted).minus(receiverPending),
        ).toFixed(4),
      });
    }

    return result;
  }

  private generateReferenceNo(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${suffix}`;
  }
}