# Handoff for Antigravity: VASH editor (worktrees/video)

Written 2026-12-08 by Claude Code, so Antigravity can carry on until Claude's limit resets. Read this whole file,
then `AGENTS.md`. The full history of earlier rounds is in `HANDOFF-video-editor.md` (Rounds 1 to 11).

## 1. Where the work is

- Folder: `C:\Users\koner\OneDrive\Documents\Cyber Sec\VASH\worktrees\video`
- Branch: `feat/video-editor`. Last commit: `39417fd feat: banner and slide sizes, Present slideshow, and your own
  graphics`, on top of `476e020` (the finish-batch merge). All local, not pushed. Only the two handoff notes
  (`ANTIGRAVITY-HANDOFF.md`, `HANDOFF-video-editor.md`) are left uncommitted, on purpose.
- Never run `git stash`, `git reset`, `git checkout -- .`, `git clean` or switch branches in this folder. If the
  owner wants a safe point for your work, make a normal local commit on `feat/video-editor`.
- Do not push and do not open a PR unless the owner asks.
- Leave these alone: the main checkout, `worktrees/finish-batch`, any other `worktrees/*`, and the old Antigravity
  checkout `~/.gemini/antigravity/worktrees/VASH/video_editor_timeline_export` (the owner chose this one instead).

## 2. Hard rules (from AGENTS.md and the owner)

- Everything free. Ask the owner before adding any service, package with a paid tier, or API.
- Keys live only in `apps/web/.env.local`. Never print, copy, commit or paste them anywhere.
- Design: monochrome "Liquid Glass" (`glass-panel`, `glass-btn glass-secondary`, `GlassSurface`), colour tokens from
  `apps/web/src/app/globals.css`. No pill buttons (use `rounded-lg`/`rounded-xl`), no emoji icons (use
  `lucide-react`), **no em dashes in anything a user reads**, no purple gradients, no fake numbers or reviews, no
  AI images, no "Made with AI", few animations, plain true copy.
- Strict CSP: self-host fonts and images; no third-party script, font or image hosts.
- Documents hold asset ids, never URLs.
- `/terms` and `/privacy` must stay true: any change to what is uploaded or stored updates them in the same change.
- Users must be 18+. Anything made public needs a way to report it.
- Every API resource is owner-scoped; keep the cross-user tests passing. A new table with user data needs a
  row-level security policy.

## 3. What was done in the last round (commit 39417fd)

