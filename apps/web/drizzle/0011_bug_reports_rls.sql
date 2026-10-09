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
