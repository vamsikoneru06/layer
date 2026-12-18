# VASH: 20 New Domains & 200-Feature Expansion Roadmap

Written 2026-12-18 by Antigravity; Batch 1 reviewed and ported onto `main` by Claude on 2026-12-19 (branch `review/antigravity-round13`, see section 2). Documents Batch 1 and the phased plan for the remaining features across VASH's free-tier architecture (`docs/free-stack.md`, `AGENTS.md`).

---

## 1. 20 New Domains Added (33 Total Categories)

Added to `packages/schema/src/constants.ts` (`CATEGORY_GROUPS` / `CATEGORIES`) with 20 new seed templates (including video templates) in `apps/web/templates/seed/`:

1. `real-estate` (Real estate)
2. `hospitality` (Hotels and travel)
3. `ecommerce` (Online stores)
4. `local-services` (Home and local services)
5. `automotive` (Auto and workshops)
6. `fitness` (Fitness and gyms)
7. `beauty-salon` (Beauty and salons)
8. `healthcare` (Clinics and wellness)
9. `fashion-retail` (Fashion and boutiques)
10. `pets` (Pets and vets)
11. `saas-tech` (Software and startups)
12. `education` (Courses and schools)
13. `legal-finance` (Finance and legal)
14. `newsletters` (Newsletters and digests)
15. `weddings` (Weddings and milestones)
16. `sports-clubs` (Sports and clubs)
17. `music-audio` (Music and podcasts)
18. `gaming-streams` (Gaming and streams)
19. `photography` (Photography portfolios)
20. `nonprofit` (Nonprofits and causes)

---

## 2. Batch 1 Video Editing & Platform Features Shipped

### Audio & Background Music Tracks (superseded by `main`)
Antigravity built its own audio cues (items 1-11 of its draft: `AudioCue`, migration `0015_audio_assets.sql`, `syncAudioCues`, the Music mode in `sfx-panel.tsx`). `main` shipped music tracks first in #88 (`AudioTrack`, `packages/engine/src/audio.ts`, the Music panel, audio uploads, Terms and Privacy), under the same `video.audio` field with a different shape. The port keeps `main`'s version and drops Antigravity's. What carried over: the multi-track view draws `main`'s tracks through `audioTrackSpan`, preview speed applies to music, and preview mute uses a speakers gain in `clip-audio.ts` that leaves export untouched.

### Per-Layer Timeline Timing & Multi-Track Editing
12. `LayerTiming` (`startMs`, `endMs`) schema + validation inside `LayerSettings`
13. `isLayerVisibleAt` & `layerWindow` engine evaluation hiding layers outside their timing window and anchoring in/out motions to that window
14. `setLayerTiming` command
15. `splitLayerAt` command duplicating a layer into consecutive timed segments at the playhead
16. `trimLayerAt` command trimming layer start or end to the playhead
17. Collapsible multi-track view in `TimelineBar` showing active scene layer bars, audio track bars, and caption track bars with click-to-select, seek, In/Split/Out buttons
18. Numeric In/Out/Split/Trim controls in Properties > Timing & keyframes

### Transitions, Keyframes, Easing, Speed & Video FX
19. New scene transitions: `dissolve`, `blur`, `wipe` (4 directions), `zoom` (`in` / `out`) in schema, engine (`transitionAt`, `renderFrame`), and `SceneSection`
20. Motion easing curves (`linear`, `ease-in`, `ease-out`, `ease-in-out`, `spring`) in `LayerMotion` + `AnimationSection`
21. Keyframe animations (`LayerKeyframe`: `x`, `y`, `scaleX`, `scaleY`, `rotation`, `opacity`, `easing`) + `interpolateKeyframes`, `addKeyframe`, `removeKeyframe`, `clearKeyframes`, and Properties UI
22. Reversed video clip playback (`ClipSettings.reversed`) in `clipTimeFor` and `syncClips`
23. Freeze frame (`ClipSettings.freezeAtMs`, `freezeFrameAt`) toggle in `ClipSection`
24. 8 new optical/stylize FX (`chromakey`, `pixelate`, `sepia`, `invert`, `posterize`, `letterbox`, `rgb-split`, `vignette-pulse`) in `fx.ts` and `FxPanel`

### Timed Captions / Subtitles (superseded by `main`)
`main` shipped captions in #88 (`Captions { style, cues }`, `drawCaptions`, the Captions panel, auto captions). The port keeps `main`'s version; Antigravity's `CaptionCue` list, `captions.ts` and its panel were dropped. Its domain video templates were converted to `main`'s caption shape. SRT import and export were rewritten for `main`'s shape (`parseSrt`, `formatSrt` in `packages/engine/src/captions.ts`, Import .srt and Export .srt in the Captions panel; importing replaces the cues and keeps the look).

