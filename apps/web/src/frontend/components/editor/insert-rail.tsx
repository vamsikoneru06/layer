"use client";

import {
  applyOccasionTemplateToDoc,
  insertBentoGrid,
  insertBubblePlot,
  insertBulletProgressBar,
  insertCalloutWithLeader,
  insertChart,
  insertCircularBadgeText,
  insertDonutLegendCard,
  insertDotMatrixPattern,
  insertEditorialStack,
  insertFunnelGraphic,
  insertGrid,
  insertHeatmapGrid,
  insertHoneycombGrid,
  insertIsometricCube,
  insertLayer,
  insertMockup,
  insertOrgTree,
  insertPageScaffold,
  insertPhyllotaxisDots,
  insertPullQuoteBlock,
  insertQuadrantMatrix,
  insertRadarShapeChart,
  insertRadialSunburst,
  insertShape,
  insertSparklineCard,
  insertStarterKit,
  insertSwotGrid,
  insertSystemArchitectureDiagram,
  insertTable,
  insertUiComponent,
  insertUiWireframeKit,
  insertVector300Shape,
  insertVectorProShape,
  insertVennDiagram,
  OCCASION_DOMAINS,
  OCCASION_THEMES,
  planSwitchOccasionTheme,
  runPlan,
  STARTER_KITS_300,
  type Editor,
  type GridOptions,
  type InsertKind,
  type MockupKind,
  type ShapeSpec,
  type Vector300ShapeKind,
  type VectorProKind,
} from "@vash/engine";
import { CalendarHeart, Captions, Film, Image as ImageIcon, Music, Pin, Scissors, Search, Shapes, Sparkles, Sticker, Type, Volume2, type LucideIcon } from "lucide-react";
import { Section } from "./fields";
import { useState, type ReactNode, type RefObject } from "react";
import { readPinnedShapes, togglePinnedShape } from "@/frontend/lib/pinned-favorites";
import { ICONS } from "@/frontend/lib/icon-paths";
import type { createImageLoader } from "@/frontend/lib/images";
import { filterByName } from "@/frontend/lib/element-helpers";
import { LINES, SHAPES, type CatalogShape } from "@/frontend/lib/shape-catalog";
import { cn } from "@/frontend/lib/utils";
import { GeometryPreview } from "./geometry-preview";
import { lazyPanel } from "./lazy";
import { PhotosPanel } from "./photos-panel";
import type { PlayerHandle } from "./timeline-bar";

// Each tab's code is fetched when it first opens.
const AudioPanel = lazyPanel(() => import("./audio-panel").then((m) => m.AudioPanel));
const CaptionsPanel = lazyPanel(() => import("./captions-panel").then((m) => m.CaptionsPanel));
const ClipsPanel = lazyPanel(() => import("./clips-panel").then((m) => m.ClipsPanel));
const CollagePanel = lazyPanel(() => import("./collage-panel").then((m) => m.CollagePanel));
const FxPanel = lazyPanel(() => import("./fx-panel").then((m) => m.FxPanel));
const SfxPanel = lazyPanel(() => import("./sfx-panel").then((m) => m.SfxPanel));
const StickersPanel = lazyPanel(() => import("./stickers-panel").then((m) => m.StickersPanel));

type Media = ReturnType<typeof createImageLoader>;

export type InsertTab = "occasions" | "text" | "shapes" | "stickers" | "collage" | "photos" | "videos" | "captions" | "fx" | "sfx" | "music";

const TABS: readonly { key: InsertTab; label: string; Icon: LucideIcon }[] = [
  { key: "occasions", label: "Templates", Icon: CalendarHeart },
  { key: "text", label: "Text", Icon: Type },
  { key: "shapes", label: "Shapes", Icon: Shapes },
  { key: "stickers", label: "Stickers", Icon: Sticker },
  { key: "collage", label: "Collage", Icon: Scissors },
  { key: "photos", label: "Photos", Icon: ImageIcon },
  { key: "videos", label: "Videos", Icon: Film },
  { key: "captions", label: "Captions", Icon: Captions },
  { key: "fx", label: "Effects", Icon: Sparkles },
  { key: "sfx", label: "Sounds", Icon: Volume2 },
  { key: "music", label: "Music", Icon: Music },
];

