CREATE TYPE "ExchangeVoucherMode" AS ENUM ('WALK_IN', 'PARTY_CONVERSION');
CREATE TYPE "ExchangeVoucherStatus" AS ENUM ('POSTED', 'VOIDED');

CREATE TABLE "exchange_vouchers" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "reference_no" VARCHAR(40) NOT NULL,
  "mode" "ExchangeVoucherMode" NOT NULL,
  "status" "ExchangeVoucherStatus" NOT NULL DEFAULT 'POSTED',
  "party_id" UUID,
  "customer_name" VARCHAR(150),
  "from_currency_id" UUID NOT NULL,
  "from_amount" DECIMAL(18,4) NOT NULL,
  "to_currency_id" UUID NOT NULL,
  "to_amount" DECIMAL(18,4) NOT NULL,
  "applied_rate" DECIMAL(18,6) NOT NULL,
  "rate_source" "RateSource" NOT NULL DEFAULT 'API',
  "affects_cash_vault" BOOLEAN NOT NULL DEFAULT true,
  "from_entry_id" UUID,
  "to_entry_id" UUID,
  "notes" TEXT,
  "void_reason" VARCHAR(255),
  "created_by_id" UUID NOT NULL,
  "voided_by_id" UUID,
  "voided_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exchange_vouchers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "exchange_vouchers_reference_no_key" ON "exchange_vouchers"("reference_no");
CREATE INDEX "exchange_vouchers_mode_status_created_at_idx" ON "exchange_vouchers"("mode", "status", "created_at");
CREATE INDEX "exchange_vouchers_party_id_created_at_idx" ON "exchange_vouchers"("party_id", "created_at");

ALTER TABLE "exchange_vouchers"
  ADD CONSTRAINT "exchange_vouchers_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "exchange_vouchers_from_currency_id_fkey" FOREIGN KEY ("from_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "exchange_vouchers_to_currency_id_fkey" FOREIGN KEY ("to_currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "exchange_vouchers_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "exchange_vouchers_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;