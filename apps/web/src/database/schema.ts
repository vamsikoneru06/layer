import { relations, sql, type SQL } from "drizzle-orm";
import { boolean, check, customType, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { Doc } from "@vash/schema";

/** Millisecond precision so keyset cursors round-trip through JavaScript Dates exactly. */
const ts = (name: string) => timestamp(name, { withTimezone: true, precision: 3 });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () => ts("updated_at").notNull().defaultNow();
const emptyTextArray = sql`'{}'::text[]`;

// ── Better Auth core ─────────────────────────────────────────────────────────
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // Better Auth's two-factor plugin (not settable from any request body).
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    // VASH extensions. Deliberately NOT declared to Better Auth, so sign-up bodies can never set them.
    handle: text("handle").unique(),
    role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
    interests: text("interests").array().notNull().default(emptyTextArray),
    onboardedAt: ts("onboarded_at"),
  },
  (t) => [check("user_role_check", sql`${t.role} in ('user', 'admin')`)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    // VASH: when this session last passed a two-factor code (admin tools need a recent one). Not declared to Better Auth.
    twoFactorVerifiedAt: ts("two_factor_verified_at"),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Lets Better Auth read a session and its user in one joined query (`advanced.database.joins`). */
export const sessionRelations = relations(session, ({ one }) => ({ user: one(user, { fields: [session.userId], references: [user.id] }) }));
export const userRelations = relations(user, ({ many }) => ({ sessions: many(session) }));

/** Better Auth's two-factor plugin: the TOTP secret and backup codes, both encrypted with BETTER_AUTH_SECRET. */
export const twoFactor = pgTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    verified: boolean("verified").notNull().default(true),
    failedVerificationCount: integer("failed_verification_count").notNull().default(0),
    lockedUntil: ts("locked_until"),
  },
  (t) => [index("two_factor_user_idx").on(t.userId)],
);

export const authSchema = { user, session, account, verification, twoFactor };

// ── VASH domain ─────────────────────────────────────────────────────────────
export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("folders_owner_idx").on(t.ownerId, t.createdAt, t.id)],
);

export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = system asset (seed stickers, seed template photos). */
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["photo", "thumbnail", "sticker", "video", "audio", "font"] }).notNull(),
    visibility: text("visibility", { enum: ["private", "public"] }).notNull().default("private"),
    status: text("status", { enum: ["pending", "ready"] }).notNull().default("pending"),
    storageKey: text("storage_key").notNull().unique(),
    mime: text("mime", { enum: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml", "video/mp4", "video/webm", "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "font/ttf", "font/otf", "font/woff2"] }).notNull(),
    bytes: integer("bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    /** Length of a video clip or sound file, read from the file when its upload completes. Null for images. */
    durationMs: integer("duration_ms"),
    /** A sound file's name as uploaded, so the person can tell their music apart. Null for everything else. */
    name: text("name"),
    /** Set on the system-owned public copies a published template uses; they go when it goes. */
    templateId: uuid("template_id").references((): AnyPgColumn => templates.id, { onDelete: "cascade" }),
    /** The original a published copy was made from, so a republish can reuse the copy. No FK: the original may be deleted. */
    sourceAssetId: uuid("source_asset_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("assets_owner_idx").on(t.ownerId, t.createdAt, t.id),
    index("assets_template_idx").on(t.templateId),
    // A template's photo copies belong to no user. They're public while the template is, private while it's hidden.
    check("assets_template_copy_check", sql`${t.templateId} is null or ${t.ownerId} is null`),
    index("assets_pending_idx").on(t.status, t.createdAt),
    check("assets_kind_check", sql`${t.kind} in ('photo', 'thumbnail', 'sticker', 'video', 'audio', 'font')`),
    check("assets_visibility_check", sql`${t.visibility} in ('private', 'public')`),
    check("assets_status_check", sql`${t.status} in ('pending', 'ready')`),
    check(
      "assets_mime_check",
      sql`${t.mime} in ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'font/ttf', 'font/otf', 'font/woff2')`,
    ),
    check("assets_video_check", sql`(${t.kind} = 'video') = (${t.mime} in ('video/mp4', 'video/webm')) and (${t.durationMs} is null or ${t.kind} in ('video', 'audio'))`),
    check(
      "assets_audio_check",
      sql`(${t.kind} = 'audio') = (${t.mime} in ('audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg')) and (${t.name} is null or (${t.kind} in ('audio', 'font') and char_length(${t.name}) <= 120)) and (${t.kind} = 'font') = (${t.mime} in ('font/ttf', 'font/otf', 'font/woff2'))`,
    ),
    check("assets_bytes_check", sql`${t.bytes} > 0`),
  ],
);