| Feature | Files |
|---|---|
| 5 new sizes: Presentation 1920x1080, YouTube channel banner 2560x1440, LinkedIn banner 1584x396, X header 1500x500, Facebook cover 1640x624. New category group "Work and profiles" (Presentations, Banners and covers) | `packages/schema/src/types.ts`, `packages/schema/src/constants.ts`, `apps/web/src/frontend/lib/designs.ts`, `apps/web/src/frontend/components/designs/dashboard.tsx` |
| 15 templates, 3 per new size (text kept inside each site's safe area) | `apps/web/templates/seed-templates.ts`, `apps/web/templates/seed/*.json` (63 files), `apps/web/templates/seed.test.ts` (allows 3 per format for the 5 newer sizes) |
| **Present**: header button and View > Present. Full-screen slideshow of all pages, drawn by the export path. Arrows, Space, PageUp/PageDown, Home/End, click (left third goes back), Escape stops. Hidden for video designs | `apps/web/src/frontend/components/editor/present-view.tsx`, `apps/web/src/frontend/lib/present.ts` (+ test), `editor-actions.ts` (+ test), `editor-header.tsx`, `workspace.tsx` |
| **Your own graphics** (logos, cut-outs, stickers): asset kind `sticker`. Media page has a Graphics tab; the editor's Stickers panel has a "Yours" tab that uploads and places them as sticker layers. Remixes copy them. First sticker tab renamed "Still" so four tabs fit | `backend/assets/handlers.ts`, `service.ts`, `repository.ts`, `uploads.test.ts`, `backend/shares/remix.ts`, `frontend/lib/api.ts` (`listGraphics`, `uploadPhoto(file, kind)`), `frontend/components/media/media-view.tsx`, `frontend/components/editor/stickers-panel.tsx`, `frontend/components/editor/your-graphics.tsx` |
| Terms and Privacy mention graphics | `apps/web/src/app/terms/page.tsx`, `apps/web/src/app/privacy/page.tsx` |

Verified: web typecheck and eslint clean; schema 90 tests and web 934 tests pass. In the browser: the template list
with the new categories, Present on a 2-page design (arrows, Escape), uploading a graphic on Media > Graphics, and
placing it from Stickers > Yours.

## 4. How to run it

`pnpm` is not on PATH on this machine. Use `npx` inside each package (or `corepack pnpm ...`).

Pick your own free port for the database. **Ports 5433, 5434, 5436, 5447, 5520 and 5561 belong to other sessions:
never write to them.** Example with 5570 (in-memory, wiped when it stops):

```powershell
npx -y -p @electric-sql/pglite-socket@0.2.11 -p @electric-sql/pglite pglite-server --db=memory:// --port=5570 --max-connections=10
```

In a second terminal, from `apps/web`:

```powershell
$env:DATABASE_URL = "postgres://postgres@127.0.0.1:5570/postgres"
npx drizzle-kit migrate
npx tsx scripts/seed.ts
$env:APP_ORIGIN = "http://localhost:3770"
$env:BETTER_AUTH_SECRET = [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
npx next dev -p 3770
```

- Sign in with a test address such as `video-check@example.test`: with no mail keys, the sign-in link is printed in
  the dev server's log.
- With no `STORAGE_*` keys, uploads are stored in the database (50 MB per user), so uploads work locally.
- Below 1024 px the editor uses a phone layout: a dock at the bottom opens Add, Edit, Layers and Pages as sheets.
- The editor redraws on `requestAnimationFrame`, so a hidden tab draws nothing. For automated checks use
  `editor.exportPng()` or DOM state, not screenshots.

## 5. Checks before saying anything is done

From `packages/schema`, `packages/engine` and `apps/web`:

```powershell
npx tsc --noEmit -p .
npx eslint .
npx vitest run --maxWorkers=3
```

Use `--maxWorkers=3` for the web tests: with more workers the in-memory database setup times out on this machine.
Then check the change in a real browser, in light and dark mode, and at phone width (except the editor itself).

## 6. Gotchas that cost time

- **There is no Prettier config.** Do not run Prettier: it rewraps files to 80 columns and turns a small change
  into a huge diff. The code style is long lines (about 160 to 200 characters). Match the surrounding code.
- The ESLint config has no `react-hooks` or `@next/next` plugins. An `// eslint-disable-next-line react-hooks/...`
  comment is itself an error ("Definition for rule ... was not found"). Don't add those comments.
- The editor page (`/edit/[id]`) is **not** inside `SessionProvider`, so `useSession()` stays "loading" there.
  In the editor, call the API and treat a 401 as a guest (as `photos-panel.tsx` and `your-graphics.tsx` do).
- Dark mode comes from `prefers-color-scheme` or `data-theme` on `<html>`. A `dark` class does nothing.
- Templates: edit `apps/web/templates/seed-templates.ts`, then run `npx tsx templates/build-seed.ts` from `apps/web`.
  `seed.test.ts` checks the file count (63 now), the per-format minimums, that text stays on the canvas, and that
  `content.length <= maxChars`. Re-run `npx tsx scripts/seed.ts` to load them into your database.
- Migrations go up to `0014_video_assets.sql`. Drizzle skips a migration that is older than the last one applied,
  so a database created before the merge must be recreated, not migrated.
- Asset kinds are `photo | thumbnail | sticker | video`, enforced by a database check constraint. A new kind (for
  example `audio`) needs a new migration (0015) that changes `assets_kind_check`, plus server validation, plus Terms
  and Privacy.
- Every edit is a `Command` through `EditorCore.dispatch` (one undo step); drags use transactions. Lock rules are
  enforced in the engine (`policy.ts`), not only in the UI.
- A node's `transform.x/y` is its centre.

## 7. What to do next (in this order)

1. **Dark mode and phone-width check** of the last round: the Present controls, Stickers > Yours, the Media page's
   three tabs plus its upload button at phone width (it may wrap), and the new template thumbnails. The browser
   pane used last time would not switch to dark, so this was never checked.
2. **More templates for the 5 new sizes**: 3 more each (6 per size), then remove the `NEWER_FORMATS` exception in
   `templates/seed.test.ts`. Use only the sample photo keys already seeded (the list in
   `apps/web/scripts/fetch-sample-photos.ts`) and the allowed fonts (the font allowlist in `packages/schema`).
3. **Template drafts with graphics**: `apps/web/src/backend/templates/draft.ts` only accepts `photo` assets; decide
   with the owner whether a published template may contain the author's own graphics (it would make them public).
4. **More editor tools** (the owner asked for "more editor tools, more editings", Canva-like). Good candidates that
   need no new service: text effects (outline, curved text, highlight), image crop presets and flip in the toolbar,
   a colour picker with the brand kit's colours, align-to-page buttons in the floating toolbar, charts or tables
   from simple data, QR codes drawn locally. Keep each one small, tested, and in the existing panels.
5. **Audio and music for video designs** (not started; the biggest piece). It needs: an audio track in the video
   schema (`packages/schema`, with a document migration), upload with MP3/M4A/WAV/OGG sniffing and a length limit on
   the server, a new asset kind (migration 0015), playback in sync with the timeline (`frontend/lib/video-playback.ts`,
   `frontend/lib/clip-audio.ts` already routes clip sound through a shared Web Audio bus that export records), volume and
   trim on the timeline, and Terms and Privacy updates (music rights: Terms already say to upload only sound you may use).
6. **Known bug to fix**: `use-create-design` treats an error from `/api/me` as "guest", so a signed-in person whose
   `/api/me` fails gets a design saved only in the browser. It should show an error and retry instead.
7. **Presenting video designs** is hidden for now. If wanted: play the video full screen with the existing player.

Write what you change into `HANDOFF-video-editor.md` as "Round 12 (Antigravity)", with the files touched and what you
checked, so Claude can pick it up after the reset.

## 8. Not used, and why (if the owner asks again)

- monid.ai: social-media data only, no editor assets.
- Adobe Stock: its licence doesn't allow redistributing assets inside an app, downloads spend credits, and much of
  it is AI-generated (forbidden by the design rules).
