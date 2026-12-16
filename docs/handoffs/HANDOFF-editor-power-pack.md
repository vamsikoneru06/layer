# Handoff: VASH editor power pack (worktrees/power-pack)

Written 2026-12-17 by a Claude Code session. For Antigravity (or anyone) to continue.

## Where things are

- Checkout: `worktrees/power-pack`, branch `feat/editor-power-pack`, based on `main` (8eb1a5f).
- **Committed locally, not pushed:**
  - `cf26120`: doodles (brushes, eraser), all blend modes, shape combining (union, subtract, intersect, exclude), themed scrollbars with smooth scrolling.
  - The second commit (its hash is in `git log`): the 15 extra features, the Insert and Shapes wiring, and this note.
- No PR yet. Push or open one only when the owner asks.
- Read `AGENTS.md` first. Hard rules that matter here:
  - Everything free. No new services without asking. Keys only in `apps/web/.env.local`, never print or copy them.
  - Design rules: no pill buttons, lucide icons only, no em dashes in UI copy, no fake numbers or reviews, monochrome Liquid Glass look, plain true copy.
  - CSP is strict: self-host everything.
  - Documents never contain URLs. Assets are referenced by id.
  - Engine edits go through `Command` / `EditorCore.dispatch`. Drags use transactions.
  - Terms (`/terms`) and Privacy (`/privacy`) must stay true when data handling changes. This branch changes no data handling.

## What was asked, and what is done

The owner asked for four required features, 15 extras, and then "+20 big features".

| Item | State |
|---|---|
| Doodles / freehand drawing | Done, committed (cf26120) |
| Blend modes for text and every layer | Done, committed (cf26120) |
| Boolean shape operations (union, subtract, intersect, exclude) | Done, committed (cf26120) |
| Custom scroll (themed, smooth) | Done, committed (cf26120) |
| 15 extra features | Built in the working tree of the second commit (see list below) |
| **+20 big features** | **Not built.** The list was agreed in principle but no code exists for any of it. |

The +20 list, to pick up next (none started):
keyframe animation, motion paths, more scene transitions, chroma key, audio waveform and ducking, GIF export, blur and pixelate brush, selective colour, skew, outline stroke and offset path, shape recognition for doodles, blob generator, arrange in a circle, tidy up into a grid, Alt distance measuring, layout grid with columns and gutters, select same, replace colour, saved styles library, editable tables (a new node type).

Ask the owner to confirm the +20 list before starting. Some items (keyframes, GIF export, chroma key) are large. Each needs schema work if the document format changes.

## The 15 extra features (in the second commit)

1. **Pen tool:** click to add corners, drag to pull curves, click the first point to close. Enter or Esc finishes. Double-click a line or drawn shape to edit its points and curve handles. Shortcut P.
2. **Radial, conic (angle) and pattern fills,** plus linear, with as many colour stops as needed.
3. **Gradient and pattern text** (letter fill).
4. **Clip mask:** the layers above the bottom one show only inside it. Ctrl+Alt+M masks; Release mask undoes it. A group flag: `GroupNode.mask`.
5. **Pattern fills:** stripes, dots, checks, grid, waves.
6. **Step and repeat:** copies in a line or around a centre point (up to 50).
7. **Charts:** bar, line, pie and donut. They stay editable (rows, colours, labels, values). New node type `chart`.
8. **QR codes:** byte mode, level M, versions 1-10. Built as a white tile plus a dark code, grouped. Refuses text that is too long.
9. **SVG export:** a fourth file type in the Export popover. Charts, stickers, curved text, filtered or erased photos and conic fills are embedded as raster images.
10. **Find and replace** text across every page and video scene (Ctrl+Shift+F).
11. **Command palette** (Ctrl+K): searches every action by name.
12. **Split text** into letters, words or lines.
13. **Glow** on any layer (a new node `glow`) and **inner shadow** on shapes and frames.
14. **Die-cut outline** around frames and stickers.
15. **Photo eraser and restore brush,** painting over photos (`EraseStroke` on frames).

Also: the Insert rail's Shapes tab has Chart and QR code tiles, and the MCP assistant tools now describe chart layers.

## Files of note

| File | What |
|---|---|
| `packages/engine/src/pen.ts` | Anchor paths, the pen node, point moves. |
| `packages/engine/src/layer-ops.ts` | Mask, repeat, find and replace, split, chart and QR inserts. |
| `packages/engine/src/qr.ts` | QR encoder (tested against the ISO/IEC 18004 worked example). |
| `packages/engine/src/svg.ts` | SVG builder and the list of layers that need a raster fallback. |
| `packages/engine/src/chart.ts` | Chart drawing and maths. |
| `packages/engine/src/fill.ts` | Fill colour helpers for every fill kind. |
| `packages/engine/src/render.ts` | Paint for all fills, glow, inner shadow, die-cut, masks, charts. |
| `packages/schema/src/types.ts` | New types: fills, glow, inner shadow, die-cut, erase strokes, chart, mask flag. |
| `packages/schema/src/validate.ts` | Validation for all of the above. Limits are in `constants.ts`. |
| `apps/web/src/frontend/components/editor/effects-section.tsx` | Glow, inner shadow, die-cut, letter fill UI. |
| `apps/web/src/frontend/components/editor/chart-section.tsx` | Chart editor and mask release. |
| `apps/web/src/frontend/components/editor/tool-dialogs.tsx` | Step and repeat, find and replace, QR dialogs. |
| `apps/web/src/frontend/components/editor/command-palette.tsx` | Ctrl+K palette. |

## Checks run

- `corepack pnpm -r typecheck`: passes.
- `corepack pnpm -r lint`: passes (one rule fixed in `layer-ops.ts`).
- `corepack pnpm -r test`: schema 113 passed, engine 734 passed, web 124 files and 2062 passed (1 skipped). On one run six web test files failed under parallel load. A clean run passed all of them. Worth watching for flakiness.
- Browser checks on a local dev server (port 3010, in-memory PGlite on 5471), dark mode only, 1440 px wide: chart and donut, QR code (after it moved onto a white tile), mask, split into words, gradient letter fill, pattern fill, glow on black, command palette, pen tool, point editing (after a fix so a double-click inside an open shape works), Export popover shows SVG.

## Not checked, or known gaps

- **Light mode** was not browser-checked for the new panels.
- **Narrow screens** and phone layouts were not checked.
- **SVG download** was not clicked, since that saves a file. The option and its copy were checked.
- Two bugs were found and fixed during the browser pass: Ctrl+Alt+M was listed but had no keyboard handler, and a double-click inside an open pen shape did nothing (it now opens point editing).
- The browser test sign-in used a made-up test address on localhost only. Nothing was sent to a real address.
- The local test database (in-memory PGlite) shows "portal does not exist" on some parallel queries after a sign-in. This is a test-setup problem, not this branch's code, but a real Postgres would not show it.
- Copy: any new user-facing text must be checked for em dashes. The new panels were written without them, but a sweep has not been run.

## Next steps (in order)

1. Ask the owner whether to build the +20 list, and in what order.
2. Light-mode and narrow-screen browser pass on the new panels.
3. Only when the owner asks: push `feat/editor-power-pack` and open a PR against `main`.

Do not deploy without an explicit request.
