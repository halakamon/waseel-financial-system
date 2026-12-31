import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountEntryStatus,
  AccountEntryType,
  FeeDirection,
  FeePartySide,
  PartyType,
  PaymentDirection,
  Prisma,
  SettlementMode,
  SettlementStatus,
  TransferStatus,
} from '@prisma/client';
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
  currency_id: string;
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
    isAdmin = false,
  ) {
    if (dto.senderPartyId === dto.receiverPartyId) {
      throw new BadRequestException('طرف الإرسال وطرف الاستلام يجب أن يكونا مختلفين');
    }

    const receiverCurrencyId = dto.receiverCurrencyId ?? dto.currencyId;

    const [sender, receiver, senderPerson, receiverPerson, rateInfo, receiverRateInfo, pairCurrencies] =
      await Promise.all([
        this.prisma.party.findUnique({ where: { id: dto.senderPartyId } }),
        this.prisma.party.findUnique({ where: { id: dto.receiverPartyId } }),
        dto.senderPersonPartyId
          ? this.prisma.party.findUnique({ where: { id: dto.senderPersonPartyId } })
          : Promise.resolve(null),
        dto.receiverPersonPartyId
          ? this.prisma.party.findUnique({ where: { id: dto.receiverPersonPartyId } })
          : Promise.resolve(null),
        this.exchangeRatesService.resolveRateToBase(dto.currencyId),
        receiverCurrencyId === dto.currencyId
          ? Promise.resolve(null)
          : this.exchangeRatesService.resolveRateToBase(receiverCurrencyId),
        this.prisma.currency.findMany({
          where: { id: { in: Array.from(new Set([dto.currencyId, receiverCurrencyId])) } },
        }),
      ]);

    if (!sender || !sender.isActive) {
      throw new BadRequestException('طرف الإرسال غير موجود أو موقوف');
    }
    if (!receiver || !receiver.isActive) {
      throw new BadRequestException('طرف الاستلام غير موجود أو موقوف');
    }
    if (dto.senderPersonPartyId && (!senderPerson || !senderPerson.isActive)) {
      throw new BadRequestException('الشخص المرسل غير موجود أو موقوف');
    }
    if (dto.receiverPersonPartyId && (!receiverPerson || !receiverPerson.isActive)) {
      throw new BadRequestException('الشخص المستلم غير موجود أو موقوف');
    }
    if (senderPerson && senderPerson.type !== PartyType.INDIVIDUAL) {
      throw new BadRequestException('حساب ذمة المرسل يجب أن يكون من نوع شخص');
    }
    if (receiverPerson && receiverPerson.type !== PartyType.INDIVIDUAL) {
      throw new BadRequestException('حساب ذمة المستلم يجب أن يكون من نوع شخص');
    }

    const fromCurr = pairCurrencies.find((c) => c.id === dto.currencyId);
    const toCurr = pairCurrencies.find((c) => c.id === receiverCurrencyId);
    if (!fromCurr || !fromCurr.isActive || !toCurr || !toCurr.isActive) {
      throw new BadRequestException('عملة الإرسال أو الاستلام غير موجودة أو موقوفة');
    }

    // Resolve sender settlement mode & identity
    let senderSettlementMode: SettlementMode;
    let senderPersonPartyId: string | null = null;
    let senderFullName: string | null = dto.senderFullName?.trim() || null;
    let senderPhone: string | null = dto.senderPhone?.trim() || null;
    let senderNationalId: string | null = dto.senderNationalId?.trim() || null;

    if (sender.type === PartyType.INDIVIDUAL) {
      senderSettlementMode = SettlementMode.ACCOUNT;
      senderPersonPartyId = sender.id;
      senderFullName = senderFullName || sender.name;
      senderPhone = senderPhone || sender.phone || null;
      senderNationalId = senderNationalId || sender.nationalId || null;
    } else if (senderPerson) {
      senderSettlementMode = SettlementMode.ACCOUNT;
      senderPersonPartyId = senderPerson.id;
      senderFullName = senderFullName || senderPerson.name;
      senderPhone = senderPhone || senderPerson.phone || null;
      senderNationalId = senderNationalId || senderPerson.nationalId || null;
    } else {
      senderSettlementMode = SettlementMode.CASH;
      senderPersonPartyId = null;
      const hasAnyWalkInSender = Boolean(senderFullName || senderPhone || senderNationalId);
      if (hasAnyWalkInSender) {
        if (!senderFullName || senderFullName.length < 2) {
          throw new BadRequestException('أدخل الاسم الكامل للمرسل الخارجي (حرفان على الأقل)');
        }
        if (!senderPhone || senderPhone.length < 5) {
          throw new BadRequestException('أدخل رقم هاتف المرسل الخارجي');
        }
        if (!senderNationalId || senderNationalId.length < 4) {
          throw new BadRequestException('أدخل الرقم الوطني للمرسل الخارجي');
        }
      }
    }

    // Resolve receiver settlement mode & identity
    let receiverSettlementMode: SettlementMode;
    let receiverPersonPartyId: string | null = null;
    let receiverFullName: string | null = dto.receiverFullName?.trim() || null;
    let receiverPhone: string | null = dto.receiverPhone?.trim() || null;
    let receiverNationalId: string | null = dto.receiverNationalId?.trim() || null;

    if (receiver.type === PartyType.INDIVIDUAL) {
      receiverSettlementMode = SettlementMode.ACCOUNT;
      receiverPersonPartyId = receiver.id;
      receiverFullName = receiverFullName || receiver.name;
      receiverPhone = receiverPhone || receiver.phone || null;
      receiverNationalId = receiverNationalId || receiver.nationalId || null;
    } else if (receiverPerson) {
      receiverSettlementMode = SettlementMode.ACCOUNT;
      receiverPersonPartyId = receiverPerson.id;
      receiverFullName = receiverFullName || receiverPerson.name;
      receiverPhone = receiverPhone || receiverPerson.phone || null;
      receiverNationalId = receiverNationalId || receiverPerson.nationalId || null;
    } else {
      receiverSettlementMode = SettlementMode.CASH;
      receiverPersonPartyId = null;
      if (!receiverFullName || receiverFullName.length < 2) {
        throw new BadRequestException('أدخل الاسم الكامل للمستلم (حرفان على الأقل)');
      }
      if (!receiverPhone || receiverPhone.length < 5) {
        throw new BadRequestException('رقم هاتف المستلم مطلوب للشخص غير المسجّل بالنظام');
      }
      if (!receiverNationalId || receiverNationalId.length < 4) {
        throw new BadRequestException('الرقم الوطني للمستلم مطلوب للشخص غير المسجّل بالنظام');
      }
    }

    const effectiveSenderId =
      senderSettlementMode === SettlementMode.ACCOUNT && senderPersonPartyId
        ? senderPersonPartyId
        : sender.id;
    const effectiveReceiverId =
      receiverSettlementMode === SettlementMode.ACCOUNT && receiverPersonPartyId
        ? receiverPersonPartyId
        : receiver.id;

    if (effectiveSenderId === effectiveReceiverId) {
      throw new BadRequestException('ذمة المرسل وذمة المستلم يجب أن تكونا مختلفتين');
    }

    const amount = new Prisma.Decimal(dto.amount.toString()).toDecimalPlaces(4);

    // Compute receiverAmount & payoutExchangeRate using the same Buy/Sell convention as ExchangeVouchersService
    let receiverAmount = amount;
    let payoutExchangeRate = new Prisma.Decimal(1);

    if (receiverCurrencyId !== dto.currencyId) {
      const toRateToBase = receiverRateInfo!.rateToBase;
      const toIsWeaker = toRateToBase.gte(rateInfo.rateToBase);
      const fromRate = fromCurr.sellRate ?? rateInfo.rateToBase;
      const toRate = toCurr.buyRate ?? toRateToBase;
      const systemRate = (
        toIsWeaker ? toRate.div(fromRate) : fromRate.div(toRate)
      ).toDecimalPlaces(6);

      const override = dto.payoutExchangeRate
        ? new Prisma.Decimal(dto.payoutExchangeRate.toString()).toDecimalPlaces(6)
        : null;

      if (
        !isAdmin &&
        override &&
        override.minus(systemRate).abs().gt(systemRate.mul('0.01'))
      ) {
        throw new BadRequestException(
          `لا يمكن تعديل سعر الصرف بأكثر من 1% عن السعر المعتمد (${systemRate.toString()})، يلزم المدير`,
        );
      }

      payoutExchangeRate = override ?? systemRate;
      receiverAmount = override
        ? (toIsWeaker ? amount.mul(override) : amount.div(override)).toDecimalPlaces(
            toCurr.decimalPlaces,
          )
        : amount.mul(toRate).div(fromRate).toDecimalPlaces(toCurr.decimalPlaces);

      if (receiverAmount.lte(0)) {
        throw new BadRequestException('مبلغ الاستلام صغير جداً للتحويل');
      }
    }

    const senderFeeAmount = new Prisma.Decimal(dto.senderFeeAmount.toString());
    const senderFeeCurrencyId = dto.senderFeeCurrencyId ?? dto.currencyId;
    const senderFeeDirection = dto.senderFeeDirection ?? FeeDirection.FOR_SYSTEM;

    const receiverFeeAmount = new Prisma.Decimal(dto.receiverFeeAmount.toString());
    const receiverFeeCurrencyId = dto.receiverFeeCurrencyId ?? receiverCurrencyId;
    const receiverFeeDirection = dto.receiverFeeDirection ?? FeeDirection.FOR_SYSTEM;

    const resolveKnownRate = async (currId: string) => {
      if (currId === dto.currencyId) return rateInfo;
      if (currId === receiverCurrencyId && receiverRateInfo) return receiverRateInfo;
      return this.exchangeRatesService.resolveRateToBase(currId);
    };

    const [senderFeeRateInfo, receiverFeeRateInfo] = await Promise.all([
      resolveKnownRate(senderFeeCurrencyId),
      resolveKnownRate(receiverFeeCurrencyId),
    ]);

    if (
      senderFeeCurrencyId === dto.currencyId &&
      senderFeeDirection === FeeDirection.BY_SYSTEM &&
      senderFeeAmount.gt(amount)
    ) {
      throw new BadRequestException('عمولة المرسل المخصومة بنفس عملة الحوالة لا يمكن أن تتجاوز المبلغ');
    }
    if (
      receiverFeeCurrencyId === receiverCurrencyId &&
      receiverFeeDirection === FeeDirection.FOR_SYSTEM &&
      receiverFeeAmount.gt(receiverAmount)
    ) {
      throw new BadRequestException('عمولة المستلم المخصومة بنفس عملة الاستلام لا يمكن أن تتجاوز مبلغ الاستلام');
    }

    const baseEquivalentAmount = amount.div(rateInfo.rateToBase).toDecimalPlaces(4);
    const senderFeeBaseEquivalentAmount = senderFeeAmount.gt(0)
      ? senderFeeAmount.div(senderFeeRateInfo.rateToBase).toDecimalPlaces(4)
      : new Prisma.Decimal(0);
    const receiverFeeBaseEquivalentAmount = receiverFeeAmount.gt(0)
      ? receiverFeeAmount.div(receiverFeeRateInfo.rateToBase).toDecimalPlaces(4)
      : new Prisma.Decimal(0);

    const useReceiverForLegacy = senderFeeAmount.isZero() && receiverFeeAmount.gt(0);
    const legacyFeeAmount = useReceiverForLegacy ? receiverFeeAmount : senderFeeAmount;
    const legacyFeeCurrencyId = useReceiverForLegacy ? receiverFeeCurrencyId : senderFeeCurrencyId;
    const legacyFeeDirection = useReceiverForLegacy ? receiverFeeDirection : senderFeeDirection;
    const legacyFeePartySide = useReceiverForLegacy ? FeePartySide.RECEIVER : FeePartySide.SENDER;
    const legacyFeeRate = useReceiverForLegacy
      ? receiverFeeRateInfo.rateToBase
      : senderFeeRateInfo.rateToBase;
    const legacyFeeBaseEq = useReceiverForLegacy
      ? receiverFeeBaseEquivalentAmount
      : senderFeeBaseEquivalentAmount;

    const referenceNo = this.generateReferenceNo('TRF');

    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.transfer.create({
        data: {
          referenceNo,
          senderPartyId: dto.senderPartyId,
          receiverPartyId: dto.receiverPartyId,
          senderPersonPartyId,
          receiverPersonPartyId,
          senderSettlementMode,
          receiverSettlementMode,
          senderFullName,
          senderPhone,
          senderNationalId,
          receiverFullName,
          receiverPhone,
          receiverNationalId,
          currencyId: dto.currencyId,
          amount,
          receiverCurrencyId,
          receiverAmount,
          payoutExchangeRate,
          feeAmount: legacyFeeAmount,
          feeCurrencyId: legacyFeeCurrencyId,
          feeDirection: legacyFeeDirection,
          feePartySide: legacyFeePartySide,
          feeAppliedRateToBase: legacyFeeRate,
          feeBaseEquivalentAmount: legacyFeeBaseEq,
          senderFeeAmount,
          senderFeeCurrencyId,
          senderFeeDirection,
          senderFeeAppliedRateToBase: senderFeeRateInfo.rateToBase,
          senderFeeBaseEquivalentAmount,
          receiverFeeAmount,
          receiverFeeCurrencyId,
          receiverFeeDirection,
          receiverFeeAppliedRateToBase: receiverFeeRateInfo.rateToBase,
          receiverFeeBaseEquivalentAmount,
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
          senderParty: { select: { id: true, code: true, name: true, type: true } },
          receiverParty: { select: { id: true, code: true, name: true, type: true } },
          senderPersonParty: { select: { id: true, code: true, name: true, type: true } },
          receiverPersonParty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          receiverCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          feeCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          senderFeeCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          receiverFeeCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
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
            senderSettlementMode: transfer.senderSettlementMode,
            receiverSettlementMode: transfer.receiverSettlementMode,
            currencyId: transfer.currencyId,
            amount: transfer.amount.toString(),
            receiverCurrencyId: transfer.receiverCurrencyId,
            receiverAmount: transfer.receiverAmount.toString(),
            payoutExchangeRate: transfer.payoutExchangeRate.toString(),
            senderFeeAmount: transfer.senderFeeAmount.toString(),
            senderFeeCurrencyId: transfer.senderFeeCurrencyId,
            senderFeeDirection: transfer.senderFeeDirection,
            receiverFeeAmount: transfer.receiverFeeAmount.toString(),
            receiverFeeCurrencyId: transfer.receiverFeeCurrencyId,
            receiverFeeDirection: transfer.receiverFeeDirection,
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

    const search = query.search?.trim();

    const where: Prisma.TransferWhereInput = {
      ...(settledFilter ? { id: settledFilter } : {}),
      AND: [
        ...(query.partyId
          ? [
              {
                OR: [
                  { senderPartyId: query.partyId },
                  { receiverPartyId: query.partyId },
                  { senderPersonPartyId: query.partyId },
                  { receiverPersonPartyId: query.partyId },
                ],
              },
            ]
          : []),
        ...(query.currencyId
          ? [
              {
                OR: [
                  { currencyId: query.currencyId },
                  { receiverCurrencyId: query.currencyId },
                ],
              },
            ]
          : []),
        ...(search
          ? [
              {
                OR: [
                  { referenceNo: { contains: search, mode: 'insensitive' as const } },
                  { senderFullName: { contains: search, mode: 'insensitive' as const } },
                  { receiverFullName: { contains: search, mode: 'insensitive' as const } },
                  { senderPhone: { contains: search, mode: 'insensitive' as const } },
                  { receiverPhone: { contains: search, mode: 'insensitive' as const } },
                  { senderNationalId: { contains: search, mode: 'insensitive' as const } },
                  { receiverNationalId: { contains: search, mode: 'insensitive' as const } },
                ],
              },
            ]
          : []),
      ],
      ...(query.senderPartyId ? { senderPartyId: query.senderPartyId } : {}),
      ...(query.receiverPartyId ? { receiverPartyId: query.receiverPartyId } : {}),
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
          senderParty: { select: { id: true, code: true, name: true, type: true } },
          receiverParty: { select: { id: true, code: true, name: true, type: true } },
          senderPersonParty: { select: { id: true, code: true, name: true, type: true } },
          receiverPersonParty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          receiverCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          feeCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          senderFeeCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          receiverFeeCurrency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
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
        currency: { select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true } },
        receiverCurrency: { select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true } },
        feeCurrency: { select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true } },
        senderFeeCurrency: { select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true } },
        receiverFeeCurrency: { select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true } },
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
          select: {
            id: true,
            referenceNo: true,
            amount: true,
            recordedAt: true,
            counterparty: { select: { id: true, code: true, name: true } },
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
          s.currency_id,
          SUM(si.settled_amount) AS total_settled
        FROM settlement_items si
        JOIN settlements s ON s.id = si.settlement_id
        WHERE si.transfer_id IS NOT NULL
          AND s.status = 'POSTED'
        GROUP BY si.transfer_id, s.party_id, s.currency_id
      )
      SELECT t.id
      FROM transfers t
      LEFT JOIN posted_sums ps_s
        ON ps_s.transfer_id = t.id
        AND ps_s.currency_id = t.currency_id
        AND ps_s.party_id = (
          CASE
            WHEN t.sender_settlement_mode = 'ACCOUNT' AND t.sender_person_party_id IS NOT NULL
              THEN t.sender_person_party_id
            ELSE t.sender_party_id
          END
        )
      LEFT JOIN posted_sums ps_r
        ON ps_r.transfer_id = t.id
        AND ps_r.currency_id = t.receiver_currency_id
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
            WHEN t.sender_fee_currency_id = t.currency_id AND t.sender_fee_amount > 0 AND t.sender_fee_direction = 'FOR_SYSTEM'
              THEN t.amount + t.sender_fee_amount
            WHEN t.sender_fee_currency_id = t.currency_id AND t.sender_fee_amount > 0 AND t.sender_fee_direction = 'BY_SYSTEM'
              THEN GREATEST(0, t.amount - t.sender_fee_amount)
            ELSE t.amount
          END
        )
        AND COALESCE(ps_r.total_settled, 0) >= (
          CASE
            WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'BY_SYSTEM'
              THEN t.receiver_amount + t.receiver_fee_amount
            WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'FOR_SYSTEM'
              THEN GREATEST(0, t.receiver_amount - t.receiver_fee_amount)
            ELSE t.receiver_amount
          END
        )
    `;
    return rows.map((r) => r.id);
  }

  private computeTransferDues(t: {
    currencyId: string;
    amount: Prisma.Decimal;
    receiverCurrencyId: string;
    receiverAmount: Prisma.Decimal;
    senderFeeCurrencyId: string;
    senderFeeDirection: FeeDirection;
    senderFeeAmount: Prisma.Decimal;
    receiverFeeCurrencyId: string;
    receiverFeeDirection: FeeDirection;
    receiverFeeAmount: Prisma.Decimal;
  }): { senderDue: Prisma.Decimal; receiverDue: Prisma.Decimal } {
    const zero = new Prisma.Decimal(0);
    const senderDue =
      t.senderFeeCurrencyId === t.currencyId && t.senderFeeAmount.gt(0)
        ? t.senderFeeDirection === FeeDirection.FOR_SYSTEM
          ? t.amount.plus(t.senderFeeAmount)
          : Prisma.Decimal.max(zero, t.amount.minus(t.senderFeeAmount))
        : t.amount;

    const receiverDue =
      t.receiverFeeCurrencyId === t.receiverCurrencyId && t.receiverFeeAmount.gt(0)
        ? t.receiverFeeDirection === FeeDirection.BY_SYSTEM
          ? t.receiverAmount.plus(t.receiverFeeAmount)
          : Prisma.Decimal.max(zero, t.receiverAmount.minus(t.receiverFeeAmount))
        : t.receiverAmount;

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
      amount: Prisma.Decimal;
      receiverCurrencyId: string;
      receiverAmount: Prisma.Decimal;
      senderFeeCurrencyId: string;
      senderFeeDirection: FeeDirection;
      senderFeeAmount: Prisma.Decimal;
      receiverFeeCurrencyId: string;
      receiverFeeDirection: FeeDirection;
      receiverFeeAmount: Prisma.Decimal;
      status: TransferStatus;
    }>,
  ) {
    const result = new Map<string, TransferSettlementSummary>();
    if (transfers.length === 0) return result;

    const ids = transfers.map((t) => t.id);
    const aggRows = await this.prisma.$queryRaw<TransferSettlementAggRow[]>`
      SELECT
        si.transfer_id,
        s.party_id,
        s.currency_id,
        s.status::text AS status,
        COALESCE(SUM(si.settled_amount), 0)::numeric(18,4)::text AS sum_amount
      FROM settlement_items si
      JOIN settlements s ON s.id = si.settlement_id
      WHERE si.transfer_id = ANY(${ids}::uuid[])
        AND s.status NOT IN ('REJECTED', 'VOIDED')
      GROUP BY si.transfer_id, s.party_id, s.currency_id, s.status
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
        const effSender =
          t.senderSettlementMode === SettlementMode.ACCOUNT && t.senderPersonPartyId
            ? t.senderPersonPartyId
            : t.senderPartyId;
        const effReceiver =
          t.receiverSettlementMode === SettlementMode.ACCOUNT && t.receiverPersonPartyId
            ? t.receiverPersonPartyId
            : t.receiverPartyId;
        if (row.party_id === effSender && row.currency_id === t.currencyId) {
          if (row.status === 'POSTED') senderPosted = senderPosted.plus(amt);
          else senderPending = senderPending.plus(amt);
        } else if (row.party_id === effReceiver && row.currency_id === t.receiverCurrencyId) {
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