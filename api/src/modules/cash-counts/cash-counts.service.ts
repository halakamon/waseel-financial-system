import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CashCountStatus,
  CashCountVarianceType,
  Prisma,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCashCountDto } from './dto/create-cash-count.dto';
import { DailyReportDto } from './dto/daily-report.dto';
import { QueryCashCountsDto } from './dto/query-cash-counts.dto';
import { VoidCashCountDto } from './dto/void-cash-count.dto';

interface CashMovementRow {
  currency_id: string;
  receipts: string;
  payouts: string;
}

@Injectable()
export class CashCountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async computeExpectedSnapshot(asOf: Date) {
    const [currencies, lastApproved] = await Promise.all([
      this.prisma.currency.findMany({
        where: { isActive: true },
        orderBy: [{ isBase: 'desc' }, { code: 'asc' }],
      }),
      this.prisma.cashCount.findFirst({
        where: { status: CashCountStatus.APPROVED, countedAt: { lte: asOf } },
        orderBy: { countedAt: 'desc' },
        include: { items: true },
      }),
    ]);

    const baselineMap = new Map<string, Prisma.Decimal>();
    if (lastApproved) {
      for (const item of lastApproved.items) {
        baselineMap.set(item.currencyId, item.actualAmount);
      }
    }

    const movements = await this.prisma.$queryRaw<CashMovementRow[]>`
      SELECT
        currency_id,
        COALESCE(SUM(amount) FILTER (WHERE direction = 'RECEIPT'), 0)::numeric(18,4)::text AS receipts,
        COALESCE(SUM(amount) FILTER (WHERE direction = 'PAYOUT'), 0)::numeric(18,4)::text AS payouts
      FROM payments
      WHERE method = 'CASH'
        AND (cancelled_at IS NULL OR cancelled_at > ${asOf}::timestamptz)
        AND paid_at <= ${asOf}::timestamptz
        ${lastApproved ? Prisma.sql`AND paid_at > ${lastApproved.countedAt}::timestamptz` : Prisma.empty}
      GROUP BY currency_id
    `;

    const voucherFlows = await this.prisma.$queryRaw<CashMovementRow[]>`
      WITH legs AS (
        SELECT from_currency_id AS currency_id, from_amount AS inflow, 0::numeric(18,4) AS outflow
        FROM exchange_vouchers
        WHERE (status = 'POSTED' OR voided_at > ${asOf}::timestamptz) AND affects_cash_vault = true
          AND created_at <= ${asOf}::timestamptz
          ${lastApproved ? Prisma.sql`AND created_at > ${lastApproved.countedAt}::timestamptz` : Prisma.empty}
        UNION ALL
        SELECT to_currency_id AS currency_id, 0::numeric(18,4) AS inflow, to_amount AS outflow
        FROM exchange_vouchers
        WHERE (status = 'POSTED' OR voided_at > ${asOf}::timestamptz) AND affects_cash_vault = true
          AND created_at <= ${asOf}::timestamptz
          ${lastApproved ? Prisma.sql`AND created_at > ${lastApproved.countedAt}::timestamptz` : Prisma.empty}
      )
      SELECT
        currency_id,
        COALESCE(SUM(inflow), 0)::numeric(18,4)::text AS receipts,
        COALESCE(SUM(outflow), 0)::numeric(18,4)::text AS payouts
      FROM legs
      GROUP BY currency_id
    `;

    // Payments that were part of the last count and cancelled since then
    const reversals = lastApproved
      ? await this.prisma.$queryRaw<CashMovementRow[]>`
          SELECT
            currency_id,
            COALESCE(SUM(amount) FILTER (WHERE direction = 'PAYOUT'), 0)::numeric(18,4)::text AS receipts,
            COALESCE(SUM(amount) FILTER (WHERE direction = 'RECEIPT'), 0)::numeric(18,4)::text AS payouts
          FROM payments
          WHERE method = 'CASH'
            AND cancelled_at > ${lastApproved.countedAt}::timestamptz
            AND cancelled_at <= ${asOf}::timestamptz
            AND created_at <= ${lastApproved.countedAt}::timestamptz
            AND paid_at <= ${lastApproved.countedAt}::timestamptz
          GROUP BY currency_id
        `
      : [];
    const reversalMap = new Map(reversals.map((r) => [r.currency_id, r]));

