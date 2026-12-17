# Handoff: VASH editor power pack (worktrees/power-pack)

Written 2026-12-17 by a Claude Code session. For Antigravity (or anyone) to continue.

## Where things are

- Checkout: `worktrees/power-pack`, branch `feat/editor-power-pack`, based on `main` (8eb1a5f).
- **Committed locally, not pushed:**
  - `cf26120`: doodles (brushes, eraser), all blend modes, shape combining (union, subtract, intersect, exclude), themed scrollbars with smooth scrolling.
  - `b197513`: the 15 extra features, the Insert and Shapes wiring, and the initial handoff note.
  - Latest commit (see `git log`): +20 extra features AND +40 pro features across 4 batches (vector/precision, typography/content/mockups/auto-layout, photo lab/export, video/audio/animation/workflow), light-mode and narrow-screen layout fixes, and full tests.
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
| 15 extra features | Done, committed (b197513) |
| **+20 big features** | **Done, committed on `feat/editor-power-pack`.** |
| **+40 extra features** | **Done, committed on `feat/editor-power-pack`.** |
| **+100 standout features (Batches A–E)** | **Done, committed on `feat/editor-power-pack` (`e615f38`).** |
| **+200 standout pro features (10 batches)** | **Done, tested, browser-verified (light mode & 390×844), committed locally.** |

The +200 additions (10 batches across schema, engine, and web):
- **Batches 1-2 (Vector Pro & CAD Precision — `vector-pro.ts`, `precision-tools.ts`):** `StrokeJoin` (`miter | round | bevel`) & `dashOffset`, unit-box (`0..1`) custom vector primitives (`gearPath`, `squirclePath`, `arrowShapePath`, `ribbonBannerPath`, `calloutBubblePath`, `starburstSealPath`, `chamferRectPath`), tapered calligraphy ribbon, `planSubdividePath`, `planMirrorPath`, `planOffsetArray`, `insertDotMatrixPattern`, `insertRadialSunburst`, `planMergePathsToCompound`, `punchSelectionOut`, perimeter/area `pathMetrics`, expanded canvas `guideOverlay` (`spiral`, `polar`, `isometric`, `print-trim`), `planDistributeCenters`, `planSwapContents`, `planMasonryArrange`, `planStaircaseArrange`, `planFitToArtboard`, `planMirrorAcrossCanvas`, `planResetAllStyles`, `anchorReadout`, `guidesFromSelection`, and layer-kind selection.
- **Batches 3-5 (Typography Pro, GPU Photo Shaders & Data Viz Pro — `typo-pro.ts`, `photo-shaders.ts`, `viz-pro.ts`):** Checklist marker (`TextList = "check"`), word/char/reading-time HUD, `cleanTypographyPunctuation`, `balanceTextLines`, `planDropCapStyle`, `planSplitTextColumns`, `planCascadeTextLayers`, `planTrimTextHeight`, `FONT_PAIRINGS` + `applyFontPairing`, `insertCircularBadgeText`, superscript/subscript/compact stats; WebGL2 `vibrance`, `matteLift`, `radialFocus`, `tintWash` + 9 film/B&W LUT presets (`portra`, `velvia`, `cinestill`, `trix`, `polaroid`, `silver`, `infrared`), `SHADER_EFFECT_PRESETS` (`8-bit`, `vhs`, `risograph`, `matte`), `computeAutoWhiteBalance`, `computeAutoLevelsFromRgba`, `generateShadeScale`, `planWrapPolaroid`, `planSliceImageCarousel`, `planScallopBorder`, `rotateFramePhotos`, shadow directional light angle (`shadowFromAngle`); unit-box `insertRadarShapeChart`, `insertBubblePlot`, `insertFunnelGraphic`, `insertVennDiagram`, `insertQuadrantMatrix`, `insertOrgTree`, UI wireframes (`button`, `input`, `card`, `code-card`, `quote-card`), chart sort/normalize/palettes, table sum row & Markdown export, plus pinned quick shape favorites (`pinned-favorites.ts`).
- **Batches 6-10 (Motion, Audio/Captions Pro, Print/Export & Creator Workflow — `motion-pro.ts`, `audio-pro.ts`, `export-pro.ts`, `creator-pro.ts`):** Directional animation stagger (`forward | reverse | center-out`), Loop motion keyframes (`breathe`, `orbit-float`, `pendulum`, `shimmer`), `planReverseKeyframes`, `scaleLayerKeyframes`, `quantizeKeyframesToMs`, `applyTransitionAllScenes`, `planMotionGhostTrail`, `insertChapterTitleScene`; `AudioTrack.eqPreset` profiles, `planTrimAudioAtPlayhead`, `planCrossfadeAudioTracks`, `planMixBalance`, `planSnapScenesToMarkers`, `exportMarkersAsYouTubeChapters`, `-1f/+1f` timeline frame step; caption timing audit (`WPM`), split long cues, merge close cues, shift `±0.25s`, 4 caption style presets, `Scene.notes` director script notes; `ARTBOARD_PRESET_GROUPS`, `swapArtboardOrientation`, `APP_ICON_SIZES` ZIP, `optimizeSvgMarkup`, `exportCssDesignTokens`, `printPreflightSummary`, `wcagColorMatrix`, `nodeCssSnippet`; `planBatchRenameLayers`, `layerTreeStats`, `planFlipLightDarkTheme`, `planFixAllContrastIssues`, `planSuggestMissingAltText`, `planAutoClipFrame`, category-filtered `ShortcutsDialog`, and `PresentView` slide grid (`G`), red laser dot, & blackout curtains (`B`/`W`).

