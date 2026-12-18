# Handoff: VASH video editor (worktrees/video)

Written 2026-12-08 by a Claude Code session that is out of room. For Antigravity (or anyone) to continue.

## Where things are

- Checkout: `worktrees/video`, branch `feat/video-editor`. The owner chose this checkout over the older
  Antigravity video checkout (`~/.gemini/antigravity/worktrees/VASH/video_editor_timeline_export`, leave that one untouched).
- **Committed locally, not pushed** (owner said "combine them" on 2026-12-08): 06af41e (video work), 1d840a5 (finish-batch work,
  on its own branch), 476e020 (the merge of feat/finish-batch into feat/video-editor). No PR yet; push or open one only when the owner asks.
- Read `AGENTS.md` first. Hard rules that matter here:
  - Everything free, no new services without asking. Keys only in `apps/web/.env.local`, never print or copy them.
  - Design rules: no pill buttons, no emoji icons (lucide-react), no em dashes in UI copy, no fake numbers/reviews,
    no purple gradients, no AI images, monochrome "Liquid Glass" look, plain true copy.
  - CSP is strict: self-host everything (`img-src 'self' blob: data:`).
  - Terms (`/terms`) and Privacy (`/privacy`) must stay true when data handling changes.
- `worktrees/finish-batch` is merged in here now; leave that checkout itself alone. Never stash, reset or switch branches in shared checkouts.

## What this editor has (all uncommitted, all tested)

Earlier rounds: Antigravity's tools ported (motions incl. loops, trim to playhead, background removal, auto enhance,
clip sound), 33 effects (incl. Halftone, VHS, Light leak, Vignette, Zoom blur, Neon edge, Particles: Snow/Rain/Confetti),
22 synthesised sounds, S/Q/W keys (split, trim start, trim end), export clip-sound sync (`whenClipsPlaying` in
`apps/web/src/frontend/lib/video-playback.ts`), sticker search by category.

Last round (this handoff): **a sticker library of 1,148 new items**
- 330 static stickers and 508 animated stickers made from Lucide icons (ISC licence, already a dependency; licence copied to
  `public/stickers/LICENSE-lucide.txt`), in die-cut, badge, tile and ink styles, with 19 motions (beat, ring, spin, float,
  bounce, draw-on, twinkle, drive...).
- 310 overlays (234 static, 76 animated): frames, mats, film strip, tape, torn paper, viewfinder, cinema bars, fades,
  vignettes, light leaks, lower thirds, floating hearts, confetti, snow, rain, bokeh, glow and moving borders, REC/LIVE.
  Each overlay has 4 files (tall 9:16, portrait 5:7, square, wide 16:9); the panel shows and inserts the one that fits the page.
- Plus the 99 hand-drawn stickers from before (15 animated, now category "Doodles").

### Files of the last round
| File | What |
|---|---|
| `apps/web/scripts/build-stickers.ts` | Generator: writes `public/stickers/{s,a,o}/*.svg` and `src/shared/sticker-library.ts`. Deterministic. |
| `apps/web/src/shared/sticker-library.ts` | Generated registry (compact strings, ~24 KB). Commit it. |
| `apps/web/src/shared/sticker-ids.ts` | `libraryStickerId(path)`: id = hash of the file path, so ids never shift. Pinned in a test. |
| `apps/web/src/shared/stickers.ts` | Registry: `kind` (static/animated/overlay), `group`/`aspect` for overlays, `overlayAspectFor(w,h)`. |
| `apps/web/src/shared/stickers.test.ts` | New: unique v4 ids, counts (300+/500+/300+), pinned id, old ids still work, aspect choice. |
| `apps/web/src/frontend/components/editor/stickers-panel.tsx` | Rewritten: Stickers / Animated / Overlays (`Segmented` from fields.tsx), categories per tab, search, "Show more" paging (60 at a time), overlay tiles on a grey background. |
| `packages/engine/src/timeline.ts` | `insertStickerLayer(core, ref, name, { cover })`: overlays fill the whole page. Tests in `timeline.test.ts`. |
| `apps/web/package.json` | `dev` and `build` now run `tsx scripts/build-stickers.ts` first (about 3 s); new `stickers:build` script. |
| `.gitignore` | Ignores `apps/web/public/stickers/{s,a,o}/` (generated, about 14 MB). |