export const templates = pgTable(
  "templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = seed template. */
    authorId: text("author_id").references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    category: text("category").notNull(),
    tags: text("tags").array().notNull().default(emptyTextArray),
    format: text("format").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    status: text("status", { enum: ["published", "hidden"] }).notNull().default("published"),
    featured: boolean("featured").notNull().default(false),
    currentVersion: integer("current_version").notNull().default(1),
    usesCount: integer("uses_count").notNull().default(0),
    /** title + tags, written by the service; the only full-text-indexed column (array_to_string is not immutable). */
    searchText: text("search_text").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("templates_search_idx").using("gin", sql`to_tsvector('simple', ${t.searchText})`),
    index("templates_gallery_idx").on(t.status, t.createdAt, t.id),
    index("templates_author_idx").on(t.authorId),
    index("templates_popular_idx").on(t.status, t.usesCount, t.id),
    check("templates_status_check", sql`${t.status} in ('published', 'hidden')`),
  ],
);

export const templateVersions = pgTable(
  "template_versions",
  {
    templateId: uuid("template_id").notNull().references(() => templates.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    doc: jsonb("doc").$type<Doc>().notNull(),
    thumbnailAssetId: uuid("thumbnail_asset_id").references(() => assets.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.templateId, t.version] })],
);

export const templateUses = pgTable(
  "template_uses",
  {
    templateId: uuid("template_id").notNull().references(() => templates.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.templateId, t.userId, t.day] })],
);

/** A user's saved brand: colours, fonts and a logo to apply to any template in one step (roadmap M4). One per user. */
export const brandKits = pgTable("brand_kits", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  colors: text("colors").array().notNull().default(emptyTextArray),
  fonts: text("fonts").array().notNull().default(emptyTextArray),
  logoAssetId: uuid("logo_asset_id").references(() => assets.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const designs = pgTable(
  "designs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    doc: jsonb("doc").$type<Doc>().notNull(),
    // Kept by Postgres on every write, so design lists read them without loading whole documents (up to 1 MB each).
    format: text("format").generatedAlwaysAs((): SQL => sql`${designs.doc} -> 'meta' ->> 'format'`),
    width: integer("width").generatedAlwaysAs((): SQL => sql`round((${designs.doc} -> 'artboard' ->> 'width')::numeric)::int`),
    height: integer("height").generatedAlwaysAs((): SQL => sql`round((${designs.doc} -> 'artboard' ->> 'height')::numeric)::int`),
    version: integer("version").notNull().default(1),
    sourceTemplateId: uuid("source_template_id").references(() => templates.id, { onDelete: "set null" }),
    sourceTemplateVersion: integer("source_template_version"),
    thumbnailAssetId: uuid("thumbnail_asset_id").references(() => assets.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** Set while the design is in its owner's Trash; the daily cleanup deletes it for good 30 days later. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("designs_owner_idx").on(t.ownerId, t.updatedAt, t.id),
    index("designs_trash_idx").on(t.ownerId, t.deletedAt, t.id).where(sql`${t.deletedAt} is not null`),
  ],
);

/** Earlier versions of a design, kept on save (see designs/service.ts). Deleted with the design or the owner. */
/** A page 2..n inside a kept version. */
export interface VersionPage {
  id: string;
  position: number;
  doc: Doc;
}

export const designVersions = pgTable(
  "design_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** The design's version number when this content was current. */
    version: integer("version").notNull(),
    title: text("title").notNull(),
    doc: jsonb("doc").$type<Doc>().notNull(),
    /** Pages 2..n as they were, in order. Null on versions kept before pages had history: those restore page 1 only. */
    pages: jsonb("pages").$type<VersionPage[]>(),
    createdAt: createdAt(),
  },
  (t) => [index("design_versions_design_idx").on(t.designId, t.createdAt.desc())],
);

/**
 * Pages 2..n of a design. Page 1 is the design's own `doc`, so it has no row here. Deleted with the design or the owner.
 */
export const designPages = pgTable(
  "design_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** 2 or more: the design's own page is position 1. Gaps are fine after a delete. */
    position: integer("position").notNull(),
    doc: jsonb("doc").$type<Doc>().notNull(),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("design_pages_design_position_idx").on(t.designId, t.position), index("design_pages_owner_idx").on(t.ownerId)],
);

