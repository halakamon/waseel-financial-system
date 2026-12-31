import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountEntryDirection,
  AccountEntryStatus,
  AccountEntryType,
  FeeDirection,
  PaymentDirection,
  Prisma,
  SettlementMode,
  TransferStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateAccountEntryDto } from './dto/create-account-entry.dto';
import { DepositCustodyDto } from './dto/deposit-custody.dto';
import {
  QueryAccountEntriesDto,
  QueryDhimamOverviewDto,
  QueryUnclaimedDto,
} from './dto/query-dhimam.dto';
import { VoidAccountEntryDto } from './dto/void-account-entry.dto';

interface OverviewRow {
  party_id: string;
  party_code: string;
  party_name: string;
  party_type: string;
  currency_id: string;
  currency_code: string;
  currency_symbol: string;
  decimal_places: number;
  net_balance: string;
  unclaimed_held: string;
  unclaimed_count: number;
}

interface UnclaimedTransferRow {
  id: string;
  reference_no: string;
  recorded_at: Date;
  status: TransferStatus;
  sender_party_id: string;
  sender_party_code: string;
  sender_party_name: string;
  receiver_party_id: string;
  receiver_party_code: string;
  receiver_party_name: string;
  sender_person_party_id: string | null;
  sender_person_party_code: string | null;
  sender_person_party_name: string | null;
  receiver_person_party_id: string | null;
  receiver_person_party_code: string | null;
  receiver_person_party_name: string | null;
  sender_full_name: string | null;
  receiver_full_name: string | null;
  receiver_phone: string | null;
  receiver_national_id: string | null;
  currency_id: string;
  currency_code: string;
  currency_symbol: string;
  decimal_places: number;
  amount: string;
  receiver_due: string;
  paid_cash: string;
  deposited_to_account: string;
  remaining_unclaimed: string;
  notes: string | null;
}

interface LockedTransferCustodyRow {
  id: string;
  reference_no: string;
  receiver_party_id: string;
  receiver_person_party_id: string | null;
  receiver_settlement_mode: SettlementMode;
  receiver_currency_id: string;
  receiver_fee_currency_id: string;
  receiver_fee_direction: FeeDirection;
  receiver_amount: string;
  receiver_fee_amount: string;
  applied_rate_to_base: string;
  status: TransferStatus;
}

@Injectable()
export class DhimamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getOverview(query: QueryDhimamOverviewDto) {
    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

    if (query.partyType) {
      conditions.push(Prisma.sql`p.type::text = ${query.partyType}`);
    }
    if (query.currencyId) {
      conditions.push(Prisma.sql`c.id = ${query.currencyId}::uuid`);
    }
    if (!query.includeZero) {
      conditions.push(
        Prisma.sql`(COALESCE(v.net_balance, 0) <> 0 OR COALESCE(u.unclaimed_held, 0) > 0)`,
      );
    }
    if (query.position === 'RECEIVABLE') {
      conditions.push(Prisma.sql`COALESCE(v.net_balance, 0) > 0`);
    } else if (query.position === 'PAYABLE') {
      conditions.push(Prisma.sql`COALESCE(v.net_balance, 0) < 0`);
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      conditions.push(Prisma.sql`(p.name ILIKE ${pattern} OR p.code ILIKE ${pattern})`);
    }

    const whereClause = Prisma.join(conditions, ' AND ');

