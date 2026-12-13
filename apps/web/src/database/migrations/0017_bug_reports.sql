CREATE TABLE "bug_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" text,
	"summary" text NOT NULL,
	"expected" text DEFAULT '' NOT NULL,
	"steps" text DEFAULT '' NOT NULL,
	"page" text DEFAULT '' NOT NULL,
	"user_agent" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bug_reports_status_check" CHECK ("bug_reports"."status" in ('open', 'fixed', 'dismissed'))
);
--> statement-breakpoint
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_resolved_by_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bug_reports_queue_idx" ON "bug_reports" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "bug_reports_reporter_idx" ON "bug_reports" USING btree ("reporter_id");--> statement-breakpoint
-- Grants as 0007 gives every table (ALTER DEFAULT PRIVILEGES covers it too; this states it for this table).
GRANT SELECT, INSERT, UPDATE, DELETE ON "bug_reports" TO vash_app;
--> statement-breakpoint
-- Bug reports under row-level security (see 0007): a signed-in user files and sees only their own; admins work the
-- whole queue. Guest reports and the cleanup cron run as the owning role, outside these policies.
ALTER TABLE "bug_reports" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "bug_reports_read" ON "bug_reports" FOR SELECT TO vash_app
  USING (
    "reporter_id" = current_setting('vash.user_id', true)
    OR EXISTS (SELECT 1 FROM "user" u WHERE u."id" = current_setting('vash.user_id', true) AND u."role" = 'admin')
  );
--> statement-breakpoint
CREATE POLICY "bug_reports_insert" ON "bug_reports" FOR INSERT TO vash_app
  WITH CHECK ("reporter_id" = current_setting('vash.user_id', true));
--> statement-breakpoint
CREATE POLICY "bug_reports_resolve" ON "bug_reports" FOR UPDATE TO vash_app
  USING (EXISTS (SELECT 1 FROM "user" u WHERE u."id" = current_setting('vash.user_id', true) AND u."role" = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM "user" u WHERE u."id" = current_setting('vash.user_id', true) AND u."role" = 'admin'));