/**
 * Comments left on a shared design by anyone with its link (no account; the name is typed in). Reported comments are
 * hidden from visitors at once and kept for the owner to review. Deleted with the design or the owner.
 */
export const designComments = pgTable(
  "design_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    body: text("body").notNull(),
    reportedAt: ts("reported_at"),
    createdAt: createdAt(),
  },
  (t) => [index("design_comments_design_idx").on(t.designId, t.createdAt.desc())],
);

/** People the owner let edit a design. The owner is not a row here; quotas and `owner_id` columns stay the owner's. */
export const designMembers = pgTable(
  "design_members",
  {
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["editor"] }).notNull().default("editor"),
    addedAt: ts("added_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.designId, t.userId] }), index("design_members_user_idx").on(t.userId)],
);

/** Links that let a signed-in user join a design as an editor. Like share links, only the token's hash is kept. */
export const designInvites = pgTable(
  "design_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    /** SHA-256 of the 128-bit token; the token itself is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("design_invites_design_idx").on(t.designId)],
);

/** Who has a design open, and on which page. One row per person, overwritten as they work; old rows are ignored. */
export const designPresence = pgTable(
  "design_presence",
  {
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    pageId: text("page_id").notNull(),
    seenAt: ts("seen_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.designId, t.userId] })],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templateId: uuid("template_id").notNull().references(() => templates.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason", { enum: ["spam", "inappropriate", "copyright", "privacy", "other"] }).notNull(),
    note: text("note").notNull().default(""),
    status: text("status", { enum: ["open", "actioned", "dismissed"] }).notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: ts("resolved_at"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("reports_template_reporter_unique").on(t.templateId, t.reporterId),
    index("reports_queue_idx").on(t.status, t.createdAt, t.id),
    check("reports_reason_check", sql`${t.reason} in ('spam', 'inappropriate', 'copyright', 'privacy', 'other')`),
    check("reports_status_check", sql`${t.status} in ('open', 'actioned', 'dismissed')`),
  ],
);

/** Bug reports from the /report-a-bug form. Guests send them too (no reporter); deleted with the account and after CLEANUP.bugReportRetentionMs. */
export const bugReports = pgTable(
  "bug_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "cascade" }),
    summary: text("summary").notNull(),
    expected: text("expected").notNull().default(""),
    steps: text("steps").notNull().default(""),
    /** The path the reporter came from, with no query string, fragment or share token. */
    page: text("page").notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    status: text("status", { enum: ["open", "fixed", "dismissed"] }).notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => user.id, { onDelete: "set null" }),
    resolvedAt: ts("resolved_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("bug_reports_queue_idx").on(t.status, t.createdAt, t.id),
    index("bug_reports_reporter_idx").on(t.reporterId),
    check("bug_reports_status_check", sql`${t.status} in ('open', 'fixed', 'dismissed')`),
  ],
);