### Fixes made during the review
- `isLayerVisibleAt` treats a layer's end as exclusive, so the two halves of a split never show together; `splitLayerAt` keeps the in motion on the first half, the out motion on the second, and copies the layer effect.
- `addKeyframe` clamps values to `LIMITS` and drops non-finite numbers; keyframes count as layout, so the lock policy refuses them on template-locked layers (the button is disabled with a note).
- Dissolve now blends with the neighbouring scene instead of fading through black.
- The wipe clip and blur filter are restored before captions draw.
- Freeze frame uses the playhead only when it is inside the current scene.
- Present works for video designs from the editor header (the player pauses first), and restores the editor's mute state on exit.
- Reversed clips no longer start the element playing forwards; preview speed reaches clips and music.
- Category list: removed a duplicate "presentations" entry from `main`, leaving 33 unique categories.

### Fullscreen Video Present & Playback Polish
29. Fullscreen `VideoPresentView` in `PresentView` (unlocked for video designs in `workspace.tsx`) with `requestAnimationFrame` canvas rendering, clip, music and SFX sync through `main`'s playback, Space/K play/pause, scrubber, scene jumps, mute, loop, and Escape exit
30. `TimelineBar` preview playback speed cycler (`0.5x`, `1x`, `1.5x`, `2x`), preview mute toggle, and `PlayerHandle.seek()`

---

## 3. Phased Catalog Toward 200 Features

### Phase 2 — Timeline & Audio Mastery (Features 31–75)
- Drag-to-move and drag-edge-to-resize layer bars, audio clips, and caption bars directly in the multi-track view
- Audio waveform preview rendering (Web Audio `decodeAudioData` peak cache) on audio track bars
- Audio ducking (auto-lower music track volume while voiceover or clip speech plays)
- Equalizer / basic tone presets (Warm, Crisp Voice, Telephone, Lo-Fi) on Web Audio bus
- Audio split at playhead and duplicate audio cue
- Multi-track snap-to-playhead and snap-to-scene-edge markers
- Timeline zoom in / zoom out (pixels-per-second control)
- Timeline beat/cue markers (named bookmarks along the ruler)
- Scene-to-scene cross-dissolve overlap rendering (compositing outgoing + incoming scene simultaneously)
- Ripple delete for scenes and layers (auto-close gaps)
- Master audio meter (live peak bar during playback)
- Recording voiceover directly from browser microphone (`MediaRecorder` -> audio upload)
- Speed curves / variable speed ramp presets (ease-in ramp, hero slow-mo)
- Per-scene playback preview button ("Loop this scene")
- Video frame-step backward/forward (`, ` / `.` keys at 30fps)
- J/K/L multi-speed shuttle (`2x`, `4x` on repeated `L`/`J` presses)
- Export preset selector (1080p 60fps, 1080p 30fps, 720p fast, Vertical 9:16, Square 1:1)
- Export bitrate / quality selector and estimated file size
- GIF / WebP animated loop export for short clips (< 10 s)
- Caption word-by-word karaoke highlight mode
- Caption presets (Bold Social, Minimal Lower, News Bar, Karaoke Highlight)
- Caption background opacity & corner radius controls
- Search & find/replace across all caption cues
- Auto-balance caption line lengths
- Multi-language caption tracks toggle
- Layer motion path preview curve on the canvas overlay
- Keyframe diamond markers rendered on the multi-track timeline
- Keyframe copy/paste between layers
- Motion presets for stickers & lower-thirds
- Masking / spotlight reveal transitions
- Picture-in-picture quick layout presets
- Split-screen 2-up / 3-up / 4-up video grid layouts
- Video color LUT presets (Teal & Orange, Golden Hour, Noir, Fuji Soft, Matte Editorial)
- Video crop/rotate/flip inside frame (`flipX`, `flipY`)
- Stabilize / motion-blur toggle on fast camera pans
- Chroma key eyedropper click-on-canvas color pick
- Beat-sync slideshow generator (auto-align photo scene cuts to uploaded music BPM)
- Tempo / BPM tap detector for music tracks
- Audio fade curve shapes (linear, logarithmic, S-curve)
- Video thumbnail frame picker (export frame at playhead as PNG)
- Batch export all scenes as individual clips/images
- Export video with transparent background (WebM VP9 alpha)
- Audio-only stem export (WAV)
- Scene transition apply-to-all button
- Video project duration summary & social platform length warnings (Shorts 60s, Reels 90s)

