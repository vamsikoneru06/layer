# Connect an AI assistant (MCP): design

Status: approved by the owner on 2026-12-09 for "MCP only". The owner's earlier "AI tools: not planned" decision (roadmap, free-stack) is reversed for this version only.

## What it is

A signed-in user creates a connection token in Settings and gives it to an AI assistant that speaks MCP (Claude Code, or another client that can send an `Authorization` header). The assistant can then list and edit the user's own designs through a small set of tools. The user's own assistant does the thinking and pays for it. VASH hosts no model and holds no model key.

## Not in this version

- No image generation. The assistant arranges text, shapes and the user's own photos. AGENTS.md forbids AI-generated images.
- No server-side PNG export. Export happens in the editor, so the assistant returns a link.
- No photo upload from the assistant, no delete, no restore of versions, no sharing.
- No OAuth. Clients that only accept an OAuth connector (the claude.ai web connector, for example) cannot connect yet.
- Only still designs (not video). Only page 1 of a multi-page design is read and edited.
- Only the owner's designs. A design the user can edit as a collaborator is not reachable.

## Decisions

1. **Protocol.** Stateless MCP over HTTP (`POST /api/mcp`), JSON responses only, no streaming. JSON-RPC is written by hand to avoid a new dependency (AGENTS.md: ask before adding a service; a library is not a service, but the surface is small enough to keep in-house).
2. **Tokens.** `vash_mcp_` followed by 32 random bytes (base64url). Only the SHA-256 hash is stored. Shown once at creation. Expires after 180 days. Revocable at any time. At most 10 active tokens per user.
3. **Scopes.** `read` (list, get, link, list photos) and `write` (create, add or edit text, add a photo). A read-only token never sees write tools in `tools/list`, and a write call with it is refused.
4. **Tenancy.** Every token acts as its user. Tools use the owner-scoped repository functions, so row-level security also applies (the request runs under `runAsUser`). Token lookup runs as the system, because the token is the only identity at that point.
5. **Concurrency.** Writes go through `saveDesignDoc` with the version the assistant read. A stale write is refused and the assistant must read again.
6. **Validation.** Every edit is applied with the engine's pure functions (`createNode`, `applyCommand`, `fillPhotos`) and then checked by `validateDoc` and the photo ownership check inside `saveDesignDoc`.
7. **Rate limits.** 120 MCP requests per token per minute. 20 token creations per user per hour.
8. **Audit.** Token creation and revocation are written to the audit log (`mcp_token.create`, `mcp_token.revoke`).
9. **Origin.** MCP clients send no browser `Origin` header, so the endpoint doesn't use the cross-origin check. Bearer tokens are not sent by browsers automatically, so this does not open CSRF.

## Data

New table `api_tokens` (migration 0015): `id, user_id, name, token_hash (unique), prefix, scopes (read|write), expires_at, last_used_at, revoked_at, created_at`. Row-level security policy for `vash_app`, owner only. Additive migration, safe with the code already serving.

## Privacy and legal

The assistant receives design text, layer names and photo ids, sizes and dates. It does not receive photo files or signed URLs. Terms and Privacy must say so, and that the user's assistant handles its own data under its own provider's terms. Done in the same change.

## Done when

- Tests cover: token hashing and lookup, expiry, revocation, the per-user cap, cross-user isolation on every tool, read-only refusal, stale-version refusal, another user's photo refused, video refused, and the JSON-RPC methods.
- `pnpm -r test`, `pnpm typecheck` and `pnpm lint` pass.
- The Settings section creates, lists and revokes tokens.