export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
    /** SHA-256 of the 128-bit token; the token itself is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("share_links_design_idx").on(t.designId)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** No foreign key: entries must outlive the accounts they describe. */
    actorId: text("actor_id").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: ts("window_start").notNull(),
    count: integer("count").notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index("rate_limits_window_idx").on(t.windowStart)],
);

export const storageDeletions = pgTable(
  "storage_deletions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bucket: text("bucket", { enum: ["private", "public"] }).notNull(),
    storageKey: text("storage_key").notNull(),
    attempts: integer("attempts").notNull().default(0),
    createdAt: createdAt(),
    /** Not processed before this time (upload URLs stay usable until they expire). */
    notBefore: ts("not_before").notNull().defaultNow(),
    /** Set for objects that count toward an uploader's quota until they're actually gone. No FKs: rows outlive both. */
    ownerId: text("owner_id"),
    assetId: uuid("asset_id"),
    bytes: integer("bytes"),
  },
  (t) => [
    check("storage_deletions_bucket_check", sql`${t.bucket} in ('private', 'public')`),
    index("storage_deletions_due_idx").on(t.notBefore, t.createdAt, t.id),
    index("storage_deletions_owner_idx").on(t.ownerId),
    index("storage_deletions_asset_idx").on(t.assetId),
  ],
);

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (v) => (typeof Buffer !== "undefined" ? Buffer.from(v.buffer, v.byteOffset, v.byteLength) : v),
  fromDriver: (v) => new Uint8Array(v),
});

/**
 * File bytes for the built-in storage used when no external object storage (S3 API) is configured:
 * photos live in the database itself, so uploads work with no extra service.
 */
export const storedObjects = pgTable(
  "stored_objects",
  {
    bucket: text("bucket", { enum: ["private", "public"] }).notNull(),
    key: text("key").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.bucket, t.key] }), check("stored_objects_bucket_check", sql`${t.bucket} in ('private', 'public')`)],
);

/**
 * Connection tokens for AI assistants (MCP, backend/mcp). Only the SHA-256 of the token is stored; the token itself
 * is shown once, when it is created. Revoking sets `revoked_at`, so the row stays for the audit trail.
 */
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    /** The first characters of the token, so the owner can tell tokens apart. Not enough to use one. */
    prefix: text("prefix").notNull(),
    scopes: text("scopes").array().notNull(),
    expiresAt: ts("expires_at").notNull(),
    lastUsedAt: ts("last_used_at"),
    revokedAt: ts("revoked_at"),
    createdAt: createdAt(),
    /** OAuth connections only: the client that asked, and the refresh token that renews the access token above. */
    clientId: text("client_id"),
    refreshHash: text("refresh_hash").unique(),
    /** The refresh token it replaced. Presenting it again means the old copy was used: the connection is disconnected. */
    previousRefreshHash: text("previous_refresh_hash"),
    refreshRotatedAt: ts("refresh_rotated_at"),
    refreshExpiresAt: ts("refresh_expires_at"),
  },
  (t) => [
    index("api_tokens_user_idx").on(t.userId, t.createdAt),
    check("api_tokens_scopes_check", sql`cardinality(${t.scopes}) > 0 and ${t.scopes} <@ array['read', 'write']::text[]`),
  ],
);

/**
 * AI assistants that registered themselves over OAuth (RFC 7591), so a user can connect them from the assistant's own
 * connector page. Public clients only: no secret, PKCE proves the caller. Holds no user data.
 */
export const oauthClients = pgTable("oauth_clients", {
  clientId: text("client_id").primaryKey(),
  clientName: text("client_name").notNull(),
  redirectUris: text("redirect_uris").array().notNull(),
  createdAt: createdAt(),
});

/** An authorization code, stored as a hash. Single use, and gone after `expires_at` (see backend/mcp/oauth.ts). */
export const oauthCodes = pgTable(
  "oauth_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    clientId: text("client_id").notNull().references(() => oauthClients.clientId, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    codeChallenge: text("code_challenge").notNull(),
    scopes: text("scopes").array().notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("oauth_codes_expiry_idx").on(t.expiresAt)],
);
