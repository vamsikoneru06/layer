CREATE TABLE "design_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"design_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp (3) with time zone,
	CONSTRAINT "design_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "design_members" (
	"design_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'editor' NOT NULL,
	"added_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_members_design_id_user_id_pk" PRIMARY KEY("design_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "design_presence" (
	"design_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"page_id" text NOT NULL,
	"seen_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "design_presence_design_id_user_id_pk" PRIMARY KEY("design_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "design_invites" ADD CONSTRAINT "design_invites_design_id_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_invites" ADD CONSTRAINT "design_invites_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_members" ADD CONSTRAINT "design_members_design_id_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_members" ADD CONSTRAINT "design_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_presence" ADD CONSTRAINT "design_presence_design_id_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_presence" ADD CONSTRAINT "design_presence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_invites_design_idx" ON "design_invites" USING btree ("design_id");--> statement-breakpoint
CREATE INDEX "design_members_user_idx" ON "design_members" USING btree ("user_id");--> statement-breakpoint
-- Grants as 0007 gives every table (ALTER DEFAULT PRIVILEGES covers it too; this states it for these tables).
GRANT SELECT, INSERT, UPDATE, DELETE ON "design_members", "design_invites", "design_presence" TO vash_app;
--> statement-breakpoint
-- Helpers for the policies below. SECURITY DEFINER so they read past RLS (a policy on designs that read design_members
-- under RLS, whose policy reads designs, would recurse). They only answer about the signed-in user.
CREATE FUNCTION vash_is_member(design uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM design_members m WHERE m.design_id = design AND m.user_id = current_setting('vash.user_id', true))
$$;
--> statement-breakpoint
CREATE FUNCTION vash_design_owner(design uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.owner_id FROM designs d WHERE d.id = design
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION vash_is_member(uuid), vash_design_owner(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION vash_is_member(uuid), vash_design_owner(uuid) TO vash_app;
--> statement-breakpoint
-- Editors read and save a design they were let into. Creating and deleting designs stays the owner's (designs_owner).
-- The checks keep owner_id the design's owner, so an editor can never take a design or its rows over.
CREATE POLICY "designs_member_read" ON "designs" FOR SELECT TO vash_app USING (vash_is_member("id"));
--> statement-breakpoint
CREATE POLICY "designs_member_update" ON "designs" FOR UPDATE TO vash_app
  USING (vash_is_member("id"))
  WITH CHECK (vash_is_member("id") AND "owner_id" = vash_design_owner("id"));
--> statement-breakpoint
CREATE POLICY "design_pages_member" ON "design_pages" TO vash_app
  USING (vash_is_member("design_id"))
  WITH CHECK (vash_is_member("design_id") AND "owner_id" = vash_design_owner("design_id"));
--> statement-breakpoint
CREATE POLICY "design_versions_member" ON "design_versions" TO vash_app
  USING (vash_is_member("design_id"))
  WITH CHECK (vash_is_member("design_id") AND "owner_id" = vash_design_owner("design_id"));
--> statement-breakpoint
ALTER TABLE "design_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- The owner and the editors see who edits a design. Joining goes through an invite token (system scope, checked by
-- the token), so there is no insert policy: nobody adds themselves. The owner removes anyone; an editor can leave.
CREATE POLICY "design_members_read" ON "design_members" FOR SELECT TO vash_app
  USING (vash_design_owner("design_id") = current_setting('vash.user_id', true) OR vash_is_member("design_id"));
--> statement-breakpoint
CREATE POLICY "design_members_delete" ON "design_members" FOR DELETE TO vash_app
  USING (vash_design_owner("design_id") = current_setting('vash.user_id', true) OR "user_id" = current_setting('vash.user_id', true));
--> statement-breakpoint
ALTER TABLE "design_invites" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Invite links are the owner's, like share links.
CREATE POLICY "design_invites_owner" ON "design_invites" TO vash_app
  USING (vash_design_owner("design_id") = current_setting('vash.user_id', true))
  WITH CHECK ("created_by" = current_setting('vash.user_id', true) AND vash_design_owner("design_id") = current_setting('vash.user_id', true));
--> statement-breakpoint
ALTER TABLE "design_presence" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Everyone on a design sees who else is there; each person writes only their own row, and only on a design they can edit.
CREATE POLICY "design_presence_read" ON "design_presence" FOR SELECT TO vash_app
  USING (vash_design_owner("design_id") = current_setting('vash.user_id', true) OR vash_is_member("design_id"));
--> statement-breakpoint
CREATE POLICY "design_presence_write" ON "design_presence" FOR ALL TO vash_app
  USING ("user_id" = current_setting('vash.user_id', true))
  WITH CHECK (
    "user_id" = current_setting('vash.user_id', true)
    AND (vash_design_owner("design_id") = current_setting('vash.user_id', true) OR vash_is_member("design_id"))
  );