    const rows = await this.prisma.$queryRaw<OverviewRow[]>`
      WITH cash_payouts AS (
        SELECT
          pa.transfer_id,
          COALESCE(SUM(pa.allocated_amount), 0) AS paid_cash
        FROM payment_allocations pa
        JOIN payments pay ON pay.id = pa.payment_id
        WHERE pay.direction = 'PAYOUT' AND pay.cancelled_at IS NULL
        GROUP BY pa.transfer_id
      ),
      custody_deposits AS (
        SELECT
          ae.transfer_id,
          COALESCE(SUM(ae.amount), 0) AS deposited_amount
        FROM account_entries ae
        WHERE ae.transfer_id IS NOT NULL
          AND ae.entry_type = 'CUSTODY_DEPOSIT'
          AND ae.status = 'POSTED'
        GROUP BY ae.transfer_id
      ),
      unclaimed_per_transfer AS (
        SELECT
          t.receiver_party_id AS party_id,
          t.receiver_currency_id AS currency_id,
          GREATEST(
            0,
            (
              CASE
                WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'BY_SYSTEM'
                  THEN t.receiver_amount + t.receiver_fee_amount
                WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'FOR_SYSTEM'
                  THEN GREATEST(0, t.receiver_amount - t.receiver_fee_amount)
                ELSE t.receiver_amount
              END
            ) - COALESCE(cp.paid_cash, 0) - COALESCE(cd.deposited_amount, 0)
          ) AS remaining_unclaimed
        FROM transfers t
        LEFT JOIN cash_payouts cp ON cp.transfer_id = t.id
        LEFT JOIN custody_deposits cd ON cd.transfer_id = t.id
        WHERE t.status <> 'CANCELLED'
          AND t.receiver_settlement_mode = 'CASH'
      ),
      unclaimed_agg AS (
        SELECT
          party_id,
          currency_id,
          COALESCE(SUM(remaining_unclaimed), 0)::numeric(18,4) AS unclaimed_held,
          COUNT(*) FILTER (WHERE remaining_unclaimed > 0)::int AS unclaimed_count
        FROM unclaimed_per_transfer
        WHERE remaining_unclaimed > 0
        GROUP BY party_id, currency_id
      ),
      pairs AS (
        SELECT party_id, currency_id FROM v_party_balances
        UNION
        SELECT party_id, currency_id FROM unclaimed_agg
      )
      SELECT
        p.id AS party_id,
        p.code AS party_code,
        p.name AS party_name,
        p.type::text AS party_type,
        c.id AS currency_id,
        c.code AS currency_code,
        c.symbol AS currency_symbol,
        c.decimal_places,
        COALESCE(v.net_balance, 0)::numeric(18,4)::text AS net_balance,
        COALESCE(u.unclaimed_held, 0)::numeric(18,4)::text AS unclaimed_held,
        COALESCE(u.unclaimed_count, 0)::int AS unclaimed_count
      FROM pairs pr
      JOIN parties p ON p.id = pr.party_id
      JOIN currencies c ON c.id = pr.currency_id
      LEFT JOIN v_party_balances v ON v.party_id = pr.party_id AND v.currency_id = pr.currency_id
      LEFT JOIN unclaimed_agg u ON u.party_id = pr.party_id AND u.currency_id = pr.currency_id
      WHERE ${whereClause}
      ORDER BY c.code ASC, p.type ASC, ABS(COALESCE(v.net_balance, 0)) DESC, p.name ASC
    `;

    const totalsMap = new Map<
      string,
      {
        currencyId: string;
        currencyCode: string;
        currencySymbol: string;
        decimalPlaces: number;
        officesReceivables: Prisma.Decimal;
        officesPayables: Prisma.Decimal;
        officesNet: Prisma.Decimal;
        peopleReceivables: Prisma.Decimal;
        peoplePayables: Prisma.Decimal;
        peopleNet: Prisma.Decimal;
        totalUnclaimedHeld: Prisma.Decimal;
        totalUnclaimedCount: number;
      }
    >();

