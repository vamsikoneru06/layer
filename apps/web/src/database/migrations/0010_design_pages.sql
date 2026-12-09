CREATE TABLE "design_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"design_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"position" integer NOT NULL,
	"doc" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design_pages" ADD CONSTRAINT "design_pages_design_id_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_pages" ADD CONSTRAINT "design_pages_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "design_pages_design_position_idx" ON "design_pages" USING btree ("design_id","position");--> statement-breakpoint
CREATE INDEX "design_pages_owner_idx" ON "design_pages" USING btree ("owner_id");
--> statement-breakpoint
-- Grants as 0007 gives every table (ALTER DEFAULT PRIVILEGES covers it too; this states it for this table).
GRANT SELECT, INSERT, UPDATE, DELETE ON "design_pages" TO vash_app;
--> statement-breakpoint
ALTER TABLE "design_pages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- A page belongs to whoever owns its design; the owner is the only one who can read, add, change or remove one.
CREATE POLICY "design_pages_owner" ON "design_pages" TO vash_app
  USING ("owner_id" = current_setting('vash.user_id', true))
  WITH CHECK (
    "owner_id" = current_setting('vash.user_id', true)
    AND EXISTS (SELECT 1 FROM "designs" d WHERE d."id" = "design_pages"."design_id" AND d."owner_id" = current_setting('vash.user_id', true))
  );