    // Vouchers that were part of the last count and voided since then: swap their two legs
    const voucherReversals = lastApproved
      ? await this.prisma.$queryRaw<CashMovementRow[]>`
          WITH voided AS (
            SELECT from_currency_id, from_amount, to_currency_id, to_amount
            FROM exchange_vouchers
            WHERE status = 'VOIDED' AND affects_cash_vault = true
              AND voided_at > ${lastApproved.countedAt}::timestamptz
              AND voided_at <= ${asOf}::timestamptz
              AND created_at <= ${lastApproved.countedAt}::timestamptz
          ),
          legs AS (
            SELECT to_currency_id AS currency_id, to_amount AS inflow, 0::numeric(18,4) AS outflow FROM voided
            UNION ALL
            SELECT from_currency_id AS currency_id, 0::numeric(18,4) AS inflow, from_amount AS outflow FROM voided
          )
          SELECT
            currency_id,
            COALESCE(SUM(inflow), 0)::numeric(18,4)::text AS receipts,
            COALESCE(SUM(outflow), 0)::numeric(18,4)::text AS payouts
          FROM legs
          GROUP BY currency_id
        `
      : [];
    const voucherReversalMap = new Map(voucherReversals.map((r) => [r.currency_id, r]));

    const movementMap = new Map(movements.map((m) => [m.currency_id, m]));
    const voucherMap = new Map(voucherFlows.map((v) => [v.currency_id, v]));

    const items = currencies.map((c) => {
      const opening = baselineMap.get(c.id) ?? new Prisma.Decimal(0);
      const mv = movementMap.get(c.id);
      const vf = voucherMap.get(c.id);
      const rv = reversalMap.get(c.id);
      const vr = voucherReversalMap.get(c.id);
      const receipts = new Prisma.Decimal(mv?.receipts ?? '0')
        .plus(vf?.receipts ?? '0')
        .plus(rv?.receipts ?? '0')
        .plus(vr?.receipts ?? '0');
      const payouts = new Prisma.Decimal(mv?.payouts ?? '0')
        .plus(vf?.payouts ?? '0')
        .plus(rv?.payouts ?? '0')
        .plus(vr?.payouts ?? '0');
      const expected = opening.plus(receipts).minus(payouts);

      return {
        currencyId: c.id,
        currencyCode: c.code,
        currencyName: c.name,
        currencySymbol: c.symbol,
        decimalPlaces: c.decimalPlaces,
        openingBaseline: opening,
        cashReceipts: receipts,
        cashPayouts: payouts,
        expectedAmount: expected,
      };
    });