## Left to do

1. **Check the last full test run.** Run and confirm all pass:
   ```
   cd packages/engine && npx vitest run && npx tsc --noEmit -p .
   cd apps/web && npx tsc --noEmit -p . && npx eslint . && npx vitest run --maxWorkers=3
   ```
   After this round: engine 342 tests pass, engine typecheck clean, web typecheck clean, eslint clean on the
   changed files, new web sticker tests (5) pass, full web suite 587 passed (70 files), full web
   `eslint .` clean. Done: nothing left here unless you change code.
2. **Browser check of the new Stickers panel** (not done yet). Run `corepack pnpm --filter @vash/web dev` (this
   regenerates the SVGs), open a vertical video design and a square post, and check:
   - the three tabs, category chips, search, "Show more";
   - static tiles load, animated tiles animate (CSS `.sticker-sprite`), overlay tiles show on the grey background;
   - inserting an overlay covers the page and uses the right aspect file (tall for 9:16, square for posts, wide for 16:9,
     portrait for poster/invitation);
   - animated stickers and animated overlays play on the canvas during playback and in an exported video;
   - light and dark mode; no console errors; saving works (the server accepts the new ids via `bundledStickerById`).
3. **Memory of animated overlays**: each is a 12-frame sprite drawn at half size (e.g. 6480x960), about 25 MB once
   decoded. Watch for slow loading with several on one page; fewer frames or smaller frames are the fix if needed.
4. **Lucide upgrades**: the icon set comes from the installed `lucide-react`. If an upgrade removes or renames an
   icon, that sticker disappears from saved designs (its id comes from the name). Consider pinning `lucide-react`
   or freezing the chosen icon list in the generator before shipping.
5. **AGENTS.md**: add `corepack pnpm --filter @vash/web stickers:build` to the Commands list (the edit was blocked
   in this session, so it is not there yet).
6. **Export with a real video clip** in the browser: the clip-sound timing fix (clock starts once clips are playing)
   is unit-tested only.
7. Optional polish: a few static icons are dull UI-ish ones (activity line, axis, upload, waypoints); tighten the
   `SKIP`/`VARIANT` filters in the generator if the owner wants (keep 300+ static and 500+ animated; the test checks).
8. When the owner says so: commit (branch from `main`, never commit to `main`), PR, squash-merge on green CI.

## Not used, and why (tell the owner if asked again)

- **monid.ai**: social-media data only (Reddit, TikTok, YouTube search and transcripts) behind an API key. No stickers, effects or sounds.
- **Adobe Stock** (owner offered premium access): its licence doesn't allow putting assets inside an app for others to use as
  stickers or effects, downloads spend the owner's credits, and much of it is AI-generated (forbidden by the design rules).

## Notes for testing locally

- The in-memory test database this session used (port 5561) dies with the session. Start your own
  (see AGENTS.md: pglite on a free port), set `DATABASE_URL`, run `db:migrate` and `db:seed`. Other sessions use
  5433, 5434, 5436, 5447 and 5520: prove a port is yours and empty before writing to it.
- Test account used: `video-check@example.test` (sign-in links print in the server log without mail keys).
- The editor redraws on `requestAnimationFrame`; a hidden tab draws nothing, so use `editor.exportPng()` or DOM state for automated checks.
- More history: `video-editor-tools-claude.md` and `video-checkouts-compared.md` in the shared side-session notes folder.

## Round 7 (Claude, 2026-12-08 evening)