    const items = rows.map((row) => {
      const net = new Prisma.Decimal(row.net_balance);
      const unclaimed = new Prisma.Decimal(row.unclaimed_held);
      // Because unclaimed transfers are credited (-amount) to the holding office,
      // adding unclaimed back reveals the office's own net balance separate from held custody.
      const own = net.plus(unclaimed);

      let agg = totalsMap.get(row.currency_id);
      if (!agg) {
        agg = {
          currencyId: row.currency_id,
          currencyCode: row.currency_code,
          currencySymbol: row.currency_symbol,
          decimalPlaces: row.decimal_places,
          officesReceivables: new Prisma.Decimal(0),
          officesPayables: new Prisma.Decimal(0),
          officesNet: new Prisma.Decimal(0),
          peopleReceivables: new Prisma.Decimal(0),
          peoplePayables: new Prisma.Decimal(0),
          peopleNet: new Prisma.Decimal(0),
          totalUnclaimedHeld: new Prisma.Decimal(0),
          totalUnclaimedCount: 0,
        };
        totalsMap.set(row.currency_id, agg);
      }

      if (row.party_type === 'INDIVIDUAL') {
        if (net.gt(0)) agg.peopleReceivables = agg.peopleReceivables.plus(net);
        if (net.lt(0)) agg.peoplePayables = agg.peoplePayables.plus(net.abs());
        agg.peopleNet = agg.peopleNet.plus(net);
      } else {
        if (net.gt(0)) agg.officesReceivables = agg.officesReceivables.plus(net);
        if (net.lt(0)) agg.officesPayables = agg.officesPayables.plus(net.abs());
        agg.officesNet = agg.officesNet.plus(net);
      }
      agg.totalUnclaimedHeld = agg.totalUnclaimedHeld.plus(unclaimed);
      agg.totalUnclaimedCount += row.unclaimed_count;

      return {
        partyId: row.party_id,
        partyCode: row.party_code,
        partyName: row.party_name,
        partyType: row.party_type,
        currencyId: row.currency_id,
        currencyCode: row.currency_code,
        currencySymbol: row.currency_symbol,
        decimalPlaces: row.decimal_places,
        netBalance: net.toFixed(4),
        position: net.gt(0) ? 'RECEIVABLE' : net.lt(0) ? 'PAYABLE' : 'SETTLED',
        unclaimedHeld: unclaimed.toFixed(4),
        unclaimedCount: row.unclaimed_count,
        ownBalance: own.toFixed(4),
        ownPosition: own.gt(0) ? 'RECEIVABLE' : own.lt(0) ? 'PAYABLE' : 'SETTLED',
      };
    });

