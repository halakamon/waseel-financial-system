import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { QueryBalancesDto } from './dto/query-balances.dto';
import { QueryStatementDto } from './dto/query-statement.dto';
import { QuerySummaryDto } from './dto/query-summary.dto';

interface BalanceViewRow {
  party_id: string;
  party_code: string;
  party_name: string;
  party_type: string;
  currency_id: string;
  currency_code: string;
  currency_symbol: string;
  net_balance: string;
}

interface StatementRawRow {
  id: string;
  entry_date: Date;
  entry_type: string;
  reference_no: string;
  debit: string;
  credit: string;
  delta: string;
  status: string;
  counterparty_name: string | null;
  sender_full_name: string | null;
  receiver_full_name: string | null;
  notes: string | null;
  voucher_no: string | null;
  voucher_notes: string | null;
  voucher_rate: string | null;
  from_code: string | null;
  from_amount: string | null;
  from_decimals: number | null;
  to_code: string | null;
  to_amount: string | null;
  to_decimals: number | null;
}

interface OpeningBalanceRow {
  opening_balance: string;
}

interface CurrencyBalanceTotalsRow {
  currency_id: string;
  currency_code: string;
  currency_symbol: string;
  total_receivables: string;
  total_payables: string;
  net_position: string;
}

interface TransferSummaryRow {
  currency_id: string;
  transfer_count: number;
  pending_count: number;
  transfer_volume: string;
  total_fees: string;
}

interface FeeSummaryRow {
  currency_id: string;
  fees_for_system: string;
  fees_by_system: string;
  net_fees: string;
}