- Every dropdown is now `frontend/components/ui/select.tsx` (themed list in a portal, keyboard: arrows, Home/End,
  type-ahead, Enter, Escape). `SelectField` in `editor/fields.tsx` still takes `<option>` children and converts
  them, so its callers didn't change. The Templates (Size, Sort) and Designs (Sort) toolbars use `Select plain`.
  Don't add a native `<select>`: its open list can't be styled.
- Stickers panel: a "Recent" row (last 12 added, with Clear), stored in localStorage. Round 8 moved this into
  `frontend/lib/sticker-lists.ts`. The Cookies page now lists it and the editor preferences.
- Checked in the browser (light and dark). Typecheck, eslint on changed files, and 137 client tests pass.
  Nothing committed.

## Round 8 (Claude, 2026-12-08 night)

- Favourite stickers: a star on each tile (shows on hover or focus, always on touch screens, stays when starred)
  and a "Favourites" category chip that appears once something is starred. `frontend/lib/sticker-lists.ts` holds both
  lists (recent: 12, favourites: 200) with pure helpers tested in `sticker-lists.test.ts`. An overlay is saved by
  its group, so a favourite shows the file that fits the current page shape. Cookies page updated.
- Font search: `Select` takes `searchable`; the list then has a search box that takes focus (Enter picks,
  Escape or Tab closes and refocuses the field). Used on the Font field (`SelectField name="Font" searchable`).
- Dark mode fix: `globals.css` now has `@custom-variant dark`, so Tailwind `dark:` follows the app's own
  `data-theme` choice and only falls back to the OS setting when none is set. Before this, a light-theme user on
  a dark OS got dark sticker tiles.
- Floating Liquid Glass editor (the owner preferred the earlier "Layer Liquid Glass" mockup, but monochrome:
  the mockup's purple is not used). New `.glass-panel` and `.pasteboard` classes in `globals.css`. The header is
  three glass groups (menus and title, undo and redo, save and export); the insert rail, its flyout, the right
  panel, the zoom bar and the timeline are separate floating glass panels on a soft pasteboard.
- `editor/artboard-glow.tsx`: a blurred, low-opacity copy of the artboard behind it, redrawn shortly after an
  edit and once a second (skipped while the tab is hidden), so the design tints the pasteboard around it.
- Engine (`editor.ts` resize): if the view was fitted and the canvas size changes (a flyout opens or closes), the
  pan shifts by half the change so the design stays centred. Before, it drifted off-centre.
- Checked in the browser: light and dark, keyboard, font search, favourites, recent, glow, re-centring.
  Typecheck, eslint on changed files, 138 client tests and 342 engine tests pass. The full web suite was not
  rerun (it wipes the dev database). Nothing committed.
- Not done, possible next step: the mockup's floating context toolbar above the selection (Replace photo,
  Filters, Position).

## Round 9 (Claude, 2026-12-08 night)

- Fix: the Export popover and the header menus opened behind the right panel. Each glass group is its own
  stacking context (backdrop-filter), so the header is now `relative z-30` as a whole (`editor-header.tsx`).
- Floating selection toolbar (`editor/selection-toolbar.tsx`): a glass bar above the selection (below it when
  there is no room), clear of the rotate handle, kept inside the canvas. Text: Edit text. Photo frame: Replace
  photo (opens the Photos panel; clicking a photo fills the selected frame), Adjust (move and zoom the photo),
  Filters (opens Properties and jumps to the Filters section, `FILTERS_SECTION_ID`). Several layers: Group; a
  group: Ungroup. Always: Duplicate, Delete, More (the right-click menu). Buttons show the engine's reason when
  disabled. Hidden while dragging, typing or moving a photo.
- The insert rail's open panel is now owned by the workspace (`open` / `onOpenChange`, `InsertTab`).
- Engine fix (`editor.ts` resize): a 0 × 0 reading (hidden or collapsing container) is ignored. Before, the
  next real size counted as one huge jump and pushed the design off-centre. `ROTATE_OFFSET` is exported.
- Checked in the browser (light and dark). Typecheck, eslint on changed files, 138 client tests and 342 engine
  tests pass. Nothing committed.