    return {
      items,
      totalsByCurrency: Array.from(totalsMap.values()).map((t) => ({
        currencyId: t.currencyId,
        currencyCode: t.currencyCode,
        currencySymbol: t.currencySymbol,
        decimalPlaces: t.decimalPlaces,
        officesReceivables: t.officesReceivables.toFixed(4),
        officesPayables: t.officesPayables.toFixed(4),
        officesNet: t.officesNet.toFixed(4),
        peopleReceivables: t.peopleReceivables.toFixed(4),
        peoplePayables: t.peoplePayables.toFixed(4),
        peopleNet: t.peopleNet.toFixed(4),
        totalUnclaimedHeld: t.totalUnclaimedHeld.toFixed(4),
        totalUnclaimedCount: t.totalUnclaimedCount,
      })),
    };
  }

  async getUnclaimedTransfers(query: QueryUnclaimedDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const offset = (page - 1) * limit;

    const conditions: Prisma.Sql[] = [
      Prisma.sql`t.status <> 'CANCELLED'`,
      Prisma.sql`t.receiver_settlement_mode = 'CASH'`,
    ];

    if (query.officePartyId) {
      conditions.push(Prisma.sql`t.receiver_party_id = ${query.officePartyId}::uuid`);
    }
    if (query.personPartyId) {
      conditions.push(Prisma.sql`t.receiver_person_party_id = ${query.personPartyId}::uuid`);
    }
    if (query.currencyId) {
      conditions.push(Prisma.sql`t.receiver_currency_id = ${query.currencyId}::uuid`);
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      conditions.push(
        Prisma.sql`(
          t.reference_no ILIKE ${pattern}
          OR COALESCE(t.receiver_full_name, '') ILIKE ${pattern}
          OR COALESCE(t.sender_full_name, '') ILIKE ${pattern}
          OR rp.name ILIKE ${pattern}
        )`,
      );
    }

    const whereClause = Prisma.join(conditions, ' AND ');

    const [rows, countRows] = await Promise.all([
      this.prisma.$queryRaw<UnclaimedTransferRow[]>`
        WITH cash_payouts AS (
          SELECT pa.transfer_id, COALESCE(SUM(pa.allocated_amount), 0) AS paid_cash
          FROM payment_allocations pa
          JOIN payments pay ON pay.id = pa.payment_id
          WHERE pay.direction = 'PAYOUT' AND pay.cancelled_at IS NULL
          GROUP BY pa.transfer_id
        ),
        custody_deposits AS (
          SELECT ae.transfer_id, COALESCE(SUM(ae.amount), 0) AS deposited_amount
          FROM account_entries ae
          WHERE ae.transfer_id IS NOT NULL
            AND ae.entry_type = 'CUSTODY_DEPOSIT'
            AND ae.status = 'POSTED'
          GROUP BY ae.transfer_id
        ),
        base AS (
          SELECT
            t.id,
            t.reference_no,
            t.recorded_at,
            t.status,
            sp.id AS sender_party_id,
            sp.code AS sender_party_code,
            sp.name AS sender_party_name,
            rp.id AS receiver_party_id,
            rp.code AS receiver_party_code,
            rp.name AS receiver_party_name,
            spp.id AS sender_person_party_id,
            spp.code AS sender_person_party_code,
            spp.name AS sender_person_party_name,
            rpp.id AS receiver_person_party_id,
            rpp.code AS receiver_person_party_code,
            rpp.name AS receiver_person_party_name,
            t.sender_full_name,
            t.receiver_full_name,
            t.receiver_phone,
            t.receiver_national_id,
            c.id AS currency_id,
            c.code AS currency_code,
            c.symbol AS currency_symbol,
            c.decimal_places,
            t.receiver_amount AS amount,
            (
              CASE
                WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'BY_SYSTEM'
                  THEN t.receiver_amount + t.receiver_fee_amount
                WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'FOR_SYSTEM'
                  THEN GREATEST(0, t.receiver_amount - t.receiver_fee_amount)
                ELSE t.receiver_amount
              END
            ) AS receiver_due,
            COALESCE(cp.paid_cash, 0) AS paid_cash,
            COALESCE(cd.deposited_amount, 0) AS deposited_to_account,
            t.notes
          FROM transfers t
          JOIN parties sp ON sp.id = t.sender_party_id
          JOIN parties rp ON rp.id = t.receiver_party_id
          LEFT JOIN parties spp ON spp.id = t.sender_person_party_id
          LEFT JOIN parties rpp ON rpp.id = t.receiver_person_party_id
          JOIN currencies c ON c.id = t.receiver_currency_id
          LEFT JOIN cash_payouts cp ON cp.transfer_id = t.id
          LEFT JOIN custody_deposits cd ON cd.transfer_id = t.id
          WHERE ${whereClause}
        )
        SELECT
          id,
          reference_no,
          recorded_at,
          status,
          sender_party_id,
          sender_party_code,
          sender_party_name,
          receiver_party_id,
          receiver_party_code,
          receiver_party_name,
          sender_person_party_id,
          sender_person_party_code,
          sender_person_party_name,
          receiver_person_party_id,
          receiver_person_party_code,
          receiver_person_party_name,
          sender_full_name,
          receiver_full_name,
          receiver_phone,
          receiver_national_id,
          currency_id,
          currency_code,
          currency_symbol,
          decimal_places,
          amount::numeric(18,4)::text AS amount,
          receiver_due::numeric(18,4)::text AS receiver_due,
          paid_cash::numeric(18,4)::text AS paid_cash,
          deposited_to_account::numeric(18,4)::text AS deposited_to_account,
          (receiver_due - paid_cash - deposited_to_account)::numeric(18,4)::text AS remaining_unclaimed,
          notes
        FROM base
        WHERE (receiver_due - paid_cash - deposited_to_account) > 0
        ORDER BY recorded_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
      this.prisma.$queryRaw<Array<{ total: number }>>`
        WITH cash_payouts AS (
          SELECT pa.transfer_id, COALESCE(SUM(pa.allocated_amount), 0) AS paid_cash
          FROM payment_allocations pa
          JOIN payments pay ON pay.id = pa.payment_id
          WHERE pay.direction = 'PAYOUT' AND pay.cancelled_at IS NULL
          GROUP BY pa.transfer_id
        ),
        custody_deposits AS (
          SELECT ae.transfer_id, COALESCE(SUM(ae.amount), 0) AS deposited_amount
          FROM account_entries ae
          WHERE ae.transfer_id IS NOT NULL
            AND ae.entry_type = 'CUSTODY_DEPOSIT'
            AND ae.status = 'POSTED'
          GROUP BY ae.transfer_id
        )
        SELECT COUNT(*)::int AS total
        FROM transfers t
        JOIN parties rp ON rp.id = t.receiver_party_id
        LEFT JOIN cash_payouts cp ON cp.transfer_id = t.id
        LEFT JOIN custody_deposits cd ON cd.transfer_id = t.id
        WHERE ${whereClause}
          AND (
            (
              CASE
                WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'BY_SYSTEM'
                  THEN t.receiver_amount + t.receiver_fee_amount
                WHEN t.receiver_fee_currency_id = t.receiver_currency_id AND t.receiver_fee_amount > 0 AND t.receiver_fee_direction = 'FOR_SYSTEM'
                  THEN GREATEST(0, t.receiver_amount - t.receiver_fee_amount)
                ELSE t.receiver_amount
              END
            ) - COALESCE(cp.paid_cash, 0) - COALESCE(cd.deposited_amount, 0)
          ) > 0
      `,
    ]);

    const total = countRows[0]?.total ?? 0;

    return {
      items: rows.map((r) => ({
        id: r.id,
        referenceNo: r.reference_no,
        recordedAt: r.recorded_at,
        status: r.status,
        senderParty: { id: r.sender_party_id, code: r.sender_party_code, name: r.sender_party_name },
        receiverParty: { id: r.receiver_party_id, code: r.receiver_party_code, name: r.receiver_party_name },
        senderPersonParty: r.sender_person_party_id
          ? {
              id: r.sender_person_party_id,
              code: r.sender_person_party_code!,
              name: r.sender_person_party_name!,
            }
          : null,
        receiverPersonParty: r.receiver_person_party_id
          ? {
              id: r.receiver_person_party_id,
              code: r.receiver_person_party_code!,
              name: r.receiver_person_party_name!,
            }
          : null,
        senderFullName: r.sender_full_name,
        receiverFullName: r.receiver_full_name,
        receiverPhone: r.receiver_phone,
        receiverNationalId: r.receiver_national_id,
        currency: {
          id: r.currency_id,
          code: r.currency_code,
          symbol: r.currency_symbol,
          decimalPlaces: r.decimal_places,
        },
        amount: r.amount,
        receiverTotalDue: r.receiver_due,
        paidCash: r.paid_cash,
        depositedToAccount: r.deposited_to_account,
        remainingUnclaimed: r.remaining_unclaimed,
        notes: r.notes,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async listEntries(query: QueryAccountEntriesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.AccountEntryWhereInput = {
      ...(query.entryType ? { entryType: query.entryType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.currencyId ? { currencyId: query.currencyId } : {}),
      AND: [
        ...(query.partyId
          ? [{ OR: [{ partyId: query.partyId }, { counterpartyId: query.partyId }] }]
          : []),
        ...(query.search?.trim()
          ? [
              {
                OR: [
                  { referenceNo: { contains: query.search.trim(), mode: 'insensitive' as const } },
                  { notes: { contains: query.search.trim(), mode: 'insensitive' as const } },
                  { party: { name: { contains: query.search.trim(), mode: 'insensitive' as const } } },
                  { counterparty: { name: { contains: query.search.trim(), mode: 'insensitive' as const } } },
                ],
              },
            ]
          : []),
      ],
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.accountEntry.findMany({
        where,
        skip,
        take: limit,
        orderBy: { recordedAt: 'desc' },
        include: {
          party: { select: { id: true, code: true, name: true, type: true } },
          counterparty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          transfer: {
            select: {
              id: true,
              referenceNo: true,
              senderFullName: true,
              receiverFullName: true,
            },
          },
          createdBy: { select: { id: true, fullName: true } },
          voidedBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.accountEntry.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async createEntry(dto: CreateAccountEntryDto, actorId: string, ipAddress?: string) {
    const isTransfer = dto.entryType === AccountEntryType.DHIMMA_TRANSFER;
    if (isTransfer) {
      if (!dto.counterpartyId) {
        throw new BadRequestException('Counterparty is required for a dhimma-to-dhimma transfer');
      }
      if (dto.partyId === dto.counterpartyId) {
        throw new BadRequestException('Source and destination parties must be distinct');
      }
    }

    const [party, counterparty, rateToBase] = await Promise.all([
      this.prisma.party.findUnique({ where: { id: dto.partyId } }),
      isTransfer && dto.counterpartyId
        ? this.prisma.party.findUnique({ where: { id: dto.counterpartyId } })
        : Promise.resolve(null),
      this.resolveRateToBase(dto.currencyId),
    ]);

    if (!party || !party.isActive) {
      throw new BadRequestException('Primary party not found or inactive');
    }
    if (isTransfer && (!counterparty || !counterparty.isActive)) {
      throw new BadRequestException('Destination party not found or inactive');
    }

    const amount = new Prisma.Decimal(dto.amount.toString());
    const baseEquivalentAmount = rateToBase.gt(0)
      ? amount.div(rateToBase).toDecimalPlaces(4)
      : new Prisma.Decimal(0);
    const prefix =
      dto.entryType === AccountEntryType.OPENING_BALANCE
        ? 'OPN'
        : dto.entryType === AccountEntryType.DHIMMA_TRANSFER
          ? 'DTR'
          : 'DHM';
    const referenceNo = this.generateReferenceNo(prefix);

    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.accountEntry.create({
        data: {
          referenceNo,
          entryType: dto.entryType,
          direction: isTransfer
            ? AccountEntryDirection.RECEIVABLE
            : (dto.direction ?? AccountEntryDirection.RECEIVABLE),
          status: AccountEntryStatus.POSTED,
          partyId: dto.partyId,
          counterpartyId: isTransfer ? dto.counterpartyId! : null,
          currencyId: dto.currencyId,
          amount,
          appliedRateToBase: rateToBase,
          baseEquivalentAmount,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          recordedAt: dto.recordedAt ? new Date(dto.recordedAt) : new Date(),
          notes: dto.notes?.trim() || null,
          createdById: actorId,
        },
        include: {
          party: { select: { id: true, code: true, name: true, type: true } },
          counterparty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          createdBy: { select: { id: true, fullName: true } },
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'AccountEntry',
          entityId: entry.id,
          action: 'CREATE',
          afterData: {
            referenceNo: entry.referenceNo,
            entryType: entry.entryType,
            direction: entry.direction,
            partyId: entry.partyId,
            counterpartyId: entry.counterpartyId,
            currencyId: entry.currencyId,
            amount: entry.amount.toString(),
          },
          ipAddress,
        },
        tx,
      );

      return entry;
    });
  }

  async depositCustodyToPerson(
    transferId: string,
    dto: DepositCustodyDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const targetPerson = await this.prisma.party.findUnique({ where: { id: dto.personPartyId } });
    if (!targetPerson || !targetPerson.isActive) {
      throw new BadRequestException('Target person party not found or inactive');
    }

    return this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<LockedTransferCustodyRow[]>`
        SELECT
          id,
          reference_no,
          receiver_party_id,
          receiver_person_party_id,
          receiver_settlement_mode,
          receiver_currency_id,
          receiver_fee_currency_id,
          receiver_fee_direction,
          receiver_amount::text,
          receiver_fee_amount::text,
          applied_rate_to_base::text,
          status
        FROM transfers
        WHERE id = ${transferId}::uuid
        FOR UPDATE
      `;

      const transfer = lockedRows[0];
      if (!transfer) {
        throw new NotFoundException('Transfer not found');
      }
      if (transfer.status === TransferStatus.CANCELLED) {
        throw new BadRequestException('Cannot deposit a cancelled transfer');
      }
      if (transfer.receiver_settlement_mode !== SettlementMode.CASH) {
        throw new BadRequestException('Transfer was already credited directly to a person account');
      }
      if (transfer.receiver_party_id === dto.personPartyId) {
        throw new BadRequestException('Target person account must differ from the holding office');
      }

      const [payoutAgg, custodyAgg] = await Promise.all([
        tx.paymentAllocation.aggregate({
          where: { transferId: transfer.id, payment: { direction: PaymentDirection.PAYOUT, cancelledAt: null } },
          _sum: { allocatedAmount: true },
        }),
        tx.accountEntry.aggregate({
          where: {
            transferId: transfer.id,
            entryType: AccountEntryType.CUSTODY_DEPOSIT,
            status: AccountEntryStatus.POSTED,
          },
          _sum: { amount: true },
        }),
      ]);

      const principal = new Prisma.Decimal(transfer.receiver_amount);
      const fee = new Prisma.Decimal(transfer.receiver_fee_amount);
      const sameCurrencyFee = transfer.receiver_fee_currency_id === transfer.receiver_currency_id && fee.gt(0);
      const receiverDue = sameCurrencyFee
        ? transfer.receiver_fee_direction === FeeDirection.BY_SYSTEM
          ? principal.plus(fee)
          : Prisma.Decimal.max(new Prisma.Decimal(0), principal.minus(fee))
        : principal;

      const paidCash = payoutAgg._sum.allocatedAmount ?? new Prisma.Decimal(0);
      const deposited = custodyAgg._sum.amount ?? new Prisma.Decimal(0);
      const alreadyCovered = paidCash.plus(deposited);
      const remaining = receiverDue.minus(alreadyCovered);

      if (remaining.lte(0)) {
        throw new BadRequestException('Transfer has no remaining unclaimed balance');
      }

      const depositAmount = dto.amount
        ? new Prisma.Decimal(dto.amount.toString())
        : remaining;

      if (depositAmount.gt(remaining)) {
        throw new BadRequestException(
          `Deposit amount (${depositAmount.toFixed(4)}) exceeds remaining unclaimed balance (${remaining.toFixed(4)})`,
        );
      }

      const rateToBase = await this.resolveRateToBase(transfer.receiver_currency_id);
      const baseEquivalentAmount = rateToBase.gt(0)
        ? depositAmount.div(rateToBase).toDecimalPlaces(4)
        : new Prisma.Decimal(0);
      const referenceNo = this.generateReferenceNo('CST');

      const entry = await tx.accountEntry.create({
        data: {
          referenceNo,
          entryType: AccountEntryType.CUSTODY_DEPOSIT,
          direction: AccountEntryDirection.RECEIVABLE,
          status: AccountEntryStatus.POSTED,
          partyId: transfer.receiver_party_id,
          counterpartyId: dto.personPartyId,
          transferId: transfer.id,
          currencyId: transfer.receiver_currency_id,
          amount: depositAmount,
          appliedRateToBase: rateToBase,
          baseEquivalentAmount,
          notes:
            dto.notes?.trim() ||
            `إيداع أمانة الحوالة ${transfer.reference_no} في ذمة ${targetPerson.name}`,
          createdById: actorId,
        },
        include: {
          party: { select: { id: true, code: true, name: true, type: true } },
          counterparty: { select: { id: true, code: true, name: true, type: true } },
          currency: { select: { id: true, code: true, symbol: true, decimalPlaces: true } },
          transfer: { select: { id: true, referenceNo: true } },
        },
      });

      const newCovered = alreadyCovered.plus(depositAmount);
      const nextStatus = newCovered.gte(receiverDue)
        ? TransferStatus.PAID
        : TransferStatus.PARTIALLY_PAID;

      await tx.transfer.update({
        where: { id: transfer.id },
        data: {
          status: nextStatus,
          ...(transfer.receiver_person_party_id ? {} : { receiverPersonPartyId: dto.personPartyId }),
        },
      });

      if (nextStatus !== transfer.status) {
        await tx.transferStatusHistory.create({
          data: {
            transferId: transfer.id,
            fromStatus: transfer.status,
            toStatus: nextStatus,
            reason: `Custody deposit ${referenceNo} (${depositAmount.toFixed(4)}) to ${targetPerson.name}`,
            changedById: actorId,
          },
        });
      }

      await this.auditService.record(
        {
          actorId,
          entityType: 'AccountEntry',
          entityId: entry.id,
          action: 'CUSTODY_DEPOSIT',
          afterData: {
            referenceNo,
            transferId: transfer.id,
            fromOfficeId: transfer.receiver_party_id,
            toPersonId: dto.personPartyId,
            amount: depositAmount.toString(),
            nextTransferStatus: nextStatus,
          },
          ipAddress,
        },
        tx,
      );

      return entry;
    });
  }

  async voidEntry(id: string, dto: VoidAccountEntryDto, actorId: string, ipAddress?: string) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          status: AccountEntryStatus;
          entry_type: AccountEntryType;
          transfer_id: string | null;
        }>
      >`
        SELECT id, status, entry_type, transfer_id
        FROM account_entries
        WHERE id = ${id}::uuid
        FOR UPDATE
      `;

      const row = locked[0];
      if (!row) {
        throw new NotFoundException('Account entry not found');
      }
      if (row.status === AccountEntryStatus.VOIDED) {
        throw new BadRequestException('Account entry is already voided');
      }

      // Voiding one side of a conversion would leave the voucher posted and the balances wrong
      const voucher = await tx.exchangeVoucher.findFirst({
        where: { OR: [{ fromEntryId: id }, { toEntryId: id }] },
        select: { referenceNo: true },
      });
      if (voucher) {
        throw new BadRequestException(
          `هذا القيد جزء من سند الصرف ${voucher.referenceNo}، ألغِ السند من صفحة سندات الصرف`,
        );
      }

      const updated = await tx.accountEntry.update({
        where: { id },
        data: {
          status: AccountEntryStatus.VOIDED,
          voidReason: dto.reason.trim(),
          voidedById: actorId,
          voidedAt: new Date(),
        },
      });

      // If voiding a custody deposit, recalculate the linked transfer status
      if (row.entry_type === AccountEntryType.CUSTODY_DEPOSIT && row.transfer_id) {
        const [trf, payoutAgg, custodyAgg] = await Promise.all([
          tx.transfer.findUnique({ where: { id: row.transfer_id } }),
          tx.paymentAllocation.aggregate({
            where: { transferId: row.transfer_id, payment: { direction: PaymentDirection.PAYOUT, cancelledAt: null } },
            _sum: { allocatedAmount: true },
          }),
          tx.accountEntry.aggregate({
            where: {
              transferId: row.transfer_id,
              entryType: AccountEntryType.CUSTODY_DEPOSIT,
              status: AccountEntryStatus.POSTED,
            },
            _sum: { amount: true },
          }),
        ]);

        if (trf && trf.status !== TransferStatus.CANCELLED) {
          const covered = (payoutAgg._sum.allocatedAmount ?? new Prisma.Decimal(0)).plus(
            custodyAgg._sum.amount ?? new Prisma.Decimal(0),
          );
          const nextStatus = covered.gt(0)
            ? TransferStatus.PARTIALLY_PAID
            : TransferStatus.PENDING;

          if (nextStatus !== trf.status) {
            await tx.transfer.update({
              where: { id: trf.id },
              data: { status: nextStatus },
            });
            await tx.transferStatusHistory.create({
              data: {
                transferId: trf.id,
                fromStatus: trf.status,
                toStatus: nextStatus,
                reason: `Custody deposit voided: ${dto.reason.trim()}`,
                changedById: actorId,
              },
            });
          }
        }
      }

      await this.auditService.record(
        {
          actorId,
          entityType: 'AccountEntry',
          entityId: id,
          action: 'VOID',
          beforeData: { status: row.status },
          afterData: { status: AccountEntryStatus.VOIDED, reason: dto.reason.trim() },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  private async resolveRateToBase(currencyId: string): Promise<Prisma.Decimal> {
    const currency = await this.prisma.currency.findUnique({ where: { id: currencyId } });
    if (!currency || !currency.isActive) {
      throw new BadRequestException('Currency not found or inactive');
    }
    if (currency.isBase) {
      return new Prisma.Decimal(1);
    }
    const latest = await this.prisma.exchangeRate.findFirst({
      where: { quoteCurrencyId: currencyId },
      orderBy: { effectiveAt: 'desc' },
    });
    return latest ? latest.rate : new Prisma.Decimal(1);
  }

  private generateReferenceNo(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${rand}`;
  }
}