    return {
      asOf,
      baselineCount: lastApproved
        ? {
            id: lastApproved.id,
            referenceNo: lastApproved.referenceNo,
            countedAt: lastApproved.countedAt,
          }
        : null,
      items,
    };
  }

  async getPreview() {
    const snap = await this.computeExpectedSnapshot(new Date());
    return {
      asOf: snap.asOf.toISOString(),
      baselineCount: snap.baselineCount
        ? {
            id: snap.baselineCount.id,
            referenceNo: snap.baselineCount.referenceNo,
            countedAt: snap.baselineCount.countedAt.toISOString(),
          }
        : null,
      items: snap.items.map((i) => ({
        currencyId: i.currencyId,
        currencyCode: i.currencyCode,
        currencyName: i.currencyName,
        currencySymbol: i.currencySymbol,
        decimalPlaces: i.decimalPlaces,
        openingBaseline: i.openingBaseline.toFixed(4),
        cashReceipts: i.cashReceipts.toFixed(4),
        cashPayouts: i.cashPayouts.toFixed(4),
        expectedAmount: i.expectedAmount.toFixed(4),
      })),
    };
  }

  /** Drawer movement between two instants. The caller sends its own day boundaries, so no time zone is assumed. */
  async getDailyReport(query: DailyReportDto) {
    const from = new Date(query.from);
    const now = new Date();
    const to = new Date(Math.min(new Date(query.to).getTime(), now.getTime()));
    if (from > to) {
      throw new BadRequestException('الفترة غير صحيحة');
    }

    const [opening, closing, moves, counts] = await Promise.all([
      this.computeExpectedSnapshot(new Date(from.getTime() - 1)),
      this.computeExpectedSnapshot(to),
      // Entries cancelled within the period are left out; earlier ones cancelled within it are reversals
      this.prisma.$queryRaw<{ currency_id: string; kind: string; total: string }[]>`
        WITH cash AS (
          SELECT currency_id, amount,
            CASE WHEN direction = 'RECEIPT' THEN 'receipts' ELSE 'payouts' END AS kind,
            paid_at AS moved_at, cancelled_at AS undone_at
          FROM payments WHERE method = 'CASH'
          UNION ALL
          SELECT from_currency_id, from_amount, 'exchangeIn', created_at, voided_at
          FROM exchange_vouchers WHERE affects_cash_vault = true
          UNION ALL
          SELECT to_currency_id, to_amount, 'exchangeOut', created_at, voided_at
          FROM exchange_vouchers WHERE affects_cash_vault = true
        )
        SELECT currency_id, kind, SUM(amount)::numeric(18,4)::text AS total
        FROM cash
        WHERE moved_at >= ${from}::timestamptz AND moved_at <= ${to}::timestamptz
          AND (undone_at IS NULL OR undone_at > ${to}::timestamptz)
        GROUP BY currency_id, kind
        UNION ALL
        SELECT currency_id, 'reversals',
          SUM(CASE WHEN kind IN ('receipts', 'exchangeIn') THEN -amount ELSE amount END)::numeric(18,4)::text
        FROM cash
        WHERE moved_at < ${from}::timestamptz
          AND undone_at >= ${from}::timestamptz AND undone_at <= ${to}::timestamptz
        GROUP BY currency_id
      `,
      this.prisma.cashCount.findMany({
        where: { status: { not: CashCountStatus.VOIDED }, countedAt: { gte: from, lte: to } },
        orderBy: { countedAt: 'asc' },
        include: {
          createdBy: { select: { fullName: true } },
          items: {
            include: { currency: { select: { code: true, decimalPlaces: true } } },
            orderBy: { currency: { code: 'asc' } },
          },
        },
      }),
    ]);

    const zero = new Prisma.Decimal(0);
    const openingMap = new Map(opening.items.map((i) => [i.currencyId, i.expectedAmount]));

    const currencies = closing.items.map((c) => {
      const total = (kind: string) =>
        new Prisma.Decimal(
          moves.find((m) => m.currency_id === c.currencyId && m.kind === kind)?.total ?? 0,
        );
      const start = openingMap.get(c.currencyId) ?? zero;
      const receipts = total('receipts');
      const payouts = total('payouts');
      const exchangeIn = total('exchangeIn');
      const exchangeOut = total('exchangeOut');
      const reversals = total('reversals');
      // Only an approved count resets the drawer, so only its difference moves the balance
      const countDifference = counts
        .filter((n) => n.status === CashCountStatus.APPROVED)
        .flatMap((n) => n.items)
        .filter((i) => i.currencyId === c.currencyId)
        .reduce((sum, i) => sum.plus(i.varianceAmount), zero);
      // Normally zero. Not zero when an offline entry dated before a count arrived after it
      const other = c.expectedAmount
        .minus(start)
        .minus(receipts)
        .plus(payouts)
        .minus(exchangeIn)
        .plus(exchangeOut)
        .minus(reversals)
        .minus(countDifference);

      return {
        currencyId: c.currencyId,
        currencyCode: c.currencyCode,
        decimalPlaces: c.decimalPlaces,
        opening: start.toFixed(4),
        receipts: receipts.toFixed(4),
        payouts: payouts.toFixed(4),
        exchangeIn: exchangeIn.toFixed(4),
        exchangeOut: exchangeOut.toFixed(4),
        reversals: reversals.toFixed(4),
        countDifference: countDifference.toFixed(4),
        other: other.toFixed(4),
        closing: c.expectedAmount.toFixed(4),
      };
    });

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      currencies,
      counts: counts.map((n) => ({
        id: n.id,
        referenceNo: n.referenceNo,
        status: n.status,
        countedAt: n.countedAt.toISOString(),
        createdBy: n.createdBy.fullName,
        items: n.items.map((i) => ({
          currencyCode: i.currency.code,
          decimalPlaces: i.currency.decimalPlaces,
          expected: i.expectedAmount.toFixed(4),
          actual: i.actualAmount.toFixed(4),
          variance: i.varianceAmount.toFixed(4),
        })),
      })),
    };
  }

  async list(query: QueryCashCountsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CashCountWhereInput = {
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.cashCount.findMany({
        where,
        skip,
        take: limit,
        orderBy: { countedAt: 'desc' },
        include: {
          baselineCount: { select: { id: true, referenceNo: true, countedAt: true } },
          createdBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
          voidedBy: { select: { id: true, fullName: true } },
          items: {
            include: {
              currency: {
                select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true },
              },
            },
            orderBy: { currency: { code: 'asc' } },
          },
        },
      }),
      this.prisma.cashCount.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const count = await this.prisma.cashCount.findUnique({
      where: { id },
      include: {
        baselineCount: { select: { id: true, referenceNo: true, countedAt: true } },
        createdBy: { select: { id: true, fullName: true } },
        approvedBy: { select: { id: true, fullName: true } },
        voidedBy: { select: { id: true, fullName: true } },
        items: {
          include: {
            currency: {
              select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true },
            },
          },
          orderBy: { currency: { code: 'asc' } },
        },
      },
    });
    if (!count) {
      throw new NotFoundException('Cash count not found');
    }
    return count;
  }

  async create(dto: CreateCashCountDto, actorId: string, ipAddress?: string) {
    const seen = new Set<string>();
    for (const item of dto.items) {
      if (seen.has(item.currencyId)) {
        throw new BadRequestException('Duplicate currency in cash count');
      }
      seen.add(item.currencyId);
    }

    const now = new Date();
    const snap = await this.computeExpectedSnapshot(now);
    const snapMap = new Map(snap.items.map((i) => [i.currencyId, i]));

    for (const item of dto.items) {
      if (!snapMap.has(item.currencyId)) {
        throw new BadRequestException(`Currency ${item.currencyId} is not active or does not exist`);
      }
    }

    const approveNow = Boolean(dto.approveImmediately);
    const referenceNo = this.generateReferenceNo('JRD');

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.cashCount.create({
        data: {
          referenceNo,
          status: approveNow ? CashCountStatus.APPROVED : CashCountStatus.DRAFT,
          countedAt: now,
          baselineCountId: snap.baselineCount?.id ?? null,
          notes: dto.notes?.trim() || null,
          createdById: actorId,
          approvedById: approveNow ? actorId : null,
          approvedAt: approveNow ? now : null,
          items: {
            create: dto.items.map((input) => {
              const expectedRow = snapMap.get(input.currencyId)!;
              const actual = new Prisma.Decimal(input.actualAmount.toString()).toDecimalPlaces(4);
              const variance = actual.minus(expectedRow.expectedAmount).toDecimalPlaces(4);
              const varianceType = variance.isZero()
                ? CashCountVarianceType.MATCHED
                : variance.gt(0)
                  ? CashCountVarianceType.SURPLUS
                  : CashCountVarianceType.SHORTAGE;

              return {
                currencyId: input.currencyId,
                openingBaseline: expectedRow.openingBaseline,
                cashReceipts: expectedRow.cashReceipts,
                cashPayouts: expectedRow.cashPayouts,
                expectedAmount: expectedRow.expectedAmount,
                actualAmount: actual,
                varianceAmount: variance,
                varianceType,
                notes: input.notes?.trim() || null,
              };
            }),
          },
        },
        include: {
          baselineCount: { select: { id: true, referenceNo: true, countedAt: true } },
          createdBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
          items: {
            include: {
              currency: {
                select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true },
              },
            },
            orderBy: { currency: { code: 'asc' } },
          },
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'CashCount',
          entityId: created.id,
          action: approveNow ? 'CREATE_AND_APPROVE' : 'CREATE',
          afterData: {
            referenceNo: created.referenceNo,
            status: created.status,
            items: created.items.map((i) => ({
              currency: i.currency.code,
              expected: i.expectedAmount.toString(),
              actual: i.actualAmount.toString(),
              variance: i.varianceAmount.toString(),
              varianceType: i.varianceType,
            })),
          },
          ipAddress,
        },
        tx,
      );

      return created;
    });
  }

  async approve(id: string, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.cashCount.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Cash count not found');
    }
    if (existing.status !== CashCountStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT cash counts can be approved');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.cashCount.update({
        where: { id },
        data: {
          status: CashCountStatus.APPROVED,
          approvedById: actorId,
          approvedAt: new Date(),
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
          items: {
            include: {
              currency: {
                select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true },
              },
            },
          },
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'CashCount',
          entityId: id,
          action: 'APPROVE',
          beforeData: { status: existing.status },
          afterData: { status: updated.status },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  async voidCount(id: string, dto: VoidCashCountDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.cashCount.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Cash count not found');
    }
    if (existing.status === CashCountStatus.VOIDED) {
      throw new BadRequestException('Cash count is already voided');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.cashCount.update({
        where: { id },
        data: {
          status: CashCountStatus.VOIDED,
          voidReason: dto.reason.trim(),
          voidedById: actorId,
          voidedAt: new Date(),
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'CashCount',
          entityId: id,
          action: 'VOID',
          beforeData: { status: existing.status },
          afterData: { status: updated.status, reason: dto.reason.trim() },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  private generateReferenceNo(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${rand}`;
  }
}