### Phase 3 — Pro Design & Data Elements (Features 76–125)
- Native **Charts** layer/generator (Bar, Line, Donut, Area) edited from simple CSV/table data
- Native **QR Code** generator (local Canvas/SVG path matrix, zero external API)
- Native **Tables** editor (cell text, header row, alternating fills, cell padding)
- **Brand Kit** persistence in database (logo, colour palettes, font pairings, reusable across all designs)
- **Make the Set** (one-click resize + smart constraint reflow across Post, Story, Thumbnail, Poster, Banner)
- **Smart Recurring Fields** (`date`, `price`, `venue`, `handle` tokens updated across a set at once)
- **Gradient Mesh / Radial Gradient** fills on artboards and shapes
- **Text Gradient Fills** and multi-layer **Text Shadow / Neon Glow**
- **Mixed Inline Text Styles** (bold/italic/colour spans within one text block)
- **Bullet & Numbered List Styling** (custom markers, indentation)
- **Perspective & Skew** transforms on shapes/frames
- **Boolean Shape Operations** (Union, Subtract, Intersect, Exclude)
- **Freehand Brush / Highlighter** path drawing tool
- **Pen / Bezier Curve** point editing for SVG paths
- **Smart Guides & Distance Measurement** (Alt-hover spacing readout)
- **Eyedropper Tool** (`I` shortcut) sampling canvas pixels
- **Pattern & Texture Fills** (dots, grid, diagonal stripes, paper grain)
- **Collage Grids with Drag-Resize Gutters**
- **Device & Print Mockup Frames** (Phone, Laptop, Poster-on-Wall, Coffee Cup)
- **Ruler Units** (`px`, `mm`, `in` with DPI for print exports)
- **CMYK / Print Bleed & Trim Marks Preview** on canvas
- **Color Palette Extractor** (pull 5 dominant colours from any placed photo)
- **WCAG Contrast Checker** badge on text over background
- **Find & Replace Text / Fonts / Colours** across the entire document
- **Component / Reusable Symbol Locking**
- **Layer Blend Modes** (`multiply`, `screen`, `overlay`, `darken`, `lighten`, `soft-light`)
- **Layer Masks** (clip any layer group inside a shape or text outline)
- **Noise / Film Grain** adjustment on shapes and backgrounds
- **Smart Object Fit** (Fill, Fit, Stretch, Tile)
- **Multi-page Carousel Seamless Panorama** (spanning elements across adjacent slides)
- **Page Reorder Drag & Page Templates**
- **Quick Style Presets** for shapes (Glass card, Pill badge, Brutalist border, Soft elevation)
- **Emoji-free Vector Badge & Ribbon Builder**
- **Calendar & Schedule Card Generator**
- **Invoice / Receipt / Price List Block Presets**
- **Menu Board & Nutrition Label Block Presets**
- **Countdown & Progress Bar Elements** (animated in video!)
- **Audio Visualizer / Waveform Graphic** synced to audio track
- **3D Tilt / Isometric Card Transform**
- **Watermark Layer** (repeat-tiled subtle brand watermark)
- **Export Quality Presets & WebP Export**
- **SVG Vector Export** for still designs (shapes, text, icons)
- **Multi-page PDF with Hyperlinks**
- **Design Audit Panel** (checks missing photos, low-res images, contrast, overflow)
- **Offline Queue & Background Sync** for local guest edits
- **Keyboard-only Canvas Navigation** (Tab through layers, Enter to edit)
- **High-contrast & Reduced-motion Editor Theme**
- **Workspace Custom Shortcuts**
- **Template Quick-Swap Layout** (apply another template's layout keeping current photos & text)
- **Version Diff & Side-by-side Preview** in Version History

### Phase 4 — Collaboration, Templates & Platform Ecosystem (Features 126–200)
- **Template Recipes** (parametric templates generating validated 1-to-4-photo and light/dark variations)
- **Author Mode Video Templates** (publish video templates with placeholder clips/photos & music slots)
- **Author Mode Graphics Opt-in** (controlled public copy of author-owned graphics)
- **Creator Collections / Bundles** (publish a coordinated Post + Story + Banner + Video pack)
- **Live Cursor & Selection Presence** for co-editing
- **Pinned Canvas Comment Threads** (click anywhere on the artboard to leave a positioned pin)
- **Comment Resolve / Reopen & Mentions**
- **Read-only Client Proofing Link** (approve / request changes workflow)
- **Folder Nesting & Smart Tags** in My Designs
- **Trash / Recycle Bin** (30-day soft delete for designs and media)
- **Bulk Design Actions** (multi-select move, duplicate, export, delete)
- **Media Library Folders, Tags & Search**
- **Media Usage Inspector** ("Used in 3 designs" links)
- **Template Remix Lineage Graph**
- **Creator Follow & Feed**
- **Featured & Seasonal Curated Collections**
- **Domain-specific Quick Start Wizards** (e.g., Real Estate Listing Kit, Event Pack, Podcast Episode Kit, Menu Generator)
- **Public API / Webhook Export Trigger** (signed-in users)
- **Embeddable Shared Design Viewer** (opt-in iframe mode)
- **OpenAPI Spec Generation** from backend Zod schemas
- **Passkey / WebAuthn Sign-in**
- **Audit Log Viewer** for account security events
- **Scheduled Account Backup Export** (ZIP archive of JSON + assets)
- **Storage Quota Breakdown** by Photos / Videos / Audio / Graphics
- **Custom Fonts Upload** (WOFF2/TTF sanitized subsetting)
- **Mobile View-and-Export Companion Mode**
- **Touch Gesture Support** (pinch-to-zoom, two-finger pan on tablets)
- **Presentation Speaker Notes & Presenter Timer** in `PresentView`
- **Presentation Laser Pointer** in `PresentView`
- **20+ Additional Niche Template Packs** (expanding each of the 31 domains to 6+ templates each, including video reels and slide decks per domain)
