-- Existing users retain their organization-wide access. A scope can never
-- point outside the organization or disappear on deletion and widen access.
CREATE UNIQUE INDEX "venues_organization_id_id_key" ON "venues"("organization_id", "id");

ALTER TABLE "memberships" ADD COLUMN "venue_id" UUID,
  ADD CONSTRAINT "memberships_scope_role_check" CHECK ("role" <> 'OWNER' OR "venue_id" IS NULL),
  ADD CONSTRAINT "memberships_organization_id_venue_id_fkey"
    FOREIGN KEY ("organization_id", "venue_id") REFERENCES "venues"("organization_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invitations" ADD COLUMN "venue_id" UUID,
  ADD CONSTRAINT "invitations_scope_role_check" CHECK ("role" <> 'OWNER' OR "venue_id" IS NULL),
  ADD CONSTRAINT "invitations_organization_id_venue_id_fkey"
    FOREIGN KEY ("organization_id", "venue_id") REFERENCES "venues"("organization_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
