CREATE TABLE "design_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"design_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"author_name" text NOT NULL,
	"body" text NOT NULL,
	"reported_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design_comments" ADD CONSTRAINT "design_comments_design_id_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_comments" ADD CONSTRAINT "design_comments_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_comments_design_idx" ON "design_comments" USING btree ("design_id","created_at" DESC NULLS LAST);--> statement-breakpoint
-- Grants as 0007 gives every table (ALTER DEFAULT PRIVILEGES covers it too; this states it for this table).
GRANT SELECT, INSERT, UPDATE, DELETE ON "design_comments" TO vash_app;
--> statement-breakpoint
ALTER TABLE "design_comments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- A comment belongs to whoever owns its design. Visitors with a share link never run as a signed-in user, so their
-- reads and comments go through the share token path (system scope, filtered by the token's design), not this policy.
CREATE POLICY "design_comments_owner" ON "design_comments" TO vash_app
  USING ("owner_id" = current_setting('vash.user_id', true))
  WITH CHECK (
    "owner_id" = current_setting('vash.user_id', true)
    AND EXISTS (SELECT 1 FROM "designs" d WHERE d."id" = "design_comments"."design_id" AND d."owner_id" = current_setting('vash.user_id', true))
  );
