CREATE TYPE "CashCountStatus" AS ENUM ('DRAFT', 'APPROVED', 'VOIDED');
CREATE TYPE "CashCountVarianceType" AS ENUM ('MATCHED', 'SURPLUS', 'SHORTAGE');

CREATE TABLE "cash_counts" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "reference_no" VARCHAR(40) NOT NULL,
  "status" "CashCountStatus" NOT NULL DEFAULT 'DRAFT',
  "counted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "baseline_count_id" UUID,
  "notes" TEXT,
  "void_reason" VARCHAR(255),
  "created_by_id" UUID NOT NULL,
  "approved_by_id" UUID,
  "approved_at" TIMESTAMPTZ,
  "voided_by_id" UUID,
  "voided_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cash_counts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cash_count_items" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "cash_count_id" UUID NOT NULL,
  "currency_id" UUID NOT NULL,
  "opening_baseline" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "cash_receipts" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "cash_payouts" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "expected_amount" DECIMAL(18,4) NOT NULL,
  "actual_amount" DECIMAL(18,4) NOT NULL,
  "variance_amount" DECIMAL(18,4) NOT NULL,
  "variance_type" "CashCountVarianceType" NOT NULL,
  "notes" TEXT,
  CONSTRAINT "cash_count_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cash_counts_reference_no_key" ON "cash_counts"("reference_no");
CREATE INDEX "cash_counts_status_counted_at_idx" ON "cash_counts"("status", "counted_at");
CREATE UNIQUE INDEX "cash_count_items_cash_count_id_currency_id_key" ON "cash_count_items"("cash_count_id", "currency_id");
CREATE INDEX "cash_count_items_currency_id_idx" ON "cash_count_items"("currency_id");

ALTER TABLE "cash_counts"
  ADD CONSTRAINT "cash_counts_baseline_count_id_fkey" FOREIGN KEY ("baseline_count_id") REFERENCES "cash_counts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "cash_counts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "cash_counts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "cash_counts_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cash_count_items"
  ADD CONSTRAINT "cash_count_items_cash_count_id_fkey" FOREIGN KEY ("cash_count_id") REFERENCES "cash_counts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "cash_count_items_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;