const TILE = "flex flex-col items-center gap-2 rounded-xl bg-field p-3 text-[12px] text-muted hover:bg-line hover:text-text";

/** Fill and outline colours for catalogue shapes, lines and icons (the Shapes panel's own palette). */
const SHAPE_FILL = "#C7C7CC";
const INK = "#1C1C1E";
/** Icons are inserted at 160 px with a 13 px stroke: lucide's 2 on a 24 grid, scaled. */
const ICON_SIZE = 160;
const ICON_STROKE = 13;

/** The Grids section: square cells, and a table with no gaps and a dark outline. */
const GRIDS: readonly { label: string; options: GridOptions }[] = [
  { label: "2 by 2", options: { rows: 2, cols: 2, cellSize: 120, gap: 12, fill: SHAPE_FILL, stroke: null } },
  { label: "3 by 3", options: { rows: 3, cols: 3, cellSize: 120, gap: 12, fill: SHAPE_FILL, stroke: null } },
  { label: "4 by 4", options: { rows: 4, cols: 4, cellSize: 120, gap: 12, fill: SHAPE_FILL, stroke: null } },
  { label: "Table", options: { rows: 3, cols: 4, cellSize: 100, gap: 0, fill: null, stroke: { color: INK, width: 4 } } },
];

/** The Tile's svg is 48 by 48; the grid fills 40 of it along its longer side, keeping its proportions. */
const PREVIEW = 48;
const PREVIEW_DRAWN = 40;

function GridPreview({ options: { rows, cols, cellSize, gap, fill } }: { options: GridOptions }) {
  const width = cols * cellSize + (cols - 1) * gap;
  const height = rows * cellSize + (rows - 1) * gap;
  const scale = PREVIEW_DRAWN / Math.max(width, height);
  const x0 = (PREVIEW - width * scale) / 2;
  const y0 = (PREVIEW - height * scale) / 2;
  const cell = cellSize * scale;
  const step = (cellSize + gap) * scale;
  const ink = fill === null ? { fill: "none", stroke: "currentColor", strokeWidth: 1.5 } : { fill: "currentColor", opacity: 0.35 };
  const cells = Array.from({ length: rows * cols }, (_, i) => ({ r: Math.floor(i / cols), c: i % cols }));
  return (
    <>
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={x0 + c * step} y={y0 + r * step} width={cell} height={cell} {...ink} />
      ))}
    </>
  );
}

function GridTiles({ add }: { add: (options: GridOptions) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[12px] font-medium text-muted">Grids</h3>
      <div className="grid grid-cols-2 gap-2">
        {GRIDS.map(({ label, options }) => (
          <Tile key={label} label={label} onClick={() => add(options)}>
            <GridPreview options={options} />
          </Tile>
        ))}
      </div>
    </section>
  );
}

function Tile({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={TILE}>
      <svg aria-hidden viewBox="0 0 48 48" className="size-12 text-text">
        {children}
      </svg>
      {label}
    </button>
  );
}

function catalogSpec(entry: CatalogShape): ShapeSpec {
  return {
    name: entry.name,
    geometry: entry.geometry,
    width: entry.width,
    height: entry.height,
    fill: entry.fill ? { type: "solid", color: SHAPE_FILL } : null,
    stroke: entry.strokeWidth === null ? null : { color: INK, width: entry.strokeWidth },
  };
}

function CatalogTiles({ entries, add }: { entries: readonly CatalogShape[]; add: (spec: ShapeSpec) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {entries.map((entry) => (
        <Tile key={entry.id} label={entry.name} onClick={() => add(catalogSpec(entry))}>
          <GeometryPreview geometry={entry.geometry} width={entry.width} height={entry.height} filled={entry.fill} />
        </Tile>
      ))}
    </div>
  );
}

