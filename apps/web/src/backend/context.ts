import "server-only";
import { adminHandlers } from "./admin/handlers";
import { assetHandlers } from "./assets/handlers";
import { brandKitHandlers } from "./brand-kit/handlers";
import { bugReportHandlers } from "./bugs/handlers";
import { createAuth, createAuthRoute } from "./auth/auth";
import { createAuthenticator } from "./auth/current-user";
import { consoleMailer, gmailMailer, resendMailer } from "./auth/mailer";
import { loadConfig } from "./config";
import { createDb } from "../database/client";
import { CLEANUP_SCHEDULE } from "./cron/cleanup";
import { collabHandlers } from "./collab/handlers";
import { commentHandlers } from "./comments/handlers";
import { cronHandlers } from "./cron/handlers";
import { designHandlers } from "./designs/handlers";
import { designPageHandlers } from "./designs/pages-handlers";
import { folderHandlers } from "./folders/handlers";
import type { Deps } from "./deps";
import { healthHandlers } from "./health/handlers";
import type { Handler } from "./http/types";
import { createLogger } from "./logging";
import { mcpHandlers } from "./mcp/handlers";
import { fontFilesFrom } from "./export/fonts";
import { oauthHandlers } from "./mcp/oauth-handlers";
import { tokenHandlers } from "./mcp/token-handlers";
import { meHandlers } from "./me/handlers";
import { monitoringHandlers } from "./monitoring/handlers";
import { cronMonitor, reportError } from "./monitoring/sentry";
import { seoHandlers } from "./seo/handlers";
import { shareHandlers } from "./shares/handlers";
import { databaseStorage } from "./storage/database";
import { storageFileHandlers } from "./storage/handlers";
import { s3Storage } from "./storage/s3";
import { stockHandlers } from "./stock/handlers";
import { pexelsClient } from "./stock/pexels";
import { templateHandlers } from "./templates/handlers";
import { publicTemplate } from "./templates/public";
import { userHandlers } from "./users/handlers";

function build() {
  const config = loadConfig(process.env);
  // With a DSN, every logged error also goes to Sentry (instrumentation.ts initialises it).
  const logger = createLogger(undefined, undefined, config.sentryDsn ? reportError : undefined);
  const { db } = createDb(config.databaseUrl, (err) => logger.error("db.idle_client_error", { err }));
  const now = () => new Date();
  const mailer =
    config.mail.kind === "resend" ? resendMailer(config.mail) : config.mail.kind === "gmail" ? gmailMailer(config.mail) : consoleMailer(logger);
  const auth = createAuth({ db, config, mailer, now });
  const deps: Deps = { db, config, logger, now, authenticate: createAuthenticator(auth, db) };
  // An S3-compatible bucket when configured; otherwise photos are kept in the database itself.
  const storage = config.storage ? s3Storage(config.storage) : databaseStorage({ db, secret: config.authSecret, origin: config.appOrigin, now });
  return {
    auth: createAuthRoute(auth, { db, config, now, mailer, logger }),
    health: healthHandlers(deps),
    folders: folderHandlers(deps),
    designs: designHandlers(deps, storage),
    designPages: designPageHandlers(deps),
    me: meHandlers(deps),
    brandKit: brandKitHandlers(deps),
    tokens: tokenHandlers(deps),
    mcp: mcpHandlers(deps, { storage, fonts: fontFilesFrom(config.appOrigin) }),
    oauth: oauthHandlers(deps),
    templates: templateHandlers(deps, storage),
    shares: shareHandlers(deps, storage),
    collab: collabHandlers(deps, storage),
    comments: commentHandlers(deps),
    users: userHandlers(deps),
    admin: adminHandlers(deps, storage),
    bugReports: bugReportHandlers(deps),
    assets: assetHandlers(deps, storage),
    cron: cronHandlers(deps, storage, config.cronSecret, config.sentryDsn ? cronMonitor("cleanup", CLEANUP_SCHEDULE) : undefined),
    seo: seoHandlers(deps),
    storageFiles: storageFileHandlers(deps, !config.storage),
    publicTemplate: (id: string) => publicTemplate(db, id),
    monitoring: monitoringHandlers(deps),
    stock: stockHandlers(deps, config.pexelsApiKey ? pexelsClient(config.pexelsApiKey) : null),
  };
}

export type App = ReturnType<typeof build>;

let app: App | undefined;

/** Lazy, so `next build` never needs runtime env; built once per server instance on the first request. */
export function route(pick: (app: App) => Handler | ((req: Request) => Promise<Response>)): Handler {
  return (req, ctx) => pick((app ??= build()))(req, ctx);
}

/** The same lazily built app, for server components that read data directly (template pages). */
export const server = (): App => (app ??= build());