## Round 10 (Claude, 2026-12-08 late): finish-batch combined into the video editor

The owner asked to combine the two lines of work. Merge commit 476e020 on `feat/video-editor` brings in everything from
`feat/finish-batch`: pages (page strip), PDF and JPG export with file size, share links, comments, version history,
co-editing (presence, merge on conflict), Pexels stock photos (needs `PEXELS_API_KEY`), the shape catalogue, lines,
icons and grids, rulers and guides, the View menu switches, the hand tool, shadows, list and curved text, alt text.

Where both sides had built the same thing, one was kept (so nothing shows twice):
- **Floating toolbar**: `floating-toolbar.tsx` (finish-batch) is the one toolbar; it now starts with the video branch's
  tools for what is selected (Edit text, Replace or Add photo, Adjust, Filters, Group, Ungroup) and uses the glass look.
  `selection-toolbar.tsx` is gone.
- **Arrange**: finish-batch's action-based section in `properties-panel.tsx` plus `RotateRow` (`arrange-section.tsx`).
- **Filters**: `filters-section.tsx` (sliders, pixelate, duotone, reset) plus Auto enhance and enhancer presets;
  `FILTERS_SECTION_ID` lives there now.
- **Grid, safe area, snapping**: View menu only. Editor preferences (dialog and Settings) keep just the arrow-key step;
  the workspace passes only `nudgeStep` to `editor.setPrefs`.
- **Migrations**: finish-batch's 0009 to 0013 kept; video assets regenerated as `0014_video_assets.sql`. A database
  that had the old `0009_video_assets` must be recreated (drizzle skips migrations older than the last applied one).
- Pages are hidden for video designs (the timeline has scenes); new pages get `video: null`.
- `resize-dialog.tsx` offers video sizes too.

Checked: typecheck and eslint clean; schema 90, engine 575, web 896 tests pass (run the web suite with
`--maxWorkers=3` on a busy machine, or the PGlite set-up hooks time out). Browser: still design (shapes, toolbar,
Arrange with rotate, Filters, Photos with Pexels switch, Export PNG/JPG/PDF above the panels, View menu, rulers) and a
vertical video (timeline, no page strip), light and dark.

Known, not from the merge: `use-create-design.ts` treats a failed session check as a guest and saves a new design in
the browser. With the PGlite dev server that can happen ("portal does not exist").

## Round 11 (Claude, 2026-12-08 late): banners, slides, Present, your own graphics

Committed locally as 39417fd on top of the merge commit 476e020 (not pushed). Next steps for Antigravity: `ANTIGRAVITY-HANDOFF.md`.

- **New sizes** (`packages/schema` FORMATS, dashboard presets, FORMAT_LABELS): Presentation 1920x1080, YouTube channel
  banner 2560x1440, LinkedIn banner 1584x396, X header 1500x500, Facebook cover 1640x624. New category group
  "Work and profiles" (Presentations, Banners and covers).
- **15 templates** (3 per new size) in `templates/seed-templates.ts`; JSON rebuilt (63 files). `seed.test.ts` allows
  3 per format for the five newer sizes (others still need 6). Banner text sits inside each platform's safe area.
- **Present** (`frontend/components/editor/present-view.tsx`, `frontend/lib/present.ts`): header button and View > Present. Full-screen
  slideshow of every page, drawn by the export path; arrows/Space/PageUp/PageDown/Home/End, click left third to go
  back, Escape to stop. Hidden for video designs.
- **Your graphics**: uploads with asset kind `sticker` (already allowed by the DB check). Server accepts it
  (`backend/assets/handlers.ts`), remixes copy it. Media page has a Graphics tab; the editor's Stickers panel has a
  "Yours" tab that uploads and places them as sticker layers (`frontend/components/editor/your-graphics.tsx`). The first
  sticker tab is now "Still" so four tabs fit. Terms and Privacy mention graphics.
