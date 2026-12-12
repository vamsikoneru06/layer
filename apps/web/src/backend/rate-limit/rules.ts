import type { RateLimitRule } from "./limiter";

/** Spec §9.6. Keys are built by the caller (per user, per IP, per hashed email). */
export const RATE_LIMITS = {
  magicLinkPerEmail: { windowSeconds: 3_600, max: 5 },
  magicLinkPerIp: { windowSeconds: 3_600, max: 20 },
  uploadUrl: { windowSeconds: 3_600, max: 60 },
  designSave: { windowSeconds: 60, max: 120 },
  shareCreate: { windowSeconds: 3_600, max: 30 },
  sharedView: { windowSeconds: 60, max: 120 },
  publish: { windowSeconds: 86_400, max: 5 },
  report: { windowSeconds: 86_400, max: 20 },
  publicRead: { windowSeconds: 60, max: 300 },
  // Not in §9.6: design create and duplicate share this bucket; export streams every design the user owns.
  designCreate: { windowSeconds: 3_600, max: 100 },
  accountExport: { windowSeconds: 3_600, max: 5 },
  // Every other signed-in write (rename, move, delete, folders, profile) shares one per-user budget.
  userWrite: { windowSeconds: 60, max: 300 },
  // Every signed-in read of the user's own data (lists, a design, the profile) shares one per-user budget.
  userRead: { windowSeconds: 60, max: 600 },
  // Two-factor codes tried on a signed-in session, per user. Better Auth only counts attempts during its own sign-in step.
  twoFactorVerify: { windowSeconds: 900, max: 5 },
  // Browser error reports relayed to Sentry; keeps one visitor from spending the free monthly quota.
  errorReport: { windowSeconds: 60, max: 30 },
  // Pexels allows the whole app 200 searches an hour, so one person can't use them all (results are cached too).
  stockSearch: { windowSeconds: 3_600, max: 60 },
  stockImage: { windowSeconds: 3_600, max: 600 },
  // Comments on a shared design: posting is per visitor IP (no account), reads are polled every 15 seconds.
  commentPost: { windowSeconds: 600, max: 10 },
  commentRead: { windowSeconds: 60, max: 120 },
  commentReport: { windowSeconds: 3_600, max: 20 },
  // An open editor polls every 2 seconds while others are there (1,800 an hour); room for two tabs.
  designLive: { windowSeconds: 3_600, max: 3_600 },
  // The /report-a-bug form: per account, or per IP for guests.
  bugReport: { windowSeconds: 3_600, max: 10 },
  // An AI assistant's calls, per connection token: a busy session makes a few calls a second at most.
  mcpRequest: { windowSeconds: 60, max: 120 },
  // Connection tokens are cheap to make, so a loop of creates is capped per user (the live cap is 10).
  mcpTokenCreate: { windowSeconds: 3_600, max: 20 },
  // OAuth client registration is open to anyone, so it is limited per address.
  oauthRegister: { windowSeconds: 3_600, max: 20 },
  // Code exchanges per address; a legitimate client exchanges one code per connection.
  oauthToken: { windowSeconds: 600, max: 60 },
  // Rendering a page to an image costs far more than a read, so exports are limited per connection token.
  mcpExport: { windowSeconds: 3_600, max: 60 },
} as const satisfies Record<string, RateLimitRule>;
