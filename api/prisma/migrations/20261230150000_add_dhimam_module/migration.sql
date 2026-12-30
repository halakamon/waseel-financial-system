-- 1. Create enums for settlement modes and standalone dhimam entries
CREATE TYPE "SettlementMode" AS ENUM ('CASH', 'ACCOUNT');
CREATE TYPE "AccountEntryType" AS ENUM ('OPENING_BALANCE', 'DIRECT_OBLIGATION', 'DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT');
CREATE TYPE "AccountEntryDirection" AS ENUM ('RECEIVABLE', 'PAYABLE');
CREATE TYPE "AccountEntryStatus" AS ENUM ('POSTED', 'VOIDED');

-- 2. Extend transfers with optional person accounts & cash/account settlement modes
ALTER TABLE "transfers"
  ADD COLUMN "sender_person_party_id" UUID,
  ADD COLUMN "receiver_person_party_id" UUID,
  ADD COLUMN "sender_settlement_mode" "SettlementMode" NOT NULL DEFAULT 'CASH',
  ADD COLUMN "receiver_settlement_mode" "SettlementMode" NOT NULL DEFAULT 'CASH';

ALTER TABLE "transfers"
  ADD CONSTRAINT "transfers_sender_person_party_id_fkey"
  FOREIGN KEY ("sender_person_party_id") REFERENCES "parties"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transfers"
  ADD CONSTRAINT "transfers_receiver_person_party_id_fkey"
  FOREIGN KEY ("receiver_person_party_id") REFERENCES "parties"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "transfers_sender_person_party_id_currency_id_recorded_at_idx"
  ON "transfers"("sender_person_party_id", "currency_id", "recorded_at");

CREATE INDEX "transfers_receiver_person_party_id_currency_id_recorded_at_idx"
  ON "transfers"("receiver_person_party_id", "currency_id", "recorded_at");

-- 3. Create account_entries table (opening balances, direct debts, dhimma-to-dhimma transfers, custody deposits)
CREATE TABLE "account_entries" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "reference_no" VARCHAR(40) NOT NULL,
  "entry_type" "AccountEntryType" NOT NULL,
  "direction" "AccountEntryDirection" NOT NULL DEFAULT 'RECEIVABLE',
  "status" "AccountEntryStatus" NOT NULL DEFAULT 'POSTED',
  "party_id" UUID NOT NULL,
  "counterparty_id" UUID,
  "transfer_id" UUID,
  "currency_id" UUID NOT NULL,
  "amount" DECIMAL(18,4) NOT NULL,
  "applied_rate_to_base" DECIMAL(18,6) NOT NULL DEFAULT 1,
  "base_equivalent_amount" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "due_date" TIMESTAMPTZ,
  "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "void_reason" VARCHAR(255),
  "created_by_id" UUID NOT NULL,
  "voided_by_id" UUID,
  "voided_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "account_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "account_entries_reference_no_key" ON "account_entries"("reference_no");
CREATE INDEX "account_entries_party_id_currency_id_recorded_at_idx" ON "account_entries"("party_id", "currency_id", "recorded_at");
CREATE INDEX "account_entries_counterparty_id_currency_id_recorded_at_idx" ON "account_entries"("counterparty_id", "currency_id", "recorded_at");
CREATE INDEX "account_entries_transfer_id_entry_type_status_idx" ON "account_entries"("transfer_id", "entry_type", "status");
CREATE INDEX "account_entries_entry_type_status_recorded_at_idx" ON "account_entries"("entry_type", "status", "recorded_at");

ALTER TABLE "account_entries"
  ADD CONSTRAINT "account_entries_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "account_entries_counterparty_id_fkey" FOREIGN KEY ("counterparty_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "account_entries_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "account_entries_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "account_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "account_entries_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. Update v_party_balances (double-entry across offices, individuals, transfers, fees, payments, and account_entries)
CREATE OR REPLACE VIEW v_party_balances AS
WITH ledger_entries AS (
  -- Transfers sent: principal debit (+amount) hits person account if ACCOUNT, otherwise sender office
  SELECT
    CASE
      WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL
        THEN sender_person_party_id
      ELSE sender_party_id
    END AS party_id,
    currency_id,
    amount AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'

  UNION ALL

  -- Transfers received: principal credit (-amount) hits person account if ACCOUNT, otherwise receiver office
  SELECT
    CASE
      WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL
        THEN receiver_person_party_id
      ELSE receiver_party_id
    END AS party_id,
    currency_id,
    -amount AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'

  UNION ALL

  -- Transfer fees in their own currency (FOR_SYSTEM = debit +, BY_SYSTEM = credit -)
  SELECT
    CASE
      WHEN fee_party_side = 'SENDER' THEN
        CASE
          WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL
            THEN sender_person_party_id
          ELSE sender_party_id
        END
      ELSE
        CASE
          WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL
            THEN receiver_person_party_id
          ELSE receiver_party_id
        END
    END AS party_id,
    fee_currency_id AS currency_id,
    CASE
      WHEN fee_direction = 'FOR_SYSTEM' THEN fee_amount
      ELSE -fee_amount
    END AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'
    AND fee_amount > 0

  UNION ALL

  -- Cash / Bank payments
  SELECT
    party_id,
    currency_id,
    CASE
      WHEN direction = 'RECEIPT' THEN -amount
      WHEN direction = 'PAYOUT'  THEN  amount
    END AS delta_amount
  FROM payments

  UNION ALL

  -- Account entries: primary leg (opening balances, direct obligations, debit side of transfers/custody deposits)
  SELECT
    party_id,
    currency_id,
    CASE
      WHEN entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT') THEN amount
      WHEN direction = 'RECEIVABLE' THEN amount
      ELSE -amount
    END AS delta_amount
  FROM account_entries
  WHERE status = 'POSTED'

  UNION ALL

  -- Account entries: counterparty credit leg (receiving side of dhimma transfers & custody deposits)
  SELECT
    counterparty_id AS party_id,
    currency_id,
    -amount AS delta_amount
  FROM account_entries
  WHERE status = 'POSTED'
    AND counterparty_id IS NOT NULL
    AND entry_type IN ('DHIMMA_TRANSFER', 'CUSTODY_DEPOSIT')
)
SELECT
  p.id AS party_id,
  p.code AS party_code,
  p.name AS party_name,
  c.id AS currency_id,
  c.code AS currency_code,
  COALESCE(SUM(le.delta_amount), 0)::NUMERIC(18, 4) AS net_balance
FROM ledger_entries le
JOIN parties p ON p.id = le.party_id
JOIN currencies c ON c.id = le.currency_id
GROUP BY p.id, p.code, p.name, c.id, c.code;