import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SettlementStatus, TransferStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { QuerySettlementsDto } from './dto/query-settlements.dto';
import { RejectSettlementDto } from './dto/reject-settlement.dto';
import { VoidSettlementDto } from './dto/void-settlement.dto';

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

interface LockedPaymentRow {
  id: string;
  reference_no: string;
  party_id: string;
  currency_id: string;
  amount: string;
}

const RELEASED_STATUSES: SettlementStatus[] = [
  SettlementStatus.REJECTED,
  SettlementStatus.VOIDED,
];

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

    const initialStatus = dto.submitForApproval
      ? SettlementStatus.PENDING_APPROVAL
      : SettlementStatus.DRAFT;
    const submittedAt = dto.submitForApproval ? new Date() : null;
    const referenceNo = this.generateReferenceNo('STL');

    return this.prisma.$transaction(async (tx) => {
      const transferMap = new Map<string, LockedTransferRow>();
      const paymentMap = new Map<string, LockedPaymentRow>();

      if (transferIds.size > 0) {
        const sortedTransferIds = Array.from(transferIds).sort();
        const rows = await tx.$queryRaw<LockedTransferRow[]>`
          SELECT id, reference_no,
                 CASE WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL THEN sender_person_party_id ELSE sender_party_id END AS sender_party_id,
                 CASE WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL THEN receiver_person_party_id ELSE receiver_party_id END AS receiver_party_id,
                 currency_id, receiver_currency_id, receiver_amount::text, sender_fee_currency_id, sender_fee_direction::text, sender_fee_amount::text, receiver_fee_currency_id, receiver_fee_direction::text, receiver_fee_amount::text, amount::text, status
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

      if (paymentIds.size > 0) {
        const sortedPaymentIds = Array.from(paymentIds).sort();
        const rows = await tx.$queryRaw<LockedPaymentRow[]>`
          SELECT id, reference_no, party_id, currency_id, amount::text
          FROM payments
          WHERE id = ANY(${sortedPaymentIds}::uuid[])
            AND cancelled_at IS NULL
          ORDER BY id ASC
          FOR UPDATE
        `;

        if (rows.length !== sortedPaymentIds.length) {
          throw new BadRequestException('One or more referenced payments were not found or were cancelled');
        }
        for (const row of rows) {
          paymentMap.set(row.id, row);
        }
      }

      for (const item of dto.items) {
        const settledAmount = new Prisma.Decimal(item.settledAmount.toString());

        if (item.transferId) {
          const transfer = transferMap.get(item.transferId)!;
          if (transfer.status === TransferStatus.CANCELLED) {
            throw new BadRequestException(`Transfer ${transfer.reference_no} is cancelled`);
          }
          const isSender = transfer.sender_party_id === dto.partyId;
          const isReceiver = transfer.receiver_party_id === dto.partyId;
          if (!isSender && !isReceiver) {
            throw new BadRequestException(
              `Transfer ${transfer.reference_no} does not belong to the settlement party`,
            );
          }

          const expectedCurrencyId = isSender
            ? transfer.currency_id
            : transfer.receiver_currency_id;
          if (expectedCurrencyId !== dto.currencyId) {
            throw new BadRequestException(
              `Transfer ${transfer.reference_no} currency does not match settlement currency`,
            );
          }

          const existingSum = await tx.settlementItem.aggregate({
            where: {
              transferId: transfer.id,
              settlement: {
                partyId: dto.partyId,
                status: { notIn: RELEASED_STATUSES },
              },
            },
            _sum: { settledAmount: true },
          });

          const alreadyReserved = existingSum._sum.settledAmount ?? new Prisma.Decimal(0);
          const senderPrincipalDec = new Prisma.Decimal(transfer.amount);
          const receiverPrincipalDec = new Prisma.Decimal(transfer.receiver_amount);
          const senderFeeDec = new Prisma.Decimal(transfer.sender_fee_amount);
          const receiverFeeDec = new Prisma.Decimal(transfer.receiver_fee_amount);
          const cap = isSender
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

          if (alreadyReserved.plus(settledAmount).gt(cap)) {
            throw new BadRequestException(
              `Settled amount for transfer ${transfer.reference_no} exceeds remaining settleable amount (${cap.minus(alreadyReserved).toFixed(4)})`,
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
              settlement: { status: { notIn: RELEASED_STATUSES } },
            },
            _sum: { settledAmount: true },
          });

          const alreadyReserved = existingSum._sum.settledAmount ?? new Prisma.Decimal(0);
          const cap = new Prisma.Decimal(payment.amount);

          if (alreadyReserved.plus(settledAmount).gt(cap)) {
            throw new BadRequestException(
              `Settled amount for payment ${payment.reference_no} exceeds remaining settleable amount (${cap.minus(alreadyReserved).toFixed(4)})`,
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
          status: initialStatus,
          submittedAt,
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
              transfer: { select: { id: true, referenceNo: true, senderFullName: true, receiverFullName: true, amount: true, status: true } },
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
          action:
            initialStatus === SettlementStatus.PENDING_APPROVAL ? 'CREATE_AND_SUBMIT' : 'CREATE',
          afterData: {
            referenceNo: settlement.referenceNo,
            status: settlement.status,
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

  async submit(id: string, actorId: string, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: SettlementStatus }>>`
        SELECT id, status FROM settlements WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Settlement not found');
      }
      if (locked[0].status !== SettlementStatus.DRAFT) {
        throw new BadRequestException(
          `Only DRAFT settlements can be submitted (current status: ${locked[0].status})`,
        );
      }

      const updated = await tx.settlement.update({
        where: { id },
        data: {
          status: SettlementStatus.PENDING_APPROVAL,
          submittedAt: new Date(),
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Settlement',
          entityId: id,
          action: 'SUBMIT',
          beforeData: { status: SettlementStatus.DRAFT },
          afterData: { status: SettlementStatus.PENDING_APPROVAL },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  async approve(id: string, actorId: string, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: SettlementStatus }>>`
        SELECT id, status FROM settlements WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Settlement not found');
      }
      if (locked[0].status !== SettlementStatus.PENDING_APPROVAL) {
        throw new BadRequestException(
          `Only PENDING_APPROVAL settlements can be approved (current status: ${locked[0].status})`,
        );
      }

      const items = await tx.settlementItem.findMany({
        where: { settlementId: id, transferId: { not: null } },
        select: { transferId: true },
      });

      const transferIds = Array.from(
        new Set(items.map((i) => i.transferId).filter((v): v is string => Boolean(v))),
      ).sort();

      if (transferIds.length > 0) {
        const lockedTransfers = await tx.$queryRaw<
          Array<{ id: string; reference_no: string; status: TransferStatus }>
        >`
          SELECT id, reference_no, status
          FROM transfers
          WHERE id = ANY(${transferIds}::uuid[])
          ORDER BY id ASC
          FOR UPDATE
        `;
        for (const t of lockedTransfers) {
          if (t.status === TransferStatus.CANCELLED) {
            throw new BadRequestException(`Cannot approve: transfer ${t.reference_no} is cancelled`);
          }
        }
      }

      const updated = await tx.settlement.update({
        where: { id },
        data: {
          status: SettlementStatus.POSTED,
          reviewedById: actorId,
          reviewedAt: new Date(),
          rejectionReason: null,
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Settlement',
          entityId: id,
          action: 'APPROVE',
          beforeData: { status: SettlementStatus.PENDING_APPROVAL },
          afterData: { status: SettlementStatus.POSTED },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  async reject(id: string, dto: RejectSettlementDto, actorId: string, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: SettlementStatus }>>`
        SELECT id, status FROM settlements WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Settlement not found');
      }
      if (locked[0].status !== SettlementStatus.PENDING_APPROVAL) {
        throw new BadRequestException(
          `Only PENDING_APPROVAL settlements can be rejected (current status: ${locked[0].status})`,
        );
      }

      const reason = dto.reason.trim();
      const updated = await tx.settlement.update({
        where: { id },
        data: {
          status: SettlementStatus.REJECTED,
          reviewedById: actorId,
          reviewedAt: new Date(),
          rejectionReason: reason,
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Settlement',
          entityId: id,
          action: 'REJECT',
          beforeData: { status: SettlementStatus.PENDING_APPROVAL },
          afterData: { status: SettlementStatus.REJECTED, reason },
          ipAddress,
        },
        tx,
      );

      return updated;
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
          reviewedBy: { select: { id: true, fullName: true } },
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
        reviewedBy: { select: { id: true, fullName: true, email: true } },
        items: {
          include: {
            transfer: {
              select: { id: true, referenceNo: true, senderFullName: true, receiverFullName: true, amount: true, feeAmount: true, status: true },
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

  async voidSettlement(
    id: string,
    dto: VoidSettlementDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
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
      if (currentStatus === SettlementStatus.REJECTED) {
        throw new BadRequestException('Rejected settlements cannot be voided');
      }
      if (
        currentStatus === SettlementStatus.POSTED &&
        !actor.permissions.includes('settlements:approve')
      ) {
        throw new ForbiddenException(
          'Missing required permission(s): settlements:approve to void a posted settlement',
        );
      }

      const reason = dto.reason.trim();
      const updated = await tx.settlement.update({
        where: { id },
        data: { status: SettlementStatus.VOIDED },
      });

      await this.auditService.record(
        {
          actorId: actor.id,
          entityType: 'Settlement',
          entityId: id,
          action: 'VOID',
          beforeData: { status: currentStatus },
          afterData: { status: SettlementStatus.VOIDED, reason },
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