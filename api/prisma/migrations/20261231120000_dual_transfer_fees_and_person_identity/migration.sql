-- 1. Optional national_id on parties (for system-registered individuals)
ALTER TABLE "parties"
  ADD COLUMN "national_id" VARCHAR(50);

-- 2. Person identity fields & independent sender/receiver commissions on transfers
ALTER TABLE "transfers"
  ADD COLUMN "sender_phone" VARCHAR(40),
  ADD COLUMN "sender_national_id" VARCHAR(50),
  ADD COLUMN "receiver_phone" VARCHAR(40),
  ADD COLUMN "receiver_national_id" VARCHAR(50),
  ADD COLUMN "sender_fee_amount" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "sender_fee_currency_id" UUID,
  ADD COLUMN "sender_fee_direction" "FeeDirection" NOT NULL DEFAULT 'FOR_SYSTEM',
  ADD COLUMN "sender_fee_applied_rate_to_base" DECIMAL(18,6) NOT NULL DEFAULT 1,
  ADD COLUMN "sender_fee_base_equivalent_amount" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "receiver_fee_amount" DECIMAL(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN "receiver_fee_currency_id" UUID,
  ADD COLUMN "receiver_fee_direction" "FeeDirection" NOT NULL DEFAULT 'FOR_SYSTEM',
  ADD COLUMN "receiver_fee_applied_rate_to_base" DECIMAL(18,6) NOT NULL DEFAULT 1,
  ADD COLUMN "receiver_fee_base_equivalent_amount" DECIMAL(18,4) NOT NULL DEFAULT 0;

-- 3. Backfill existing rows from single fee columns into sender/receiver fee columns
UPDATE "transfers"
SET
  "sender_fee_amount" = CASE WHEN "fee_party_side" = 'SENDER' THEN "fee_amount" ELSE 0 END,
  "sender_fee_currency_id" = CASE WHEN "fee_party_side" = 'SENDER' THEN "fee_currency_id" ELSE "currency_id" END,
  "sender_fee_direction" = CASE WHEN "fee_party_side" = 'SENDER' THEN "fee_direction" ELSE 'FOR_SYSTEM'::"FeeDirection" END,
  "sender_fee_applied_rate_to_base" = CASE WHEN "fee_party_side" = 'SENDER' THEN "fee_applied_rate_to_base" ELSE "applied_rate_to_base" END,
  "sender_fee_base_equivalent_amount" = CASE WHEN "fee_party_side" = 'SENDER' THEN "fee_base_equivalent_amount" ELSE 0 END,
  "receiver_fee_amount" = CASE WHEN "fee_party_side" = 'RECEIVER' THEN "fee_amount" ELSE 0 END,
  "receiver_fee_currency_id" = CASE WHEN "fee_party_side" = 'RECEIVER' THEN "fee_currency_id" ELSE "currency_id" END,
  "receiver_fee_direction" = CASE WHEN "fee_party_side" = 'RECEIVER' THEN "fee_direction" ELSE 'FOR_SYSTEM'::"FeeDirection" END,
  "receiver_fee_applied_rate_to_base" = CASE WHEN "fee_party_side" = 'RECEIVER' THEN "fee_applied_rate_to_base" ELSE "applied_rate_to_base" END,
  "receiver_fee_base_equivalent_amount" = CASE WHEN "fee_party_side" = 'RECEIVER' THEN "fee_base_equivalent_amount" ELSE 0 END;

ALTER TABLE "transfers"
  ALTER COLUMN "sender_fee_currency_id" SET NOT NULL,
  ALTER COLUMN "receiver_fee_currency_id" SET NOT NULL;

ALTER TABLE "transfers"
  ADD CONSTRAINT "transfers_sender_fee_currency_id_fkey"
    FOREIGN KEY ("sender_fee_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "transfers_receiver_fee_currency_id_fkey"
    FOREIGN KEY ("receiver_fee_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "chk_transfers_sender_fee_non_negative" CHECK ("sender_fee_amount" >= 0),
  ADD CONSTRAINT "chk_transfers_receiver_fee_non_negative" CHECK ("receiver_fee_amount" >= 0);

CREATE INDEX "transfers_sender_fee_currency_id_recorded_at_idx"
  ON "transfers"("sender_fee_currency_id", "recorded_at");

CREATE INDEX "transfers_receiver_fee_currency_id_recorded_at_idx"
  ON "transfers"("receiver_fee_currency_id", "recorded_at");

-- 4. Update v_party_balances to post sender and receiver fees independently
CREATE OR REPLACE VIEW v_party_balances AS
WITH ledger_entries AS (
  -- Transfers sent: principal debit (+amount)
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

  -- Transfers received: principal credit (-amount)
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

  -- Sender commission (FOR_SYSTEM = debit +, BY_SYSTEM = credit -)
  SELECT
    CASE
      WHEN sender_settlement_mode = 'ACCOUNT' AND sender_person_party_id IS NOT NULL
        THEN sender_person_party_id
      ELSE sender_party_id
    END AS party_id,
    sender_fee_currency_id AS currency_id,
    CASE
      WHEN sender_fee_direction = 'FOR_SYSTEM' THEN sender_fee_amount
      ELSE -sender_fee_amount
    END AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'
    AND sender_fee_amount > 0

  UNION ALL

  -- Receiver commission (FOR_SYSTEM = debit +, BY_SYSTEM = credit -)
  SELECT
    CASE
      WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL
        THEN receiver_person_party_id
      ELSE receiver_party_id
    END AS party_id,
    receiver_fee_currency_id AS currency_id,
    CASE
      WHEN receiver_fee_direction = 'FOR_SYSTEM' THEN receiver_fee_amount
      ELSE -receiver_fee_amount
    END AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'
    AND receiver_fee_amount > 0

  UNION ALL

  -- Cash / Bank payments (excluding cancelled)
  SELECT
    party_id,
    currency_id,
    CASE
      WHEN direction = 'RECEIPT' THEN -amount
      WHEN direction = 'PAYOUT'  THEN  amount
    END AS delta_amount
  FROM payments
  WHERE cancelled_at IS NULL

  UNION ALL

  -- Account entries: primary leg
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

  -- Account entries: counterparty credit leg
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