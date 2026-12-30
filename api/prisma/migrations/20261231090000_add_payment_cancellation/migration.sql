-- Payments are never deleted: cancelling marks the row and balances ignore it
ALTER TABLE "payments"
  ADD COLUMN "cancelled_at" TIMESTAMPTZ,
  ADD COLUMN "cancelled_by_id" UUID,
  ADD COLUMN "cancel_reason" VARCHAR(255);

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
  WHERE cancelled_at IS NULL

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