The +100 additions (5 batches of 20 across schema, engine, and web):
- **Batch A (Canvas Superpowers & Vector Craft):** Extended stroke dashes (`long-dash`, `dash-dot`, `morse`) and arrowheads (`arrow`, `triangle`, `dot`, `diamond`), Knife slice tool, Lasso polygon selection, Pixel grid (400%+ zoom), Composition guide overlays (`thirds`, `golden`, `diagonal`, `crosshair`), Transparency checkerboard, Safe-area guide presets (`reels`, `shorts`, `bleed-3mm`, `poster-safe`), Layer Solo focus, Clickable ruler units (`px | in | cm | mm`), Alt measurement HUD, Roughen / Concentric Rings / Smooth / Simplify / Toggle corner anchor tools, Pattern backdrops (`isometric`, `radar`, `bauhaus-stripes`, `confetti`, `halftone-dots`), Swap positions/sizes, Explicit spacing gap, Reset transform, Curved text presets (`Flat`, `Arch`, `Smile`, `Badge`), and Local saved components (`saved-components.ts`).
- **Batch B (Typography, Diagrams, Tables, SVG Import & Data Merge):** Paragraph gap spacing (`paraGap`), True small caps (`smallCaps`), Live fit box to text, Sync text role across page, Snap modular typography scale, Hook headline generator, Curated non-purple gradient presets + Reverse stops, Sentence & smart editorial title case, Word cloud / Data merge (`{{token}}`) dialog, Multi-mode QR payloads (URL/Wi-Fi/vCard/Email/SMS), Flowchart nodes & elbow/curved connectors, KPI stat cards, Progress ring / star / roadmap widgets, Calendar month grids, Unicode symbol glyphs, Invoice/Schedule/Pricing/Leaderboard tables, Markdown table import + Sort rows + Transpose, SVG snippet/path import, and live SVG `<feColorMatrix>` colour-vision simulation.
- **Batch C (Pro Photo Lab, Shaders, Procedural Textures & Print):** Shader levels (`black`/`gamma`/`white`), tilt-shift blur, risograph halftone, chromatic glitch, hue rotation, soft edge fade, tinted vignette, 6 additional seamless procedural textures (`linen`, `stipple`, `contour`, `wood`, `terrazzo`, `noise-heavy`), Frame mask shape presets (`stamp`, `torn`, `arch`, `hexagon`, `ticket`, `star`), Mirror reflection, Isometric left/right skew, Split photo collages (`2-split`, `3-asym`, `4-grid`, `5-mosaic`), Saliency subject focus crop, Raster-to-SVG silhouette tracer, Radial mesh backdrop, Moodboard palette swatches, Duotone & shadow presets, Low-DPI frame print audit, and Edge chroma key sampler.
- **Batch D (Motion, Video Timeline, Audio Studio & Kinetic Typography):** `.srt` / `.vtt` caption import & export, Lower-thirds, Video progress bar, Split 50/50 & PiP layouts, Countdown multi-scene generator, Video retiming (`0.75×` / `1.25×`), Cinema colour grades (`teal-orange`, `kodak-warm`, `bleach-bypass`, `fuji-soft`), Ripple delete scene, Auto-animate match transition, Audio track split at playhead & BPM beat markers (`90 / 120 / 140 BPM`), Kinetic text presets (`word-pop`, `bounce-drop`, `wipe-reveal`, `typewriter`), Scene layer timing bars, Ping-pong reverse GIF export & Scenes PNG ZIP export, and Presenter elapsed timer HUD.
- **Batch E (Workspace Studio, Export & Collaboration Polish):** Unused asset detection & undoable purge (`AuditDialog` + `File` menu), Poster starter compositions (`swiss-grid`, `bauhaus-blocks`, `concentric-orbit`, `editorial-split`), Selective style paste (`Fill only` / `FX only`), HTML/CSS layout snippet export, CMYK neon gamut audit check, Top-aligned portrait smart focus, WebP image export & Multi-size Social Pack ZIP (`resizeDoc` across 4 social sizes), Multi-layer shared Opacity & Blend batch editor, Local quick checkpoints (`local-checkpoints.ts` inside `VersionHistoryPanel`), Per-layer browser review notes (`layer-notes.ts` + badge in `LayersPanel`), Searchable keyboard shortcuts, Recent command palette actions, Split compare (`Before / After` canvas overlay), and Zen mode floating undo/redo/zoom bar.

