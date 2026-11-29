-- CreateEnum
CREATE TYPE "EarnMethod" AS ENUM ('PER_PURCHASE', 'PER_ITEM', 'PER_AMOUNT');

-- CreateTable
CREATE TABLE "loyalty_programs" (
    "id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "copy" JSONB NOT NULL,
    "stamps_required" INTEGER NOT NULL,
    "earn_method" "EarnMethod" NOT NULL DEFAULT 'PER_PURCHASE',
    "amount_per_stamp_minor" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'PLN',
    "max_per_transaction" INTEGER,
    "max_per_day" INTEGER,
    "expiry_months" INTEGER,
    "require_receipt" BOOLEAN NOT NULL DEFAULT false,
    "completed_steps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "loyalty_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_program_versions" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "reward" JSONB NOT NULL,
    "stamps_required" INTEGER NOT NULL,
    "earn_method" "EarnMethod" NOT NULL,
    "amount_per_stamp_minor" INTEGER,
    "currency" TEXT NOT NULL,
    "max_per_transaction" INTEGER,
    "max_per_day" INTEGER,
    "expiry_months" INTEGER,
    "require_receipt" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "loyalty_program_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_programs_venue_id_key" ON "loyalty_programs"("venue_id");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_program_versions_program_id_version_key" ON "loyalty_program_versions"("program_id", "version");

-- AddForeignKey
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_program_versions" ADD CONSTRAINT "loyalty_program_versions_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_program_versions" ADD CONSTRAINT "loyalty_program_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- No access for Supabase Data API roles.
ALTER TABLE "loyalty_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loyalty_program_versions" ENABLE ROW LEVEL SECURITY;

-- Versions are a record of what customers were promised: never edit or delete them.
CREATE FUNCTION loyalty_program_versions_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'loyalty_program_versions rows are immutable';
END;
$$;
CREATE TRIGGER loyalty_program_versions_immutable
  BEFORE UPDATE OR DELETE ON "loyalty_program_versions"
  FOR EACH ROW EXECUTE FUNCTION loyalty_program_versions_immutable();
