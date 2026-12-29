-- CreateEnum
CREATE TYPE "PartyType" AS ENUM ('INDIVIDUAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "RateSource" AS ENUM ('API', 'MANUAL');

-- CreateEnum
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentDirection" AS ENUM ('RECEIPT', 'PAYOUT');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'OFFICE_ACCOUNT');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'POSTED', 'VOIDED');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('APPLIED', 'CONFLICT', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "full_name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(30),
    "password_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(80) NOT NULL,
    "description" VARCHAR(255),

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parties" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "type" "PartyType" NOT NULL,
    "phone" VARCHAR(30),
    "address" VARCHAR(255),
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "parties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "currencies" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(10) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "symbol" VARCHAR(10) NOT NULL,
    "decimal_places" INTEGER NOT NULL DEFAULT 2,
    "is_base" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "currencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_rates" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "base_currency_id" UUID NOT NULL,
    "quote_currency_id" UUID NOT NULL,
    "rate" DECIMAL(18,6) NOT NULL,
    "source" "RateSource" NOT NULL DEFAULT 'MANUAL',
    "effective_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "reference_no" VARCHAR(40) NOT NULL,
    "sender_party_id" UUID NOT NULL,
    "receiver_party_id" UUID NOT NULL,
    "currency_id" UUID NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "fee_amount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "exchange_rate_id" UUID,
    "applied_rate_to_base" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "base_equivalent_amount" DECIMAL(18,4) NOT NULL,
    "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
    "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "sync_device_id" UUID,
    "client_mutation_id" VARCHAR(80),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transfer_status_history" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "transfer_id" UUID NOT NULL,
    "from_status" "TransferStatus",
    "to_status" "TransferStatus" NOT NULL,
    "reason" VARCHAR(255),
    "changed_by_id" UUID NOT NULL,
    "changed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transfer_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "reference_no" VARCHAR(40) NOT NULL,
    "party_id" UUID NOT NULL,
    "currency_id" UUID NOT NULL,
    "direction" "PaymentDirection" NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "amount" DECIMAL(18,4) NOT NULL,
    "applied_rate_to_base" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "paid_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "sync_device_id" UUID,
    "client_mutation_id" VARCHAR(80),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "payment_id" UUID NOT NULL,
    "transfer_id" UUID NOT NULL,
    "allocated_amount" DECIMAL(18,4) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "reference_no" VARCHAR(40) NOT NULL,
    "party_id" UUID NOT NULL,
    "currency_id" UUID NOT NULL,
    "total_amount" DECIMAL(18,4) NOT NULL,
    "status" "SettlementStatus" NOT NULL DEFAULT 'POSTED',
    "settled_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_by_id" UUID NOT NULL,
    "sync_device_id" UUID,
    "client_mutation_id" VARCHAR(80),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "settlement_id" UUID NOT NULL,
    "transfer_id" UUID,
    "payment_id" UUID,
    "settled_amount" DECIMAL(18,4) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_devices" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "device_key" VARCHAR(120) NOT NULL,
    "device_name" VARCHAR(120),
    "platform" VARCHAR(30),
    "last_synced_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_logs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "device_id" UUID NOT NULL,
    "client_mutation_id" VARCHAR(80) NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID,
    "status" "SyncStatus" NOT NULL,
    "error_message" TEXT,
    "processed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "actor_id" UUID,
    "entity_type" VARCHAR(50) NOT NULL,
    "entity_id" UUID NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "before_data" JSONB,
    "after_data" JSONB,
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "parties_code_key" ON "parties"("code");

-- CreateIndex
CREATE INDEX "parties_name_idx" ON "parties"("name");

-- CreateIndex
CREATE UNIQUE INDEX "currencies_code_key" ON "currencies"("code");

-- CreateIndex
CREATE INDEX "exchange_rates_base_currency_id_quote_currency_id_effective_idx" ON "exchange_rates"("base_currency_id", "quote_currency_id", "effective_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "transfers_reference_no_key" ON "transfers"("reference_no");

-- CreateIndex
CREATE INDEX "transfers_sender_party_id_currency_id_recorded_at_idx" ON "transfers"("sender_party_id", "currency_id", "recorded_at");

-- CreateIndex
CREATE INDEX "transfers_receiver_party_id_currency_id_recorded_at_idx" ON "transfers"("receiver_party_id", "currency_id", "recorded_at");

-- CreateIndex
CREATE INDEX "transfers_status_recorded_at_idx" ON "transfers"("status", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "transfers_sync_device_id_client_mutation_id_key" ON "transfers"("sync_device_id", "client_mutation_id");

-- CreateIndex
CREATE INDEX "transfer_status_history_transfer_id_changed_at_idx" ON "transfer_status_history"("transfer_id", "changed_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_reference_no_key" ON "payments"("reference_no");

-- CreateIndex
CREATE INDEX "payments_party_id_currency_id_paid_at_idx" ON "payments"("party_id", "currency_id", "paid_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_sync_device_id_client_mutation_id_key" ON "payments"("sync_device_id", "client_mutation_id");

-- CreateIndex
CREATE INDEX "payment_allocations_transfer_id_idx" ON "payment_allocations"("transfer_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_allocations_payment_id_transfer_id_key" ON "payment_allocations"("payment_id", "transfer_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_reference_no_key" ON "settlements"("reference_no");

-- CreateIndex
CREATE INDEX "settlements_party_id_currency_id_settled_at_idx" ON "settlements"("party_id", "currency_id", "settled_at");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_sync_device_id_client_mutation_id_key" ON "settlements"("sync_device_id", "client_mutation_id");

-- CreateIndex
CREATE INDEX "settlement_items_settlement_id_idx" ON "settlement_items"("settlement_id");

-- CreateIndex
CREATE UNIQUE INDEX "sync_devices_device_key_key" ON "sync_devices"("device_key");

-- CreateIndex
CREATE INDEX "sync_devices_user_id_idx" ON "sync_devices"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "sync_logs_device_id_client_mutation_id_key" ON "sync_logs"("device_id", "client_mutation_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_base_currency_id_fkey" FOREIGN KEY ("base_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_quote_currency_id_fkey" FOREIGN KEY ("quote_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_sender_party_id_fkey" FOREIGN KEY ("sender_party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_receiver_party_id_fkey" FOREIGN KEY ("receiver_party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_exchange_rate_id_fkey" FOREIGN KEY ("exchange_rate_id") REFERENCES "exchange_rates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_sync_device_id_fkey" FOREIGN KEY ("sync_device_id") REFERENCES "sync_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfer_status_history" ADD CONSTRAINT "transfer_status_history_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transfer_status_history" ADD CONSTRAINT "transfer_status_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_sync_device_id_fkey" FOREIGN KEY ("sync_device_id") REFERENCES "sync_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_sync_device_id_fkey" FOREIGN KEY ("sync_device_id") REFERENCES "sync_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_items" ADD CONSTRAINT "settlement_items_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_items" ADD CONSTRAINT "settlement_items_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_items" ADD CONSTRAINT "settlement_items_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_devices" ADD CONSTRAINT "sync_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "sync_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ==========================================
-- CUSTOM POSTGRESQL 18 INTEGRITY CONSTRAINTS
-- ==========================================

-- 1. Enforce exactly ONE base currency
CREATE UNIQUE INDEX uq_currencies_single_base
  ON currencies (is_base)
  WHERE is_base = true;

-- 2. Exchange rates must be positive and between two distinct currencies
ALTER TABLE exchange_rates
  ADD CONSTRAINT chk_exchange_rates_positive CHECK (rate > 0),
  ADD CONSTRAINT chk_exchange_rates_distinct_currencies CHECK (base_currency_id <> quote_currency_id);

-- 3. Transfers: positive amounts, non-negative fee, distinct sender & receiver
ALTER TABLE transfers
  ADD CONSTRAINT chk_transfers_amount_positive CHECK (amount > 0),
  ADD CONSTRAINT chk_transfers_fee_non_negative CHECK (fee_amount >= 0),
  ADD CONSTRAINT chk_transfers_rate_positive CHECK (applied_rate_to_base > 0),
  ADD CONSTRAINT chk_transfers_distinct_parties CHECK (sender_party_id <> receiver_party_id);

-- 4. Payments & Allocations: strictly positive amounts
ALTER TABLE payments
  ADD CONSTRAINT chk_payments_amount_positive CHECK (amount > 0),
  ADD CONSTRAINT chk_payments_rate_positive CHECK (applied_rate_to_base > 0);

ALTER TABLE payment_allocations
  ADD CONSTRAINT chk_payment_allocations_positive CHECK (allocated_amount > 0);

-- 5. Settlements & Exclusive-Arc on settlement_items (must link to EITHER transfer OR payment)
ALTER TABLE settlements
  ADD CONSTRAINT chk_settlements_total_positive CHECK (total_amount > 0);

ALTER TABLE settlement_items
  ADD CONSTRAINT chk_settlement_items_positive CHECK (settled_amount > 0),
  ADD CONSTRAINT chk_settlement_items_exclusive_arc CHECK (
    (transfer_id IS NOT NULL AND payment_id IS NULL) OR
    (transfer_id IS NULL AND payment_id IS NOT NULL)
  );

-- ==========================================
-- DERIVED MULTI-CURRENCY PARTY BALANCES VIEW
-- ==========================================
-- Convention:
--   Positive net_balance => Party owes us (Receivable / مدين لنا)
--   Negative net_balance => We owe party (Payable / دائن لنا)
CREATE OR REPLACE VIEW v_party_balances AS
WITH ledger_entries AS (
  -- Transfers sent by party: party owes us (amount + fee)
  SELECT
    sender_party_id AS party_id,
    currency_id,
    (amount + fee_amount) AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'

  UNION ALL

  -- Transfers received by party: we owe party (amount)
  SELECT
    receiver_party_id AS party_id,
    currency_id,
    -amount AS delta_amount
  FROM transfers
  WHERE status <> 'CANCELLED'

  UNION ALL

  -- Receipts from party reduce what they owe us (-amount)
  -- Payouts to party reduce what we owe them (+amount)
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