function IconsSection({ add }: { add: (spec: ShapeSpec) => void }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const categories = ["All", "Celebration", "Nature", "Social", "Food & Cafe", "Travel", "Business", "Creative", "UI & Arrows"];
  const icons = filterByName(ICONS, query).filter((ic) => cat === "All" || ic.category === cat);
  return (
    <Section title="Vector Icons" badge={String(ICONS.length)} collapsible defaultOpen>
      <input
        type="search"
        aria-label="Search icons"
        placeholder="Search 134 icons..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="h-8 min-w-0 rounded-lg bg-field px-2.5 text-[13px] text-text outline-none placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-text"
      />
      <div className="flex flex-wrap gap-1">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={cn("h-6 rounded-md px-2 text-[10px] font-medium", cat === c ? "bg-text text-bg" : "bg-field text-muted hover:text-text")}
          >
            {c}
          </button>
        ))}
      </div>
      {icons.length === 0 ? (
        <p className="text-[12px] text-muted">No icons match.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {icons.map((icon) => (
            <Tile
              key={icon.id}
              label={icon.name}
              onClick={() =>
                add({
                  name: icon.name,
                  geometry: { kind: "path", d: icon.d },
                  width: ICON_SIZE,
                  height: ICON_SIZE,
                  fill: null,
                  stroke: { color: INK, width: ICON_STROKE },
                })
              }
            >
              <GeometryPreview geometry={{ kind: "path", d: icon.d }} width={ICON_SIZE} height={ICON_SIZE} filled={false} />
            </Tile>
          ))}
        </div>
      )}
    </Section>
  );
}

function Panel({
  tab,
  add,
  addShape,
  addGrid,
  editor,
  getPlayheadMs,
  local,
  media,
  player,
  onQr,
  onBlob,
  onVector,
  onBarcode,
}: {
  tab: InsertTab;
  onQr?: () => void;
  onBlob?: () => void;
  onVector?: () => void;
  onBarcode?: () => void;
  add: (kind: InsertKind) => void;
  addShape: (spec: ShapeSpec) => void;
  addGrid: (options: GridOptions) => void;
  editor: Editor | null;
  getPlayheadMs?: () => number;
  local: boolean;
  media?: Media | null;
  player?: RefObject<PlayerHandle | null>;
}) {
  if (tab === "occasions") {
    return <OccasionsCatalogPanel editor={editor} />;
  }
  if (tab === "text") {
    return (
      <>
        <h2 className="text-[15px] font-semibold">Text</h2>
        {(
          [
            ["heading", "Add a heading", "font-[Poppins] text-[20px] font-bold"],
            ["subheading", "Add a subheading", "font-[Poppins] text-[16px] font-medium"],
            ["body", "Add a little text", "font-[Inter] text-[13px]"],
          ] as const
        ).map(([kind, label, style]) => (
          <button key={kind} type="button" onClick={() => add(kind)} className={cn("rounded-xl bg-field px-3.5 py-3 text-left hover:bg-line", style)}>
            {label}
          </button>
        ))}
        <Section title="Editorial blocks" collapsible defaultOpen>
          <div className="grid grid-cols-1 gap-1.5">
            <button type="button" onClick={() => editor && insertEditorialStack(editor.core)} className="h-8 rounded-lg bg-field px-2.5 text-left text-[12px] font-medium hover:bg-line">
              Kicker + Headline Stack
            </button>
            <button type="button" onClick={() => editor && insertPullQuoteBlock(editor.core)} className="h-8 rounded-lg bg-field px-2.5 text-left text-[12px] font-medium hover:bg-line">
              Pull Quote with Bar
            </button>
          </div>
        </Section>
      </>
    );
  }
  if (tab === "shapes") {
    return (
      <ShapesCatalogPanel
        addShape={addShape}
        addGrid={addGrid}
        editor={editor}
        onQr={onQr}
        onBlob={onBlob}
        onVector={onVector}
        onBarcode={onBarcode}
      />
    );
  }
  if (tab === "stickers") return <StickersPanel editor={editor} />;
  if (tab === "videos") return <ClipsPanel editor={editor} />;
  if (tab === "captions") return <CaptionsPanel editor={editor} media={media ?? null} player={player} />;
  if (tab === "fx") return <FxPanel editor={editor} />;
  if (tab === "sfx") return <SfxPanel editor={editor} getPlayheadMs={getPlayheadMs} />;
  if (tab === "collage") return <CollagePanel add={addShape} />;
  if (tab === "music") return <AudioPanel editor={editor} getPlayheadMs={getPlayheadMs} />;
  return (
    <PhotosPanel
      local={local}
      editor={editor}
      frameTiles={
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Square frame" onClick={() => add("frame")}>
            <rect x="8" y="8" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
          </Tile>
          <Tile label="Round frame" onClick={() => add("frame-circle")}>
            <circle cx="24" cy="24" r="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
          </Tile>
        </div>
      }
    />
  );
}

