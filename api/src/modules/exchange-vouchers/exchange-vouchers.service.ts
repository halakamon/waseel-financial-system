import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountEntryDirection,
  AccountEntryStatus,
  AccountEntryType,
  ExchangeVoucherMode,
  ExchangeVoucherStatus,
  Prisma,
  RateSource,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ExchangeRatesService } from '../currencies/exchange-rates.service';
import { CreateVoucherDto } from './dto/create-voucher.dto';
import { QueryVouchersDto } from './dto/query-vouchers.dto';
import { QuoteVoucherDto } from './dto/quote-voucher.dto';
import { VoidVoucherDto } from './dto/void-voucher.dto';
import { assertCash, lockCash } from '../../common/cash-guard';

const CURRENCY_SELECT = {
  id: true,
  code: true,
  name: true,
  symbol: true,
  decimalPlaces: true,
};
const VOUCHER_INCLUDE = {
  party: { select: { id: true, code: true, name: true, type: true } },
  fromCurrency: { select: CURRENCY_SELECT },
  toCurrency: { select: CURRENCY_SELECT },
  createdBy: { select: { id: true, fullName: true } },
  voidedBy: { select: { id: true, fullName: true } },
};

@Injectable()
export class ExchangeVouchersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  /**
   * Stored rates are "units of a currency per 1 base" (1 USD = 14150 SYP).
   * The voucher rate is always quoted as "units of the weaker currency per 1 of the stronger",
   * so USD -> SYP and SYP -> USD both show 14150.
   */
  private async calculate(
    fromCurrencyId: string,
    toCurrencyId: string,
    amount: number,
    overrideRate?: number,
  ) {
    if (fromCurrencyId === toCurrencyId) {
      throw new BadRequestException('Cannot convert a currency to itself');
    }
    const [from, to] = await Promise.all(
      [fromCurrencyId, toCurrencyId].map((id) =>
        this.exchangeRatesService.resolveRateToBase(id),
      ),
    );
    const currencies = await this.prisma.currency.findMany({
      where: { id: { in: [fromCurrencyId, toCurrencyId] } },
    });
    const fromCurr = currencies.find((c) => c.id === fromCurrencyId)!;
    const toCurr = currencies.find((c) => c.id === toCurrencyId)!;

    const toIsWeaker = to.rateToBase.gte(from.rateToBase);
    // Both are quoted as "units per 1 base". Receiving a currency uses its sell rate,
    // handing it out uses its buy rate. Without one, the saved rate applies.
    const fromRate = fromCurr.sellRate ?? from.rateToBase;
    const toRate = toCurr.buyRate ?? to.rateToBase;
    const systemRate = (
      toIsWeaker
        ? toRate.div(fromRate)
        : fromRate.div(toRate)
    ).toDecimalPlaces(6);

    const fromAmount = new Prisma.Decimal(amount.toString()).toDecimalPlaces(4);
    // Without an override, use the stored rates directly to avoid rounding drift
    const systemToAmount = fromAmount
      .mul(toRate)
      .div(fromRate)
      .toDecimalPlaces(toCurr.decimalPlaces);

    const override = overrideRate
      ? new Prisma.Decimal(overrideRate.toString())
      : null;
    const toAmount = override
      ? (toIsWeaker
          ? fromAmount.mul(override)
          : fromAmount.div(override)
        ).toDecimalPlaces(toCurr.decimalPlaces)
      : systemToAmount;

    return {
      fromCurr,
      toCurr,
      fromRateToBase: from.rateToBase,
      toRateToBase: to.rateToBase,
      fromAmount,
      toAmount,
      systemRate,
      systemToAmount,
      appliedRate: override ?? systemRate,
      rateSource: override ? RateSource.MANUAL : RateSource.API,
    };
  }

  async quote(dto: QuoteVoucherDto) {
    const c = await this.calculate(
      dto.fromCurrencyId,
      dto.toCurrencyId,
      dto.fromAmount,
      dto.overrideRate,
    );
    return {
      fromCurrencyId: c.fromCurr.id,
      fromCurrencyCode: c.fromCurr.code,
      toCurrencyId: c.toCurr.id,
      toCurrencyCode: c.toCurr.code,
      fromAmount: c.fromAmount.toFixed(4),
      systemRate: c.systemRate.toFixed(6),
      appliedRate: c.appliedRate.toFixed(6),
      systemToAmount: c.systemToAmount.toFixed(4),
      toAmount: c.toAmount.toFixed(4),
      rateSource: c.rateSource,
    };
  }

  async create(dto: CreateVoucherDto, actorId: string, ipAddress?: string, isAdmin = false) {
    const isConversion = dto.mode === ExchangeVoucherMode.PARTY_CONVERSION;
    if (isConversion && !dto.partyId) {
      throw new BadRequestException(
        'partyId is required for PARTY_CONVERSION vouchers',
      );
    }
    // Disabled until it is settled who hands cash to whom on a ذمة conversion
    if (isConversion && dto.affectsCashVault) {
      throw new BadRequestException('تحريك الصندوق غير متاح لتحويل الذمة حالياً');
    }
    const partyId = isConversion ? dto.partyId! : null;
    if (partyId) {
      const party = await this.prisma.party.findUnique({
        where: { id: partyId },
      });
      if (!party || !party.isActive) {
        throw new NotFoundException('Party not found or inactive');
      }
    }

    const c = await this.calculate(
      dto.fromCurrencyId,
      dto.toCurrencyId,
      dto.fromAmount,
      dto.appliedRate,
    );
    if (
      !isAdmin &&
      dto.appliedRate &&
      c.appliedRate.minus(c.systemRate).abs().gt(c.systemRate.mul('0.01'))
    ) {
      throw new BadRequestException(
        `لا يمكن تعديل سعر الصرف بأكثر من 1% عن السعر المعتمد (${c.systemRate.toString()})، يلزم المدير`,
      );
    }
    if (c.toAmount.lte(0)) {
      throw new BadRequestException('المبلغ صغير جداً للتحويل');
    }
    const affectsCashVault = !isConversion;
    const referenceNo = `VCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomBytes(
      3,
    )
      .toString('hex')
      .toUpperCase()}`;

    return this.prisma.$transaction(async (tx) => {
      await lockCash(tx, [c.fromCurr.id, c.toCurr.id]);
      let fromEntryId: string | null = null;
      let toEntryId: string | null = null;

      if (partyId) {
        const rows = await tx.$queryRaw<{ net_balance: string }[]>`
            SELECT net_balance::text AS net_balance
            FROM v_party_balances
            WHERE party_id = ${partyId}::uuid AND currency_id = ${c.fromCurr.id}::uuid
          `;
        const balance = new Prisma.Decimal(rows[0]?.net_balance ?? '0');
        if (balance.isZero() || c.fromAmount.gt(balance.abs())) {
          throw new BadRequestException(
            `المبلغ أكبر من رصيد الذمة بهذه العملة (${balance.abs().toString()} ${c.fromCurr.code})`,
          );
        }

        // Positive balance: the party owes us. Negative: we owe the party.
        const owesUs = balance.gt(0);
        const createEntry = (
          suffix: string,
          direction: AccountEntryDirection,
          currencyId: string,
          amount: Prisma.Decimal,
          rateToBase: Prisma.Decimal,
        ) =>
          tx.accountEntry.create({
            data: {
              referenceNo: `${referenceNo}-${suffix}`,
              entryType: AccountEntryType.DIRECT_OBLIGATION,
              direction,
              status: AccountEntryStatus.POSTED,
              partyId,
              currencyId,
              amount,
              appliedRateToBase: rateToBase,
              baseEquivalentAmount: amount.div(rateToBase).toDecimalPlaces(4),
              notes: `سند صرف ${referenceNo}: ${c.fromCurr.code} إلى ${c.toCurr.code}`,
              createdById: actorId,
            },
          });

        const fromEntry = await createEntry(
          'F',
          owesUs
            ? AccountEntryDirection.PAYABLE
            : AccountEntryDirection.RECEIVABLE,
          c.fromCurr.id,
          c.fromAmount,
          c.fromRateToBase,
        );
        const toEntry = await createEntry(
          'T',
          owesUs
            ? AccountEntryDirection.RECEIVABLE
            : AccountEntryDirection.PAYABLE,
          c.toCurr.id,
          c.toAmount,
          c.toRateToBase,
        );
        fromEntryId = fromEntry.id;
        toEntryId = toEntry.id;
      }

      const voucher = await tx.exchangeVoucher.create({
        data: {
          referenceNo,
          mode: dto.mode,
          status: ExchangeVoucherStatus.POSTED,
          partyId,
          customerName: dto.customerName?.trim() || null,
          fromCurrencyId: c.fromCurr.id,
          fromAmount: c.fromAmount,
          toCurrencyId: c.toCurr.id,
          toAmount: c.toAmount,
          appliedRate: c.appliedRate,
          rateSource: c.rateSource,
          affectsCashVault,
          fromEntryId,
          toEntryId,
          notes: dto.notes?.trim() || null,
          createdById: actorId,
        },
        include: VOUCHER_INCLUDE,
      });
      if (affectsCashVault) await assertCash(tx, c.toCurr.id, c.toAmount);

      await this.auditService.record(
        {
          actorId,
          entityType: 'ExchangeVoucher',
          entityId: voucher.id,
          action: 'CREATE',
          afterData: {
            referenceNo,
            mode: voucher.mode,
            from: `${c.fromCurr.code} ${c.fromAmount.toString()}`,
            to: `${c.toCurr.code} ${c.toAmount.toString()}`,
            appliedRate: c.appliedRate.toString(),
            affectsCashVault,
          },
          ipAddress,
        },
        tx,
      );

      return voucher;
    });
  }

  async list(query: QueryVouchersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.ExchangeVoucherWhereInput = {
      ...(query.mode ? { mode: query.mode } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.partyId ? { partyId: query.partyId } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.exchangeVoucher.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: VOUCHER_INCLUDE,
      }),
      this.prisma.exchangeVoucher.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async voidVoucher(
    id: string,
    dto: VoidVoucherDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.exchangeVoucher.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Exchange voucher not found');
    }
    if (existing.status === ExchangeVoucherStatus.VOIDED) {
      throw new BadRequestException('Voucher is already voided');
    }
    const reason = dto.reason.trim();
    const voided = { voidedById: actorId, voidedAt: new Date() };

    return this.prisma.$transaction(async (tx) => {
      const entryIds = [existing.fromEntryId, existing.toEntryId].filter(
        (v): v is string => !!v,
      );
      if (entryIds.length > 0) {
        await tx.accountEntry.updateMany({
          where: { id: { in: entryIds } },
          data: {
            status: AccountEntryStatus.VOIDED,
            voidReason: `إلغاء سند صرف ${existing.referenceNo}`,
            ...voided,
          },
        });
      }

      const updated = await tx.exchangeVoucher.update({
        where: { id },
        data: {
          status: ExchangeVoucherStatus.VOIDED,
          voidReason: reason,
          ...voided,
        },
      });

      if (existing.affectsCashVault) {
        await lockCash(tx, [existing.fromCurrencyId]);
        await assertCash(tx, existing.fromCurrencyId, existing.fromAmount);
      }

      await this.auditService.record(
        {
          actorId,
          entityType: 'ExchangeVoucher',
          entityId: id,
          action: 'VOID',
          beforeData: { status: existing.status },
          afterData: { status: updated.status, reason },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }
}