The +40 list (4 batches of 10):
- **Batch 1 (Vector, Shape & Canvas Precision):** Per-corner rect radius (`corners` tuple on shapes & frames), Smooth corners on polygons & paths (`planRoundCorners`), Procedural Star/Spiral/Wave vector generator (`vector-shapes.ts` + dialog + Shapes tile), Simplify & Reverse path direction (`planSimplifyPath`, `planReversePath`), 3D Extrude (`extrude` on shapes & text), Smart Eyedropper tool (`Tool = "eyedropper"`, shortcut `I`), Mirror/Symmetry freehand drawing (`none`, `horizontal`, `vertical`, `quad`, `mandala`), Wireframe outline view (`Ctrl+Shift+Y`), Invert Selection (`Ctrl+Shift+I`) & Select Locked/Hidden/Overlapping (`selectByCondition`), Align to Key Object (`to: "key"`).
- **Batch 2 (Typography, Content, Mockups & Auto-Layout):** Non-destructive display case (`transformCase`) & decoration (`decoration`: underline/strike), Badge/pill highlight padding & radius (`highlight.padding/radius`), Color Harmony generator (`color-harmony.ts`), Live WCAG contrast checker + 1-click Fix contrast, Sample copy generator (`sample-content.ts`), CSV data import for charts & tables (`csv.ts`), Code 128B vector Barcode generator (`barcode.ts` + dialog), Device & print mockups (Phone, Laptop, Browser, Polaroid in `mockups.ts`), Smart Auto-Layout Stack groups (`GroupNode.layout` + `planSetGroupLayout`), Replace Font across document (`planReplaceFont`) & Match Size to key (`planMatchSize`).
- **Batch 3 (Photo Lab, Effects & Batch Export):** Split Toning shader (`Filters.splitTone`), Live RGB & luminance histogram (`histogram.ts` + SVG widget), Chromatic Aberration & Posterize filters, Threshold ink stamp / Invert / Sepia filters, Rule-of-thirds crop grid + 1-click Reset crop, Frame borders (`FrameNode.border`), Photo Dominant Palette Extractor (`extractPhotoPaletteFromRgba`), Before/After filter compare toggle (`compareOriginal`), 5 expanded vector patterns (`chevron`, `crosshatch`, `polka`, `bricks`, `diagonal`), Client-side stored ZIP export (`zip.ts` + Export Popover `"ZIP"`).
- **Batch 4 (Video Timeline, Audio, Animation & Pro Workflow):** Stagger Animation across layers (`planStaggerAnimation`), Animation easing curves (`LayerAnimation.ease`) + 3 combo presets (`Punch`, `Drift`, `Snap`), Audio fade-in & fade-out envelopes (`fadeInMs`/`fadeOutMs`), Audio playback speed & mute (`speed`/`muted`), Layer visibility window (`startMs`/`endMs` in `animateView`), Scene markers / chapters (`VideoTimeline.markers` + `TimelineBar` UI), Video filmstrip contact sheet PNG export (`video-export-popover.tsx`), Project JSON backup export & import (`exportJson`/`importJson`), Design Audit / Preflight modal (`audit.ts` + `AuditDialog`), Layers panel search & type filter chips.