/** The editor's left rail: pick Text, Shapes, Stickers, Photos (plus Videos, Captions, Effects, Sounds and Music in a video) to open a panel. */
export function InsertRail({
  editor,
  video = false,
  getPlayheadMs,
  open,
  onOpenChange,
  layout = "rail",
  local = false,
  onQr,
  onBlob,
  onVector,
  onBarcode,
  media,
  player,
}: {
  editor: Editor | null;
  /** The clips and photos loaded for the editor; captions read the clips' sound from it. */
  media?: Media | null;
  /** The timeline player, for captions to jump the playhead. */
  player?: RefObject<PlayerHandle | null>;
  /** A design kept in this browser: its photos are the ones on this device. */
  local?: boolean;
  video?: boolean;
  getPlayheadMs?: () => number;
  /** The open panel; the workspace owns it so the selection toolbar can open Photos. */
  open: InsertTab | null;
  onOpenChange: (tab: InsertTab | null) => void;
  /** `rail` beside the canvas (desktop), or `sheet` filling a panel above the dock (phones). */
  layout?: "rail" | "sheet";
  /** Opens the QR code dialog. */
  onQr?: () => void;
  /** Opens the Blob generator dialog. */
  onBlob?: () => void;
  /** Opens the Star / Spiral / Wave generator dialog. */
  onVector?: () => void;
  /** Opens the Code 128B barcode dialog. */
  onBarcode?: () => void;
}) {

  const tabs = TABS.filter((t) => video || (t.key !== "videos" && t.key !== "captions" && t.key !== "fx" && t.key !== "sfx" && t.key !== "music"));
  const panel = (tab: InsertTab) => (
    <Panel
      tab={tab}
      editor={editor}
      add={(kind) => editor && insertLayer(editor.core, kind)}
      addShape={(spec) => editor && insertShape(editor.core, spec)}
      addGrid={(options) => editor && insertGrid(editor.core, options)}
      getPlayheadMs={getPlayheadMs}
      local={local}
      media={media}
      player={player}
      onQr={onQr}
      onBlob={onBlob}
      onVector={onVector}
      onBarcode={onBarcode}
    />
  );

  if (layout === "sheet") {
    // On a phone: the tabs scroll sideways above the open panel, and one tab is always open.
    const current = open ?? "text";
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <nav aria-label="Add to design" data-scroll-x className="flex flex-none gap-1 overflow-x-auto px-2 pt-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={current === key}
              onClick={() => onOpenChange(key)}
              className={cn("flex h-9 flex-none items-center gap-1.5 rounded-xl px-3 text-[13px] text-muted hover:bg-field hover:text-text", current === key && "bg-field text-text")}
            >
              <Icon aria-hidden className="size-4" strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </nav>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 pb-4">{panel(current)}</div>
      </div>
    );
  }

  return (
    <>
      <nav aria-label="Add to design" className="glass-panel flex w-[72px] flex-none flex-col gap-0.5 self-start rounded-[20px] p-1.5">
        {tabs.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-expanded={open === key}
            onClick={() => onOpenChange(open === key ? null : key)}
            className={cn(
              "group flex h-[54px] flex-col items-center justify-center gap-1 rounded-xl text-muted hover:bg-field hover:text-text",
              open === key && "bg-field text-text",
            )}
          >
            <Icon aria-hidden className="size-5 transition-[translate,scale] duration-300 ease-(--ease) group-hover:-translate-y-0.5 group-hover:scale-110 group-active:scale-90 motion-reduce:transition-none" strokeWidth={1.75} />
            <span className="text-[11px]">{label}</span>
          </button>
        ))}
      </nav>
      {open && <div className="glass-panel flex w-[260px] flex-none flex-col gap-3 overflow-y-auto rounded-[20px] p-4">{panel(open)}</div>}
    </>
  );
}