- Not done: audio/music uploads (needs a schema track, playback sync, export mixing, mime sniffing), GIF, custom
  fonts. Template drafts (`backend/templates/draft.ts`) still only take photos.
- Checked: typecheck, lint, schema 90 + web 934 tests; browser: templates list, Present (2 pages, arrows, Escape),
  graphic upload on Media, placing it from Stickers > Yours. Dark mode not checked (pane emulation did not apply).

## Round 12 (Antigravity, 2026-12-08 late night): dark/mobile pass, 78 templates, session error guard, frame/arrange/brand tools

Uncommitted on `feat/video-editor` on top of `39417fd` (nothing pushed; `.github/` untouched).

- **Dark mode & phone-width fixes + verification**:
  - `apps/web/src/frontend/components/media/media-view.tsx`: added `flex-wrap` on the tab strip + Upload button container so `Photos`, `Graphics`, `Videos` and `Upload ...` wrap onto two rows cleanly at `390px` width without overflowing; handles `session.status === "error"` with Retry.
  - `apps/web/src/frontend/components/editor/your-graphics.tsx`: subtle transparency checkerboard backdrop (`repeating-conic-gradient`) on tile buttons so both dark and light transparent graphics remain legible in light and dark modes.
- **15 more templates for the 5 newer sizes (78 total, 6 per format)**:
  - `apps/web/templates/seed-templates.ts` & `apps/web/templates/seed/*.json`: added 3 more each for `presentation` (`slides-metrics`, `slides-product-feature`, `slides-team-quote`), `yt-banner` (`banner-yt-desk-builds`, `banner-yt-field-notes`, `banner-yt-home-roast`, text kept in the `1546 × 423` safe zone), `linkedin-banner` (`banner-li-architecture`, `banner-li-engineering`, `banner-li-workshops`), `x-header` (`banner-x-morning-light`, `banner-x-open-studio`, `banner-x-roast-log`), and `fb-cover` (`banner-fb-pottery`, `banner-fb-alpine-club`, `banner-fb-bookshop`).
  - `apps/web/templates/seed.test.ts`: removed the `NEWER_FORMATS` exception; now asserts `78` templates and at least `6` per format everywhere (`templates:build` regenerated all 78 JSON files).
- **Fixed `/api/me` error handling (`use-create-design` & session retry)**:
  - `apps/web/src/frontend/components/app/session.tsx`: added `useRetrySession()` to re-run `getMe()`.
  - `apps/web/src/frontend/components/app/app-shell.tsx`: added `SessionErrorBanner` with Retry when `session.status === "error"`.
  - `apps/web/src/frontend/components/designs/use-create-design.ts` (+ `use-create-design.test.ts`): extracted `createDesignTarget(status)` and stopped falling back to browser-local guest storage when `session.status === "error"` (shows error toast + Retry action instead).
  - `apps/web/src/frontend/components/templates/template-detail.tsx`: blocks opening a guest copy when `session.status === "error"` and shows Retry instead.
- **New editor tools**:
  - **Frame shape, corner radius & crop ratio presets**: `planFrameAspect` in `packages/engine/src/photo-ops.ts` (exported in `index.ts`, tested in `photo-ops.test.ts`) resizes frames cleanly about their centre (`Original`, `1:1`, `4:5`, `4:3`, `16:9`, `9:16`) and clamps photo crop offsets; `PhotoSection` in `apps/web/src/frontend/components/editor/properties-panel.tsx` exposes `Frame shape` (`Rect`, `Circle`, `Arch`), `Corner radius` (for `Rect`), and `Crop ratio` buttons for both empty and filled frames.
  - **Floating Toolbar `Distribute and flip` & `Align to Page`**: `planAlign` (`packages/engine/src/arrange.ts`, tested in `arrange.test.ts`) and `alignSelection` (`packages/engine/src/edit-ops.ts`) accept `to: "selection" | "artboard"`; `apps/web/src/frontend/components/editor/floating-toolbar.tsx` includes `Distribute and flip` in the Arrange popover plus a `Selection` / `Page` align target switch for multi-layer selections.
  - **Saved Brand kit colours**: `loadBrandColors` / `toggleBrandColor` (`vash:brand-colors`, up to 12 colours) in `apps/web/src/frontend/lib/design-colors.ts` (tested in `design-colors.test.ts`), `+ Save current` / `Remove current` controls in `apps/web/src/frontend/components/editor/color-picker.tsx`, and documented on `apps/web/src/app/cookies/page.tsx`.