The +20 list (all implemented):
1. **Skew:** `Transform.skewX` / `Transform.skewY` (`-75°..75°`), applied in `math.ts`, `svg.ts`, `interaction.ts`, and `PropertiesPanel`.
2. **Outline stroke & offset path:** `packages/engine/src/path-ops.ts` + `OffsetPathDialog` + Arrange/context menus.
3. **Arrange in a circle & tidy up into a grid:** `planArrangeCircle` and `planTidyGrid` in `packages/engine/src/layout-ops.ts`.
4. **Alt distance measuring:** `measureDistanceLines` in `snapping.ts`, `interaction.ts`, and `overlay.ts`.
5. **Layout grid with columns and gutters:** `Artboard.layoutGrid` in schema, rendered and snapped in `overlay.ts` / `snapping.ts`, edited in `layout-grid-section.tsx` and View menu.
6. **Select same & replace colour:** `selectSame`, `collectDocColors`, `planReplaceColor` in `layout-ops.ts` + `ReplaceColorDialog`.
7. **Saved styles library:** `apps/web/src/frontend/lib/saved-styles.ts` + `saved-styles-section.tsx` (per-type presets in `localStorage`).
8. **Blur & pixelate brush:** `FrameNode.retouch` (`blur`, `pixelate`, `restore`) in `draw.ts`, `render.ts`, `interaction.ts`, and `draw-panel.tsx`.
9. **Selective colour:** per-range HSL (`reds..magentas`) in `Filters.selective`, `filters.ts` GLSL shader, and `filters-section.tsx`.
10. **Shape recognition for doodles:** `recognizeDoodle`, `recognizedShapeNode`, `planRecognizeShape` in `draw.ts` + "Snap to shape" toggle in `draw-panel.tsx`.
11. **Blob generator:** `packages/engine/src/blob.ts` + `BlobDialog` + Shapes tile in `insert-rail.tsx`.
12. **Editable tables:** new `TableNode` (`type: "table"`) in schema, `table.ts`, `render.ts`, `svg.ts`, `style.ts`, `table-section.tsx`, and `insert-rail.tsx`.
13. **Keyframe animation & motion paths:** `Keyframe` and `MotionPath` on `LayerSettings`, evaluated in `animation.ts` (`keyframesAt`, `motionPathAt`, `animateView`), edited in `animation-section.tsx`.
14. **More scene transitions:** `wipe`, `zoom`, `iris`, `flip`, and `blur` in schema, `timeline.ts`, and `scene-section.tsx`.
15. **Chroma key:** `Filters.chromaKey` in schema, `filters.ts` GLSL shader, and `filters-section.tsx`.
16. **Audio waveform & ducking:** `trackVolumeAt` / `isSpeechActiveAt` in `audio.ts` + `video-playback.ts`, `audio-waveform.ts`, and `audio-panel.tsx`.
17. **GIF export:** pure TypeScript GIF89a encoder in `packages/engine/src/gif.ts` wired into `video-export-popover.tsx`.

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