const PRO_SHAPE_ITEMS: ReadonlyArray<{ id: VectorProKind; label: string }> = [
  { id: "gear", label: "Gear" },
  { id: "squircle", label: "Squircle" },
  { id: "arrow", label: "Block arrow" },
  { id: "ribbon", label: "Ribbon" },
  { id: "callout", label: "Callout" },
  { id: "seal", label: "Starburst" },
  { id: "chamfer", label: "Chamfer" },
];

const VECTOR300_ITEMS: ReadonlyArray<{ id: Vector300ShapeKind; label: string }> = [
  { id: "smooth-star", label: "Smooth star" },
  { id: "shield", label: "Crest shield" },
  { id: "reticle", label: "Reticle target" },
  { id: "brace", label: "Curly brace" },
  { id: "divider", label: "Wave divider" },
  { id: "gauge-arc", label: "Arc gauge" },
  { id: "ticket", label: "Ticket stub" },
  { id: "cloud", label: "Soft cloud" },
  { id: "arch-window", label: "Arch window" },
];

type ShapesCat = "all" | "basics" | "vectors" | "diagrams" | "ui" | "kits";

function OccasionsCatalogPanel({ editor }: { editor: Editor | null }) {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "Occasion" | "Domain">("all");
  const [themeId, setThemeId] = useState<string>(OCCASION_THEMES[0]!.id);
  const needle = query.trim().toLowerCase();
  const items = OCCASION_DOMAINS.filter((d) => {
    if (kindFilter !== "all" && d.kind !== kindFilter) return false;
    return !needle || d.title.toLowerCase().includes(needle) || d.shortNote.toLowerCase().includes(needle);
  });

  return (
    <>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[14px] font-semibold">Occasions & Domains</h2>
        <p className="text-[11px] text-muted">Pick an occasion or industry, choose a theme, then customize everything.</p>
      </div>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          aria-label="Search occasions and domains"
          placeholder="Search 15 occasions..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 w-full rounded-lg bg-field pr-2.5 pl-8 text-[12px] text-text outline-none placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-text"
        />
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-field p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-text">Theme preset</span>
          <button
            type="button"
            onClick={() => editor && runPlan(editor.core, planSwitchOccasionTheme(editor.core.doc, themeId, editor.core.mode))}
            className="text-[10px] font-medium text-muted underline hover:text-text"
          >
            Recolour current page
          </button>
        </div>
        <div className="grid grid-cols-1 gap-1">
          {OCCASION_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setThemeId(t.id)}
              aria-pressed={themeId === t.id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium",
                themeId === t.id ? "bg-text text-bg" : "bg-bg text-text hover:bg-line",
              )}
            >
              <span className="truncate">{t.name}</span>
              <span className="flex items-center gap-1">
                <span className="size-3 rounded border border-black/15" style={{ backgroundColor: t.background }} />
                <span className="size-3 rounded border border-black/15" style={{ backgroundColor: t.accent }} />
                <span className="size-3 rounded border border-black/15" style={{ backgroundColor: t.leafAccent }} />
              </span>
            </button>
          ))}
        </div>
      </div>
      <div role="tablist" aria-label="Filter template category" className="flex gap-1">
        {(
          [
            ["all", "All (15)"],
            ["Occasion", "Occasions"],
            ["Domain", "Domains"],
          ] as const
        ).map(([val, lbl]) => (
          <button
            key={val}
            type="button"
            role="tab"
            aria-selected={kindFilter === val}
            onClick={() => setKindFilter(val)}
            className={cn("h-6 flex-1 rounded-lg px-2 text-[11px] font-medium", kindFilter === val ? "bg-text text-bg" : "bg-field text-muted hover:text-text")}
          >
            {lbl}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 pb-2">
        {items.map((domain) => (
          <div key={domain.id} className="flex flex-col gap-1.5 rounded-xl bg-field p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-text">{domain.title}</span>
              <span className="rounded bg-bg px-1.5 py-0.5 text-[10px] font-medium text-muted">{domain.kind}</span>
            </div>
            <p className="text-[11px] leading-snug text-muted">{domain.shortNote}</p>
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => editor && applyOccasionTemplateToDoc(editor.core, domain.id, themeId, true)}
                className="h-7 rounded-lg bg-text px-2 text-[11px] font-medium text-bg hover:opacity-90"
              >
                Use template
              </button>
              <button
                type="button"
                onClick={() => editor && applyOccasionTemplateToDoc(editor.core, domain.id, themeId, false)}
                className="h-7 rounded-lg bg-bg px-2 text-[11px] font-medium text-text hover:bg-line"
              >
                Add to page
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function ShapesCatalogPanel({
  addShape,
  addGrid,
  editor,
  onQr,
  onBlob,
  onVector,
  onBarcode,
}: {
  addShape: (spec: ShapeSpec) => void;
  addGrid: (options: GridOptions) => void;
  editor: Editor | null;
  onQr?: () => void;
  onBlob?: () => void;
  onVector?: () => void;
  onBarcode?: () => void;
}) {
  const [cat, setCat] = useState<ShapesCat>("all");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const match = (s: string) => !needle || s.toLowerCase().includes(needle);
  const show = (c: Exclude<ShapesCat, "all">) => cat === "all" || cat === c || needle.length > 0;

  return (
    <>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          aria-label="Filter elements catalog"
          placeholder="Search elements, UI, kits..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 w-full rounded-lg bg-field pr-2.5 pl-8 text-[12px] text-text outline-none placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-text"
        />
      </div>
      <div role="tablist" aria-label="Element categories" className="flex flex-wrap gap-1">
        {(
          [
            ["all", "All"],
            ["basics", "Basics"],
            ["vectors", "Vectors"],
            ["diagrams", "Data"],
            ["ui", "UI & Grids"],
            ["kits", "Kits"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={cat === id}
            onClick={() => setCat(id)}
            className={cn(
              "h-6 rounded-lg px-2 text-[11px] font-medium",
              cat === id ? "bg-text text-bg" : "bg-field text-muted hover:text-text",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {show("basics") && (
        <>
          <Section title="Basic shapes" collapsible defaultOpen={cat !== "all" || needle.length > 0}>
            <CatalogTiles entries={SHAPES.filter((s) => match(s.name))} add={addShape} />
          </Section>
          <Section title="Lines and arrows" collapsible defaultOpen={cat === "basics" || needle.length > 0}>
            <CatalogTiles entries={LINES.filter((s) => match(s.name))} add={addShape} />
          </Section>
          <GridTiles add={addGrid} />
          <Section title="Generators and extras" collapsible defaultOpen>
            <div className="grid grid-cols-2 gap-2">
              {match("chart") && (
                <Tile label="Chart" onClick={() => editor && insertChart(editor.core)}>
                  <rect x="10" y="26" width="7" height="12" rx="1.5" fill="currentColor" />
                  <rect x="20.5" y="14" width="7" height="24" rx="1.5" fill="currentColor" />
                  <rect x="31" y="20" width="7" height="18" rx="1.5" fill="currentColor" />
                </Tile>
              )}
              {match("table") && (
                <Tile label="Table" onClick={() => editor && insertTable(editor.core)}>
                  <rect x="8" y="12" width="32" height="24" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M8 20h32M8 28h32M19 12v24M29 12v24" stroke="currentColor" strokeWidth="1.5" />
                </Tile>
              )}
              {onQr && match("qr code") && (
                <Tile label="QR code" onClick={onQr}>
                  <path d="M10 10h10v10H10zM28 10h10v10H28zM10 28h10v10H10zM28 28h4v4h-4zM34 34h4v4h-4zM28 34h4v4h-4zM34 28h4v4h-4z" fill="currentColor" />
                </Tile>
              )}
              {onBlob && match("blob") && (
                <Tile label="Blob" onClick={onBlob}>
                  <path d="M24 9c7 0 13 3 14 9 1 7-4 15-11 18-7 3-15 0-17-6-2-6 1-14 7-18 2-2 5-3 7-3z" fill="currentColor" />
                </Tile>
              )}
              {onVector && match("star wave") && (
                <Tile label="Star / Wave" onClick={onVector}>
                  <polygon points="24,8 28.5,18 39,19.5 31.5,27 33.2,37.5 24,32.5 14.8,37.5 16.5,27 9,19.5 19.5,18" fill="currentColor" />
                </Tile>
              )}
              {onBarcode && match("barcode") && (
                <Tile label="Barcode" onClick={onBarcode}>
                  <path d="M9 14h2v20H9zM13 14h4v20h-4zM19 14h1.5v20H19zM22 14h3v20h-3zM27 14h1.5v20H27zM30 14h4v20h-4zM36 14h3v20h-3z" fill="currentColor" />
                </Tile>
              )}
            </div>
          </Section>
        </>
      )}

      {show("vectors") && <ProShapesAndDiagramsSection editor={editor} needle={needle} />}

      {show("diagrams") && (
        <Section title="Data Viz and Flows" collapsible defaultOpen={cat === "diagrams" || needle.length > 0}>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["Sparkline card", () => editor && insertSparklineCard(editor.core)],
                ["Donut + Legend", () => editor && insertDonutLegendCard(editor.core)],
                ["Bullet gauge", () => editor && insertBulletProgressBar(editor.core)],
                ["5x7 Heatmap", () => editor && insertHeatmapGrid(editor.core)],
                ["SWOT matrix", () => editor && insertSwotGrid(editor.core)],
                ["System flow", () => editor && insertSystemArchitectureDiagram(editor.core)],
                ["Radar chart", () => editor && insertRadarShapeChart(editor.core)],
                ["Bubble plot", () => editor && insertBubblePlot(editor.core)],
                ["Funnel chart", () => editor && insertFunnelGraphic(editor.core)],
                ["Venn diagram", () => editor && insertVennDiagram(editor.core)],
                ["2x2 Matrix", () => editor && insertQuadrantMatrix(editor.core)],
                ["Org chart", () => editor && insertOrgTree(editor.core)],
              ] as const
            )
              .filter(([lbl]) => match(lbl))
              .map(([lbl, fn]) => (
                <button key={lbl} type="button" onClick={fn} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
                  {lbl}
                </button>
              ))}
          </div>
        </Section>
      )}

      {show("ui") && (
        <Section title="Bento, UI & Mockups" collapsible defaultOpen={cat === "ui" || needle.length > 0}>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["Bento Editorial", () => editor && insertBentoGrid(editor.core, "editorial")],
                ["Bento Metrics", () => editor && insertBentoGrid(editor.core, "metrics")],
                ["2-Col Scaffold", () => editor && insertPageScaffold(editor.core, "two-col")],
                ["Kanban board", () => editor && insertUiWireframeKit(editor.core, "kanban")],
                ["Pricing card", () => editor && insertUiWireframeKit(editor.core, "pricing")],
                ["Top Navbar", () => editor && insertUiWireframeKit(editor.core, "navbar")],
                ["Modal dialog", () => editor && insertUiWireframeKit(editor.core, "modal")],
                ["Breadcrumbs", () => editor && insertUiWireframeKit(editor.core, "breadcrumbs")],
                ["Accordion FAQ", () => editor && insertUiWireframeKit(editor.core, "accordion")],
                ["Avatar stack", () => editor && insertUiWireframeKit(editor.core, "avatars")],
                ["Timeline dots", () => editor && insertUiWireframeKit(editor.core, "timeline")],
                ["UI Button", () => editor && insertUiComponent(editor.core, "button")],
                ["Code card", () => editor && insertUiComponent(editor.core, "code-card")],
                ["Quote card", () => editor && insertUiComponent(editor.core, "quote-card")],
              ] as const
            )
              .filter(([lbl]) => match(lbl))
              .map(([lbl, fn]) => (
                <button key={lbl} type="button" onClick={fn} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
                  {lbl}
                </button>
              ))}
          </div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(
              [
                ["phone", "Phone", <rect key="p" x="15" y="7" width="18" height="34" rx="4" fill="none" stroke="currentColor" strokeWidth="1.75" />],
                ["laptop", "Laptop", <path key="l" d="M10 12h28v19H10zM6 34h36" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />],
                ["browser", "Browser", <path key="b" d="M8 12h32v24H8zM8 19h32" fill="none" stroke="currentColor" strokeWidth="1.75" />],
                ["polaroid", "Polaroid", <path key="o" d="M10 8h28v32H10zM13 11h22v20H13z" fill="none" stroke="currentColor" strokeWidth="1.75" />],
              ] as Array<[MockupKind, string, ReactNode]>
            )
              .filter(([, label]) => match(label))
              .map(([kind, label, preview]) => (
                <Tile key={kind} label={label} onClick={() => editor && insertMockup(editor.core, kind)}>
                  {preview}
                </Tile>
              ))}
          </div>
        </Section>
      )}

      {show("kits") && (
        <Section title="Starter Kits" badge="25" collapsible defaultOpen={cat === "kits" || needle.length > 0}>
          <div className="flex max-h-60 flex-col gap-1 overflow-y-auto pr-0.5">
            {STARTER_KITS_300.filter((k) => match(`${k.title} ${k.category}`)).map((kit) => (
              <button
                key={kit.id}
                type="button"
                onClick={() => editor && insertStarterKit(editor.core, kit.id)}
                className="flex items-center justify-between gap-2 rounded-lg bg-field px-2.5 py-1.5 text-left hover:bg-line"
              >
                <span className="truncate text-[11px] font-medium text-text">{kit.title}</span>
                <span className="flex-none text-[10px] text-muted">{kit.category}</span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {cat === "all" && <IconsSection add={addShape} />}
    </>
  );
}

function ProShapesAndDiagramsSection({ editor, needle }: { editor: Editor | null; needle: string }) {
  const [pins, setPins] = useState<string[]>(readPinnedShapes);
  const items = PRO_SHAPE_ITEMS.filter((i) => !needle || i.label.toLowerCase().includes(needle));
  const items300 = VECTOR300_ITEMS.filter((i) => !needle || i.label.toLowerCase().includes(needle));
  const pinnedItems = items.filter((it) => pins.includes(it.id));

  return (
    <Section title="Vector Studio" collapsible defaultOpen>
      {pinnedItems.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-muted">Pinned</span>
          <div className="flex flex-wrap gap-1">
            {pinnedItems.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => editor && insertVectorProShape(editor.core, it.id)}
                className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
              >
                {it.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {items.map((it) => (
          <div key={it.id} className="flex items-center gap-0.5 rounded-lg bg-field pr-1">
            <button
              type="button"
              onClick={() => editor && insertVectorProShape(editor.core, it.id)}
              className="h-7 min-w-0 flex-1 truncate px-2 text-left text-[11px] font-medium hover:text-text"
            >
              {it.label}
            </button>
            <button
              type="button"
              aria-label={`Pin ${it.label}`}
              aria-pressed={pins.includes(it.id)}
              onClick={() => setPins(togglePinnedShape(it.id))}
              className={`grid size-5 place-items-center rounded text-muted hover:text-text ${pins.includes(it.id) ? "text-text" : "opacity-50"}`}
            >
              <Pin aria-hidden className="size-3" />
            </button>
          </div>
        ))}
        {items300.map((it) => (
          <button key={it.id} type="button" onClick={() => editor && insertVector300Shape(editor.core, it.id)} className="h-7 truncate rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            {it.label}
          </button>
        ))}
        <button type="button" onClick={() => editor && insertIsometricCube(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Iso 3D cube
        </button>
        <button type="button" onClick={() => editor && insertHoneycombGrid(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Honeycomb grid
        </button>
        <button type="button" onClick={() => editor && insertPhyllotaxisDots(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Spiral dots
        </button>
        <button type="button" onClick={() => editor && insertCalloutWithLeader(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Callout leader
        </button>
        <button type="button" onClick={() => editor && insertDotMatrixPattern(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Dot matrix
        </button>
        <button type="button" onClick={() => editor && insertRadialSunburst(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Sunburst rays
        </button>
        <button type="button" onClick={() => editor && insertCircularBadgeText(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
          Stamp badge
        </button>
      </div>
    </Section>
  );
}
