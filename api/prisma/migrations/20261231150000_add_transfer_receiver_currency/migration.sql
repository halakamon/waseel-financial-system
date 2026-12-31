-- 1. Add receiving currency, converted payout amount, and locked payout rate to transfers
ALTER TABLE "transfers"
  ADD COLUMN "receiver_currency_id" UUID,
  ADD COLUMN "receiver_amount" DECIMAL(18,4),
  ADD COLUMN "payout_exchange_rate" DECIMAL(18,6) NOT NULL DEFAULT 1;

-- 2. Backfill existing transfers (same currency, 1:1)
UPDATE "transfers"
SET
  "receiver_currency_id" = "currency_id",
  "receiver_amount" = "amount",
  "payout_exchange_rate" = 1
WHERE "receiver_currency_id" IS NULL;

ALTER TABLE "transfers"
  ALTER COLUMN "receiver_currency_id" SET NOT NULL,
  ALTER COLUMN "receiver_amount" SET NOT NULL;

ALTER TABLE "transfers"
  ADD CONSTRAINT "transfers_receiver_currency_id_fkey"
    FOREIGN KEY ("receiver_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "chk_transfers_receiver_amount_positive" CHECK ("receiver_amount" > 0),
  ADD CONSTRAINT "chk_transfers_payout_rate_positive" CHECK ("payout_exchange_rate" > 0);

CREATE INDEX "transfers_receiver_party_id_receiver_currency_id_recorded_at_idx"
  ON "transfers"("receiver_party_id", "receiver_currency_id", "recorded_at");

CREATE INDEX "transfers_receiver_person_party_id_receiver_currency_id_recorded_at_idx"
  ON "transfers"("receiver_person_party_id", "receiver_currency_id", "recorded_at");

-- 3. Update v_party_balances so receiver principal posts in receiver_currency_id with receiver_amount
CREATE OR REPLACE VIEW v_party_balances AS
WITH ledger_entries AS (
  -- Transfers sent: principal debit (+amount) in sender currency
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

  -- Transfers received: principal credit (-receiver_amount) in receiver currency
  SELECT
    CASE
      WHEN receiver_settlement_mode = 'ACCOUNT' AND receiver_person_party_id IS NOT NULL
        THEN receiver_person_party_id
      ELSE receiver_party_id
    END AS party_id,
    receiver_currency_id AS currency_id,
    -receiver_amount AS delta_amount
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