interface PaymentSummaryRow {
  currency_id: string;
  receipt_count: number;
  receipt_volume: string;
  payout_count: number;
  payout_volume: string;
}

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalances(query: QueryBalancesDto) {
    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

    if (query.partyId) {
      conditions.push(Prisma.sql`v.party_id = ${query.partyId}::uuid`);
    }
    if (query.currencyId) {
      conditions.push(Prisma.sql`v.currency_id = ${query.currencyId}::uuid`);
    }
    if (query.nonZeroOnly !== false) {
      conditions.push(Prisma.sql`v.net_balance <> 0`);
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      conditions.push(
        Prisma.sql`(v.party_name ILIKE ${pattern} OR v.party_code ILIKE ${pattern})`,
      );
    }

    const whereClause = Prisma.join(conditions, ' AND ');

    const rows = await this.prisma.$queryRaw<BalanceViewRow[]>`
      SELECT
        v.party_id,
        v.party_code,
        v.party_name,
        p.type::text AS party_type,
        v.currency_id,
        v.currency_code,
        c.symbol AS currency_symbol,
        v.net_balance::text AS net_balance
      FROM v_party_balances v
      JOIN parties p ON p.id = v.party_id
      JOIN currencies c ON c.id = v.currency_id
      WHERE ${whereClause}
      ORDER BY v.currency_code ASC, ABS(v.net_balance) DESC, v.party_name ASC
    `;

    const totalsMap = new Map<
      string,
      {
        currencyId: string;
        currencyCode: string;
        currencySymbol: string;
        receivables: Prisma.Decimal;
        payables: Prisma.Decimal;
        net: Prisma.Decimal;
      }
    >();

    const items = rows.map((row) => {
      const bal = new Prisma.Decimal(row.net_balance);
      let agg = totalsMap.get(row.currency_id);
      if (!agg) {
        agg = {
          currencyId: row.currency_id,
          currencyCode: row.currency_code,
          currencySymbol: row.currency_symbol,
          receivables: new Prisma.Decimal(0),
          payables: new Prisma.Decimal(0),
          net: new Prisma.Decimal(0),
        };
        totalsMap.set(row.currency_id, agg);
      }

      if (bal.gt(0)) {
        agg.receivables = agg.receivables.plus(bal);
      } else if (bal.lt(0)) {
        agg.payables = agg.payables.plus(bal.abs());
      }
      agg.net = agg.net.plus(bal);

      return {
        partyId: row.party_id,
        partyCode: row.party_code,
        partyName: row.party_name,
        partyType: row.party_type,
        currencyId: row.currency_id,
        currencyCode: row.currency_code,
        currencySymbol: row.currency_symbol,
        netBalance: bal.toFixed(4),
        position: bal.gt(0) ? 'RECEIVABLE' : bal.lt(0) ? 'PAYABLE' : 'SETTLED',
      };
    });

    const totalsByCurrency = Array.from(totalsMap.values()).map((t) => ({
      currencyId: t.currencyId,
      currencyCode: t.currencyCode,
      currencySymbol: t.currencySymbol,
      totalReceivables: t.receivables.toFixed(4),
      totalPayables: t.payables.toFixed(4),
      netPosition: t.net.toFixed(4),
    }));

    return { items, totalsByCurrency };
  }

  /**
   * Account Statement (كشف الحساب):
   *   Positive balance => Receivable (Party owes us / مدين لنا)
   *   Negative balance => Payable    (We owe party  / دائن لنا)
   */
  async getPartyStatement(partyId: string, query: QueryStatementDto) {
    const [party, currency] = await Promise.all([
      this.prisma.party.findUnique({ where: { id: partyId } }),
      this.prisma.currency.findUnique({ where: { id: query.currencyId } }),
    ]);

    if (!party) {
      throw new NotFoundException('Party not found');
    }
    if (!currency) {
      throw new NotFoundException('Currency not found');
    }

    const fromDate = query.from ? new Date(query.from) : null;
    const toDate = query.to ? new Date(query.to) : null;

    let openingBalance = new Prisma.Decimal(0);
    if (fromDate) {
      const openingRows = await this.prisma.$queryRaw<OpeningBalanceRow[]>`
        WITH prior_entries AS (
          SELECT amount AS delta
          FROM transfers
          WHERE (
              CASE
                WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL
                  THEN sender_person_party_id
                ELSE sender_party_id
              END
            ) = ${partyId}::uuid
            AND currency_id = ${query.currencyId}::uuid
            AND status <> 'CANCELLED'
            AND recorded_at < ${fromDate}::timestamptz

          UNION ALL

          SELECT -receiver_amount AS delta
          FROM transfers
          WHERE (
              CASE
                WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL
                  THEN receiver_person_party_id
                ELSE receiver_party_id
              END
            ) = ${partyId}::uuid
            AND receiver_currency_id = ${query.currencyId}::uuid
            AND status <> 'CANCELLED'
            AND recorded_at < ${fromDate}::timestamptz

          UNION ALL

          SELECT CASE WHEN sender_fee_direction = 'FOR_SYSTEM' THEN sender_fee_amount ELSE -sender_fee_amount END AS delta
          FROM transfers
          WHERE sender_fee_amount > 0
            AND sender_fee_currency_id = ${query.currencyId}::uuid
            AND (
              CASE
                WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL
                  THEN sender_person_party_id
                ELSE sender_party_id
              END
            ) = ${partyId}::uuid
            AND status <> 'CANCELLED'
            AND recorded_at < ${fromDate}::timestamptz

          UNION ALL

          SELECT CASE WHEN receiver_fee_direction = 'FOR_SYSTEM' THEN receiver_fee_amount ELSE -receiver_fee_amount END AS delta
          FROM transfers
          WHERE receiver_fee_amount > 0
            AND receiver_fee_currency_id = ${query.currencyId}::uuid
            AND (
              CASE
                WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL
                  THEN receiver_person_party_id
                ELSE receiver_party_id
              END
            ) = ${partyId}::uuid
            AND status <> 'CANCELLED'
            AND recorded_at < ${fromDate}::timestamptz

          UNION ALL

          SELECT
            CASE
              WHEN entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT') THEN amount
              WHEN direction = 'RECEIVABLE' THEN amount
              ELSE -amount
            END AS delta
          FROM account_entries
          WHERE status = 'POSTED'
            AND party_id = ${partyId}::uuid
            AND currency_id = ${query.currencyId}::uuid
            AND recorded_at < ${fromDate}::timestamptz

          UNION ALL

          SELECT -amount AS delta
          FROM account_entries
          WHERE status = 'POSTED'
            AND counterparty_id = ${partyId}::uuid
            AND entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT')
            AND currency_id = ${query.currencyId}::uuid
            AND recorded_at < ${fromDate}::timestamptz

          UNION ALL

          SELECT CASE WHEN direction = 'PAYOUT' THEN amount ELSE -amount END AS delta
          FROM payments
          WHERE party_id = ${partyId}::uuid
            AND currency_id = ${query.currencyId}::uuid
            AND paid_at < ${fromDate}::timestamptz
            AND cancelled_at IS NULL
        )
        SELECT COALESCE(SUM(delta), 0)::numeric(18,4)::text AS opening_balance
        FROM prior_entries
      `;
      openingBalance = new Prisma.Decimal(openingRows[0]?.opening_balance ?? '0');
    }

    const dateConditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];
    if (fromDate) {
      dateConditions.push(Prisma.sql`entry_date >= ${fromDate}::timestamptz`);
    }
    if (toDate) {
      dateConditions.push(Prisma.sql`entry_date <= ${toDate}::timestamptz`);
    }
    const dateWhere = Prisma.join(dateConditions, ' AND ');

    const rawEntries = await this.prisma.$queryRaw<StatementRawRow[]>`
      WITH raw_entries AS (
        SELECT
          t.id::text AS id,
          t.recorded_at AS entry_date,
          'TRANSFER_SENT'::text AS entry_type,
          t.reference_no,
          t.amount AS debit,
          0::numeric(18,4) AS credit,
          t.amount AS delta,
          t.status::text AS status,
          rp.name AS counterparty_name,
          t.sender_full_name,
          t.receiver_full_name,
          t.notes
        FROM transfers t
        JOIN parties rp ON rp.id = t.receiver_party_id
        WHERE (
            CASE
              WHEN t.sender_settlement_mode = 'ACCOUNT' AND t.sender_person_party_id IS NOT NULL
                THEN t.sender_person_party_id
              ELSE t.sender_party_id
            END
          ) = ${partyId}::uuid
          AND t.currency_id = ${query.currencyId}::uuid
          AND t.status <> 'CANCELLED'

        UNION ALL

        SELECT
          t.id::text AS id,
          t.recorded_at AS entry_date,
          'TRANSFER_RECEIVED'::text AS entry_type,
          t.reference_no,
          0::numeric(18,4) AS debit,
          t.receiver_amount AS credit,
          -t.receiver_amount AS delta,
          t.status::text AS status,
          sp.name AS counterparty_name,
          t.sender_full_name,
          t.receiver_full_name,
          t.notes
        FROM transfers t
        JOIN parties sp ON sp.id = t.sender_party_id
        WHERE (
            CASE
              WHEN t.receiver_settlement_mode = 'ACCOUNT' AND t.receiver_person_party_id IS NOT NULL
                THEN t.receiver_person_party_id
              ELSE t.receiver_party_id
            END
          ) = ${partyId}::uuid
          AND t.receiver_currency_id = ${query.currencyId}::uuid
          AND t.status <> 'CANCELLED'

        UNION ALL

        SELECT
          (t.id::text || ':sfee') AS id,
          t.recorded_at AS entry_date,
          CASE
            WHEN t.sender_fee_direction = 'FOR_SYSTEM' THEN 'TRANSFER_FEE_FOR_SYSTEM'::text
            ELSE 'TRANSFER_FEE_BY_SYSTEM'::text
          END AS entry_type,
          t.reference_no,
          CASE WHEN t.sender_fee_direction = 'FOR_SYSTEM' THEN t.sender_fee_amount ELSE 0::numeric(18,4) END AS debit,
          CASE WHEN t.sender_fee_direction = 'BY_SYSTEM' THEN t.sender_fee_amount ELSE 0::numeric(18,4) END AS credit,
          CASE WHEN t.sender_fee_direction = 'FOR_SYSTEM' THEN t.sender_fee_amount ELSE -t.sender_fee_amount END AS delta,
          t.status::text AS status,
          rp.name AS counterparty_name,
          t.sender_full_name,
          t.receiver_full_name,
          t.notes
        FROM transfers t
        JOIN parties rp ON rp.id = t.receiver_party_id
        WHERE t.sender_fee_amount > 0
          AND t.sender_fee_currency_id = ${query.currencyId}::uuid
          AND (
            CASE
              WHEN t.sender_settlement_mode = 'ACCOUNT' AND t.sender_person_party_id IS NOT NULL
                THEN t.sender_person_party_id
              ELSE t.sender_party_id
            END
          ) = ${partyId}::uuid
          AND t.status <> 'CANCELLED'

        UNION ALL

        SELECT
          (t.id::text || ':rfee') AS id,
          t.recorded_at AS entry_date,
          CASE
            WHEN t.receiver_fee_direction = 'FOR_SYSTEM' THEN 'TRANSFER_FEE_FOR_SYSTEM'::text
            ELSE 'TRANSFER_FEE_BY_SYSTEM'::text
          END AS entry_type,
          t.reference_no,
          CASE WHEN t.receiver_fee_direction = 'FOR_SYSTEM' THEN t.receiver_fee_amount ELSE 0::numeric(18,4) END AS debit,
          CASE WHEN t.receiver_fee_direction = 'BY_SYSTEM' THEN t.receiver_fee_amount ELSE 0::numeric(18,4) END AS credit,
          CASE WHEN t.receiver_fee_direction = 'FOR_SYSTEM' THEN t.receiver_fee_amount ELSE -t.receiver_fee_amount END AS delta,
          t.status::text AS status,
          sp.name AS counterparty_name,
          t.sender_full_name,
          t.receiver_full_name,
          t.notes
        FROM transfers t
        JOIN parties sp ON sp.id = t.sender_party_id
        WHERE t.receiver_fee_amount > 0
          AND t.receiver_fee_currency_id = ${query.currencyId}::uuid
          AND (
            CASE
              WHEN t.receiver_settlement_mode = 'ACCOUNT' AND t.receiver_person_party_id IS NOT NULL
                THEN t.receiver_person_party_id
              ELSE t.receiver_party_id
            END
          ) = ${partyId}::uuid
          AND t.status <> 'CANCELLED'

        UNION ALL

        SELECT
          p.id::text AS id,
          p.paid_at AS entry_date,
          CASE WHEN p.direction = 'RECEIPT' THEN 'PAYMENT_RECEIPT' ELSE 'PAYMENT_PAYOUT' END AS entry_type,
          p.reference_no,
          CASE WHEN p.direction = 'PAYOUT' THEN p.amount ELSE 0::numeric(18,4) END AS debit,
          CASE WHEN p.direction = 'RECEIPT' THEN p.amount ELSE 0::numeric(18,4) END AS credit,
          CASE WHEN p.direction = 'PAYOUT' THEN p.amount ELSE -p.amount END AS delta,
          p.method::text AS status,
          NULL::text AS counterparty_name,
          NULL::text AS sender_full_name,
          NULL::text AS receiver_full_name,
          p.notes
        FROM payments p
        WHERE p.party_id = ${partyId}::uuid
          AND p.currency_id = ${query.currencyId}::uuid
          AND p.cancelled_at IS NULL

        UNION ALL

        SELECT
          ae.id::text AS id,
          ae.recorded_at AS entry_date,
          CASE
            WHEN ae.entry_type = 'OPENING_BALANCE' THEN 'OPENING_BALANCE'::text
            WHEN ae.entry_type = 'DIRECT_OBLIGATION' AND ae.direction = 'RECEIVABLE' THEN 'DIRECT_DEBIT'::text
            WHEN ae.entry_type = 'DIRECT_OBLIGATION' AND ae.direction = 'PAYABLE' THEN 'DIRECT_CREDIT'::text
            WHEN ae.entry_type = 'DHIMMA_TRANSFER' THEN 'DHIMMA_TRANSFER_OUT'::text
            ELSE 'CUSTODY_DEPOSIT_OUT'::text
          END AS entry_type,
          ae.reference_no,
          CASE
            WHEN ae.entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT') OR ae.direction = 'RECEIVABLE' THEN ae.amount
            ELSE 0::numeric(18,4)
          END AS debit,
          CASE
            WHEN ae.entry_type NOT IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT') AND ae.direction = 'PAYABLE' THEN ae.amount
            ELSE 0::numeric(18,4)
          END AS credit,
          CASE
            WHEN ae.entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT') OR ae.direction = 'RECEIVABLE' THEN ae.amount
            ELSE -ae.amount
          END AS delta,
          ae.status::text AS status,
          cp.name AS counterparty_name,
          NULL::text AS sender_full_name,
          NULL::text AS receiver_full_name,
          ae.notes
        FROM account_entries ae
        LEFT JOIN parties cp ON cp.id = ae.counterparty_id
        WHERE ae.status = 'POSTED'
          AND ae.party_id = ${partyId}::uuid
          AND ae.currency_id = ${query.currencyId}::uuid

        UNION ALL

        SELECT
          (ae.id::text || ':cp') AS id,
          ae.recorded_at AS entry_date,
          CASE
            WHEN ae.entry_type = 'DHIMMA_TRANSFER' THEN 'DHIMMA_TRANSFER_IN'::text
            ELSE 'CUSTODY_DEPOSIT_IN'::text
          END AS entry_type,
          ae.reference_no,
          0::numeric(18,4) AS debit,
          ae.amount AS credit,
          -ae.amount AS delta,
          ae.status::text AS status,
          sp.name AS counterparty_name,
          NULL::text AS sender_full_name,
          NULL::text AS receiver_full_name,
          ae.notes
        FROM account_entries ae
        JOIN parties sp ON sp.id = ae.party_id
        WHERE ae.status = 'POSTED'
          AND ae.counterparty_id = ${partyId}::uuid
          AND ae.entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT')
          AND ae.currency_id = ${query.currencyId}::uuid
      )
      SELECT
        r.id,
        r.entry_date,
        r.entry_type,
        r.reference_no,
        r.debit::text,
        r.credit::text,
        r.delta::text,
        r.status,
        r.counterparty_name,
        r.sender_full_name,
        r.receiver_full_name,
        r.notes,
        v.reference_no AS voucher_no,
        v.notes AS voucher_notes,
        v.applied_rate::text AS voucher_rate,
        fc.code AS from_code,
        v.from_amount::text AS from_amount,
        fc.decimal_places AS from_decimals,
        tc.code AS to_code,
        v.to_amount::text AS to_amount,
        tc.decimal_places AS to_decimals
      FROM raw_entries r
      -- The two entries a currency conversion writes point back to their voucher
      LEFT JOIN exchange_vouchers v
        ON r.id = v.from_entry_id::text OR r.id = v.to_entry_id::text
      LEFT JOIN currencies fc ON fc.id = v.from_currency_id
      LEFT JOIN currencies tc ON tc.id = v.to_currency_id
      WHERE ${dateWhere}
      ORDER BY r.entry_date ASC, r.id ASC
    `;

    let running = openingBalance;
    let totalDebit = new Prisma.Decimal(0);
    let totalCredit = new Prisma.Decimal(0);

    const entries = rawEntries.map((row) => {
      const debit = new Prisma.Decimal(row.debit);
      const credit = new Prisma.Decimal(row.credit);
      const delta = new Prisma.Decimal(row.delta);

      totalDebit = totalDebit.plus(debit);
      totalCredit = totalCredit.plus(credit);
      running = running.plus(delta);

      return {
        id: row.id,
        date: row.entry_date,
        type: row.voucher_no ? 'CURRENCY_CONVERSION' : row.entry_type,
        referenceNo: row.voucher_no ?? row.reference_no,
        conversion: row.voucher_no
          ? {
              fromCurrencyCode: row.from_code!,
              fromAmount: row.from_amount!,
              fromDecimals: row.from_decimals!,
              toCurrencyCode: row.to_code!,
              toAmount: row.to_amount!,
              toDecimals: row.to_decimals!,
              rate: row.voucher_rate!,
            }
          : null,
        counterpartyName: row.counterparty_name,
        senderFullName: row.sender_full_name,
        receiverFullName: row.receiver_full_name,
        status: row.status,
        debit: debit.toFixed(4),
        credit: credit.toFixed(4),
        runningBalance: running.toFixed(4),
        // The entry's own note repeats the voucher number, so show what the cashier typed
        notes: row.voucher_no ? row.voucher_notes : row.notes,
      };
    });

    return {
      party: { id: party.id, code: party.code, name: party.name, type: party.type },
      currency: { id: currency.id, code: currency.code, name: currency.name, symbol: currency.symbol },
      period: { from: query.from ?? null, to: query.to ?? null },
      openingBalance: openingBalance.toFixed(4),
      totalDebit: totalDebit.toFixed(4),
      totalCredit: totalCredit.toFixed(4),
      closingBalance: running.toFixed(4),
      position: running.gt(0) ? 'RECEIVABLE' : running.lt(0) ? 'PAYABLE' : 'SETTLED',
      entryCount: entries.length,
      entries,
    };
  }

  async getSummary(query: QuerySummaryDto) {
    const currencies = await this.prisma.currency.findMany({
      where: {
        isActive: true,
        ...(query.currencyId ? { id: query.currencyId } : {}),
      },
      orderBy: [{ isBase: 'desc' }, { code: 'asc' }],
    });

    const trfConditions: Prisma.Sql[] = [Prisma.sql`status <> 'CANCELLED'`];
    const payConditions: Prisma.Sql[] = [Prisma.sql`cancelled_at IS NULL`];
    const balConditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];

    if (query.currencyId) {
      trfConditions.push(Prisma.sql`currency_id = ${query.currencyId}::uuid`);
      payConditions.push(Prisma.sql`currency_id = ${query.currencyId}::uuid`);
      balConditions.push(Prisma.sql`v.currency_id = ${query.currencyId}::uuid`);
    }
    if (query.from) {
      const fromDate = new Date(query.from);
      trfConditions.push(Prisma.sql`recorded_at >= ${fromDate}::timestamptz`);
      payConditions.push(Prisma.sql`paid_at >= ${fromDate}::timestamptz`);
    }
    if (query.to) {
      const toDate = new Date(query.to);
      trfConditions.push(Prisma.sql`recorded_at <= ${toDate}::timestamptz`);
      payConditions.push(Prisma.sql`paid_at <= ${toDate}::timestamptz`);
    }

    const [transferRows, feeRows, paymentRows, balanceRows] = await Promise.all([
      this.prisma.$queryRaw<TransferSummaryRow[]>`
        SELECT
          currency_id,
          COUNT(*)::int AS transfer_count,
          COUNT(*) FILTER (WHERE status IN ('PENDING', 'PARTIALLY_PAID'))::int AS pending_count,
          COALESCE(SUM(amount), 0)::numeric(18,4)::text AS transfer_volume,
          COALESCE(SUM(fee_amount), 0)::numeric(18,4)::text AS total_fees
        FROM transfers
        WHERE ${Prisma.join(trfConditions, ' AND ')}
        GROUP BY currency_id
      `,
      this.prisma.$queryRaw<FeeSummaryRow[]>`
        WITH all_fees AS (
          SELECT
            sender_fee_currency_id AS currency_id,
            sender_fee_amount AS amount,
            sender_fee_direction AS direction
          FROM transfers
          WHERE status <> 'CANCELLED'
            AND sender_fee_amount > 0
            ${query.from ? Prisma.sql`AND recorded_at >= ${new Date(query.from)}::timestamptz` : Prisma.empty}
            ${query.to ? Prisma.sql`AND recorded_at <= ${new Date(query.to)}::timestamptz` : Prisma.empty}
          UNION ALL
          SELECT
            receiver_fee_currency_id AS currency_id,
            receiver_fee_amount AS amount,
            receiver_fee_direction AS direction
          FROM transfers
          WHERE status <> 'CANCELLED'
            AND receiver_fee_amount > 0
            ${query.from ? Prisma.sql`AND recorded_at >= ${new Date(query.from)}::timestamptz` : Prisma.empty}
            ${query.to ? Prisma.sql`AND recorded_at <= ${new Date(query.to)}::timestamptz` : Prisma.empty}
        )
        SELECT
          currency_id,
          COALESCE(SUM(amount) FILTER (WHERE direction = 'FOR_SYSTEM'), 0)::numeric(18,4)::text AS fees_for_system,
          COALESCE(SUM(amount) FILTER (WHERE direction = 'BY_SYSTEM'), 0)::numeric(18,4)::text AS fees_by_system,
          COALESCE(
            SUM(CASE WHEN direction = 'FOR_SYSTEM' THEN amount ELSE -amount END),
            0
          )::numeric(18,4)::text AS net_fees
        FROM all_fees
        GROUP BY currency_id
      `,
      this.prisma.$queryRaw<PaymentSummaryRow[]>`
        SELECT
          currency_id,
          COUNT(*) FILTER (WHERE direction = 'RECEIPT')::int AS receipt_count,
          COALESCE(SUM(amount) FILTER (WHERE direction = 'RECEIPT'), 0)::numeric(18,4)::text AS receipt_volume,
          COUNT(*) FILTER (WHERE direction = 'PAYOUT')::int AS payout_count,
          COALESCE(SUM(amount) FILTER (WHERE direction = 'PAYOUT'), 0)::numeric(18,4)::text AS payout_volume
        FROM payments
        WHERE ${Prisma.join(payConditions, ' AND ')}
        GROUP BY currency_id
      `,
      this.prisma.$queryRaw<CurrencyBalanceTotalsRow[]>`
        SELECT
          v.currency_id,
          v.currency_code,
          c.symbol AS currency_symbol,
          COALESCE(SUM(v.net_balance) FILTER (WHERE v.net_balance > 0), 0)::numeric(18,4)::text AS total_receivables,
          COALESCE(SUM(ABS(v.net_balance)) FILTER (WHERE v.net_balance < 0), 0)::numeric(18,4)::text AS total_payables,
          COALESCE(SUM(v.net_balance), 0)::numeric(18,4)::text AS net_position
        FROM v_party_balances v
        JOIN currencies c ON c.id = v.currency_id
        WHERE ${Prisma.join(balConditions, ' AND ')}
        GROUP BY v.currency_id, v.currency_code, c.symbol
      `,
    ]);

    const trfMap = new Map(transferRows.map((r) => [r.currency_id, r]));
    const feeMap = new Map(feeRows.map((r) => [r.currency_id, r]));
    const payMap = new Map(paymentRows.map((r) => [r.currency_id, r]));
    const balMap = new Map(balanceRows.map((r) => [r.currency_id, r]));

    return {
      period: { from: query.from ?? null, to: query.to ?? null },
      byCurrency: currencies.map((c) => {
        const t = trfMap.get(c.id);
        const f = feeMap.get(c.id);
        const p = payMap.get(c.id);
        const b = balMap.get(c.id);
        return {
          currency: { id: c.id, code: c.code, name: c.name, symbol: c.symbol, isBase: c.isBase },
          transfers: {
            count: t?.transfer_count ?? 0,
            openCount: t?.pending_count ?? 0,
            volume: t?.transfer_volume ?? '0.0000',
            totalFees: f?.net_fees ?? '0.0000',
            feesForSystem: f?.fees_for_system ?? '0.0000',
            feesBySystem: f?.fees_by_system ?? '0.0000',
            netFees: f?.net_fees ?? '0.0000',
          },
          payments: {
            receiptCount: p?.receipt_count ?? 0,
            receiptVolume: p?.receipt_volume ?? '0.0000',
            payoutCount: p?.payout_count ?? 0,
            payoutVolume: p?.payout_volume ?? '0.0000',
          },
          balances: {
            totalReceivables: b?.total_receivables ?? '0.0000',
            totalPayables: b?.total_payables ?? '0.0000',
            netPosition: b?.net_position ?? '0.0000',
          },
        };
      }),
    };
  }
}