-- 1. Create fee direction & party-side enums
CREATE TYPE "FeeDirection" AS ENUM ('FOR_SYSTEM', 'BY_SYSTEM');
CREATE TYPE "FeePartySide" AS ENUM ('SENDER', 'RECEIVER');

-- 2. Add cross-currency & directional fee columns to transfers
ALTER TABLE "transfers"
  ADD COLUMN "fee_currency_id" UUID,
  ADD COLUMN "fee_direction" "FeeDirection" NOT NULL DEFAULT 'FOR_SYSTEM',
  ADD COLUMN "fee_party_side" "FeePartySide" NOT NULL DEFAULT 'SENDER',
  ADD COLUMN "fee_applied_rate_to_base" DECIMAL(18,6) NOT NULL DEFAULT 1,
  ADD COLUMN "fee_base_equivalent_amount" DECIMAL(18,4) NOT NULL DEFAULT 0;

-- 3. Backfill existing transfers safely
UPDATE "transfers"
SET
  "fee_currency_id" = "currency_id",
  "fee_applied_rate_to_base" = "applied_rate_to_base",
  "fee_base_equivalent_amount" = CASE
    WHEN "applied_rate_to_base" > 0 THEN ROUND("fee_amount" / "applied_rate_to_base", 4)
    ELSE 0
  END
WHERE "fee_currency_id" IS NULL;

-- 4. Enforce NOT NULL, foreign key, and index
ALTER TABLE "transfers"
  ALTER COLUMN "fee_currency_id" SET NOT NULL;

ALTER TABLE "transfers"
  ADD CONSTRAINT "transfers_fee_currency_id_fkey"
  FOREIGN KEY ("fee_currency_id") REFERENCES "currencies"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "transfers_fee_currency_id_recorded_at_idx"
  ON "transfers"("fee_currency_id", "recorded_at");

-- 5. Update v_party_balances to separate principal and directional/cross-currency fees
CREATE OR REPLACE VIEW v_party_balances AS
WITH ledger_entries AS (
  -- Transfers sent by party: principal owed to us (+amount)
  SELECT
    sender_party_id AS party_id,
    currency_id,
    amount AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'

  UNION ALL

  -- Transfers received by party: principal we owe party (-amount)
  SELECT
    receiver_party_id AS party_id,
    currency_id,
    -amount AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'

  UNION ALL

  -- Transfer fees in their own currency (FOR_SYSTEM = debit +, BY_SYSTEM = credit -)
  SELECT
    CASE
      WHEN fee_party_side = 'SENDER' THEN sender_party_id
      ELSE receiver_party_id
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

  -- Receipts reduce what party owes us (-amount); payouts reduce what we owe party (+amount)
  SELECT
    party_id,
    currency_id,
    CASE
      WHEN direction = 'RECEIPT' THEN -amount
      WHEN direction = 'PAYOUT'  THEN  amount
    END AS delta_amount
  FROM payments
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