- **Checked**:
  - `packages/schema`: `tsc --noEmit`, `eslint .`, `vitest run` (`3` files, `90` tests passed).
  - `packages/engine`: `tsc --noEmit`, `eslint .`, `vitest run` (`42` files, `578` tests passed).
  - `apps/web`: `tsc --noEmit`, `eslint .`, `vitest run --maxWorkers=3` (`101` files, `967` passed, `1` pre-existing skipped in `export-pages.test.ts`).
  - Browser (`http://localhost:3770`, dark + light + `390×844` phone): verified 78 templates (6 each for the 5 newer formats), zero mobile overflow on `/home`, `/templates`, and `/media` (Photos/Graphics/Videos tabs + Upload button wrapping cleanly), uploading `logo-mark.png` under Media > Graphics, placing it from `Stickers > Yours` over the dark checkerboard tile, 2-page Present mode in Dark mode (arrows + Next/Prev + Escape), Frame shape/corner-radius/crop-ratio presets, Floating Toolbar `Arrange` (`Distribute and flip` + `Align to Page`), and Brand kit swatches with zero console errors.
- **Still left from `ANTIGRAVITY-HANDOFF.md`**:
  - Item 3: Owner decision on whether published templates (`backend/templates/draft.ts`) may include author graphics (`sticker` assets).
  - Item 5: Audio / background music track for video designs (schema + migration 0015 + MIME sniffing + playback/export mixing + Terms/Privacy).
  - Item 7: Presenting video designs fullscreen.

## Round 14 (Claude, 2026-12-19): Antigravity Round 13 reviewed and ported onto main

Antigravity's Round 13 sat uncommitted in its own worktree on top of old `main` (`bb8773d`), while `main` had moved on with #86 and #88 (music tracks, captions, audio uploads). This round ports it onto current `main` in `worktrees/ag-review`, branch `review/antigravity-round13`. Nothing is committed.

- **Kept from Antigravity**: 20 new categories plus 20 domain templates (280 total), easing, layer timing, split and trim at the playhead, keyframes, dissolve, blur, wipe and zoom transitions, reverse and freeze for clips, 8 new FX, the multi-track timeline view, preview speed and mute, and full-screen Present for video designs.
- **Dropped in favour of main**: Antigravity's audio cues, captions, migration `0015_audio_assets`, audio probing and the Terms and Privacy edits; `main`'s versions from #88 cover the same ground. Its video templates now use `main`'s caption shape.
- **Fixed**: split halves overlapping at the cut, keyframe values outside `LIMITS`, keyframes bypassing template locks, dissolve fading through black instead of blending scenes, wipe and blur state leaking into captions, freeze frame using a playhead from another scene, reversed clips starting to play forwards, Present not pausing the editor player, the duplicate "presentations" category, and video template pages titled "Custom size" with "export a PNG".
- **Added**: SRT import and export for `main`'s captions (`parseSrt`, `formatSrt`, two buttons in the Captions panel).
- **Details**: `docs/superpowers/specs/2026-12-18-200-features-20-domains-roadmap.md` section 2.
- **Checked**: `tsc`, `eslint` and `vitest` for schema (108 tests), engine (675) and web (2138, 1 skipped); browser on port 3790 (dark, light, phone width): playback, dissolve between scenes, Present for a video design, tracks view, keyframe lock, SRT import, and the templates page.
- **Left**: reversed clips seek every frame, so they may be choppy on slow machines.
