-- Six-digit sign-in codes sent alongside the link, and sliding sessions.
ALTER TABLE "login_tokens" ADD COLUMN "code_hash" TEXT;
ALTER TABLE "login_tokens" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "sessions" ADD COLUMN "renewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