- `corepack pnpm --filter @vash/schema typecheck` and `test`: 5 files, 114 passed.
- `corepack pnpm --filter @vash/engine typecheck` and `test`: 75 files, 818 passed (including `batch300-1.test.ts` through `batch300-4.test.ts` covering all 11 engine studio domains).
- `corepack pnpm --filter @vash/web typecheck`, `lint`, and `test`: 124 files, 2064 passed (1 skipped), plus zero `U+2014` em dashes across `apps/web/src/frontend`.
- Browser checks on persistent local dev server (`http://localhost:3010`, light mode and phone width `390x844`):
  - **UI Organization & 300-Pack**: Verified searchable categorized Shapes/Elements catalog (`All`, `Basics`, `Vectors`, `Data`, `UI & Grids`, `Kits`) with `Iso 3D cube` and `Minimal Resume Header` starter kit inserting onto canvas cleanly; Command Palette (`Ctrl+K`) with 8 category filter chips (`All`, `Insert`, `Layout`, `Vector`, `Type`, `Color`, `View`, `File`); **Studio Hub** 5-tab modal (`Kits (25)`, `Print & Bleed`, `Color Lab`, `Dev & Tokens`, `Workflow`); `Layers` quick organizer bar (`Auto-name`, `Sort Y`, `Show all`, `Unlock`, `Prune <4px`); collapsible inspector `Section`s with `Vector & gradient studio`; and mobile `390x844` layout with zero horizontal overflow (`scrollWidth <= innerWidth`) and zero console/page errors.
  - Persistent test server left running on `http://localhost:3010`.

### 300-Pack + UI Organization files added
- Engine domains (`packages/engine/src/`): `vector-studio-300.ts`, `typography-studio-300.ts`, `color-studio-300.ts`, `photo-lab-300.ts`, `layout-grid-300.ts`, `diagrams-ui-300.ts`, `motion-choreo-300.ts`, `audio-captions-300.ts`, `print-export-300.ts`, `workflow-org-300.ts`, `creator-kits-300.ts` + `batch300-1.test.ts`..`batch300-4.test.ts`.
- UI organization (`apps/web/src/frontend/components/editor/`): collapsible `Section` (`fields.tsx`), categorized `CommandPalette` (`ACTION_CATEGORY`), searchable/categorized `InsertRail`, 6-tab `StudioHubDialog` (`tool-dialogs.tsx`), `LayersPanel` organizer bar, `PropertiesPanel`, `ExportPopover`, `CaptionsPanel`, `AudioPanel`, `AnimationSection`, `SceneSection`, `FiltersSection`, `ChartSection`, `TableSection`, `ShortcutsDialog`, `PreferencesDialog`, and `workspace.tsx`.
- **Occasions, Themes & Beginner Guide Pack**:
  - `packages/engine/src/occasion-templates.ts` (`76` engine test files / `821` passed via `occasion-templates.test.ts`): **15 Occasion & Domain families** (Wedding, Birthday, Festivals, Graduation, Baby Shower, Anniversary, Travel, Restaurant/Cafe, Creators/Podcast, Tech/SaaS, Real Estate, Fashion/Atelier, Wellness/Fitness, Concerts/Music, Workshops/Certificates) x **5 switchable Themes** (`Botanical Ivory` pastel tulip/blush/mint aesthetic, `Minimal Editorial`, `Midnight Gold`, `Terracotta Sage`, `Coastal Sky`) + `planSwitchOccasionTheme` non-destructive recolouring & `createOccasionDoc`.
  - `packages/engine/src/beginner-guide.ts` + `BeginnerGuideDialog` + `BeginnerHintCard` (`apps/web/src/frontend/lib/beginner-hints.ts`): plain-English **What, Why & How** interactive guidance matched live to selection, toggleable in the inspector and reachable from the top `Guide` button and `Help` menu.
  - `/home` (`dashboard.tsx` + `use-create-design.ts`) & `InsertRail` **`Templates`** tab: theme switcher + 15-domain launcher directly creating populated themed canvases.
  - **Icons & Pastel Stickers Pack**:
    - Expanded `apps/web/scripts/build-icons.ts` & generated `apps/web/src/frontend/lib/icon-paths.ts` to **134 unit-box vector icons** organized across 8 filter categories (`Celebration`, `Nature`, `Social`, `Food & Cafe`, `Travel`, `Business`, `Creative`, `UI & Arrows`) in `insert-rail.tsx`.
    - Added **32 hand-crafted pastel bold-outline SVG stickers** (`apps/web/scripts/build-pastel-stickers.ts`, `public/stickers/pastel-*.svg` & `occ-*.svg`, registered in `src/shared/stickers.ts` with `stickers.test.ts` passing) and surfaced them under the **`Illustrated`** category pill at the top of `stickers-panel.tsx`.

## Next steps (in order)

1. Only when the owner asks: push `feat/editor-power-pack` and open a PR against `main`.

Do not deploy without an explicit request.
