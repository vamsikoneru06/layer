"use client";

import {
  insertBubblePlot,
  insertChart,
  insertCircularBadgeText,
  insertDotMatrixPattern,
  insertFunnelGraphic,
  insertGrid,
  insertLayer,
  insertMockup,
  insertOrgTree,
  insertQuadrantMatrix,
  insertRadarShapeChart,
  insertRadialSunburst,
  insertShape,
  insertTable,
  insertUiComponent,
  insertVectorProShape,
  insertVennDiagram,
  type Editor,
  type GridOptions,
  type InsertKind,
  type MockupKind,
  type ShapeSpec,
  type VectorProKind,
} from "@vash/engine";
import { Captions, Film, Image as ImageIcon, Music, Pin, Scissors, Shapes, Sparkles, Sticker, Type, Volume2, type LucideIcon } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";
import { readPinnedShapes, togglePinnedShape } from "@/frontend/lib/pinned-favorites";
import { ICONS } from "@/frontend/lib/icon-paths";
import type { createImageLoader } from "@/frontend/lib/images";
import { filterByName } from "@/frontend/lib/element-helpers";
import { LINES, SHAPES, type CatalogShape } from "@/frontend/lib/shape-catalog";
import { cn } from "@/frontend/lib/utils";
import { AudioPanel } from "./audio-panel";
import { CaptionsPanel } from "./captions-panel";
import { ClipsPanel } from "./clips-panel";
import { CollagePanel } from "./collage-panel";
import { FxPanel } from "./fx-panel";
import { GeometryPreview } from "./geometry-preview";
import { PhotosPanel } from "./photos-panel";
import { SfxPanel } from "./sfx-panel";
import { StickersPanel } from "./stickers-panel";
import type { PlayerHandle } from "./timeline-bar";

type Media = ReturnType<typeof createImageLoader>;

export type InsertTab = "text" | "shapes" | "stickers" | "collage" | "photos" | "videos" | "captions" | "fx" | "sfx" | "music";

const TABS: readonly { key: InsertTab; label: string; Icon: LucideIcon }[] = [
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
  const icons = filterByName(ICONS, query);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[12px] font-medium text-muted">Icons</h3>
      <input
        type="search"
        aria-label="Search icons"
        placeholder="Search icons"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="h-8 min-w-0 rounded-lg bg-field px-2.5 text-[13px] text-text outline-none placeholder:text-muted focus:outline-2 focus:outline-offset-1 focus:outline-text"
      />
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
    </section>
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
      </>
    );
  }
  if (tab === "shapes") {
    return (
      <>
        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-medium text-muted">Shapes</h3>
          <CatalogTiles entries={SHAPES} add={addShape} />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-medium text-muted">Lines and arrows</h3>
          <CatalogTiles entries={LINES} add={addShape} />
        </section>
        <GridTiles add={addGrid} />
        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-medium text-muted">Charts, tables and extras</h3>
          <div className="grid grid-cols-2 gap-2">
            <Tile label="Chart" onClick={() => editor && insertChart(editor.core)}>
              <rect x="10" y="26" width="7" height="12" rx="1.5" fill="currentColor" />
              <rect x="20.5" y="14" width="7" height="24" rx="1.5" fill="currentColor" />
              <rect x="31" y="20" width="7" height="18" rx="1.5" fill="currentColor" />
            </Tile>
            <Tile label="Table" onClick={() => editor && insertTable(editor.core)}>
              <rect x="8" y="12" width="32" height="24" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 20h32M8 28h32M19 12v24M29 12v24" stroke="currentColor" strokeWidth="1.5" />
            </Tile>
            {onQr && (
              <Tile label="QR code" onClick={onQr}>
                <path d="M10 10h10v10H10zM28 10h10v10H28zM10 28h10v10H10zM28 28h4v4h-4zM34 34h4v4h-4zM28 34h4v4h-4zM34 28h4v4h-4z" fill="currentColor" />
              </Tile>
            )}
            {onBlob && (
              <Tile label="Blob" onClick={onBlob}>
                <path d="M24 9c7 0 13 3 14 9 1 7-4 15-11 18-7 3-15 0-17-6-2-6 1-14 7-18 2-2 5-3 7-3z" fill="currentColor" />
              </Tile>
            )}
            {onVector && (
              <Tile label="Star / Wave" onClick={onVector}>
                <polygon points="24,8 28.5,18 39,19.5 31.5,27 33.2,37.5 24,32.5 14.8,37.5 16.5,27 9,19.5 19.5,18" fill="currentColor" />
              </Tile>
            )}
            {onBarcode && (
              <Tile label="Barcode" onClick={onBarcode}>
                <path d="M9 14h2v20H9zM13 14h4v20h-4zM19 14h1.5v20H19zM22 14h3v20h-3zM27 14h1.5v20H27zM30 14h4v20h-4zM36 14h3v20h-3z" fill="currentColor" />
              </Tile>
            )}
          </div>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-medium text-muted">Device mockups</h3>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["phone", "Phone", <rect key="p" x="15" y="7" width="18" height="34" rx="4" fill="none" stroke="currentColor" strokeWidth="1.75" />],
                ["laptop", "Laptop", <path key="l" d="M10 12h28v19H10zM6 34h36" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />],
                ["browser", "Browser", <path key="b" d="M8 12h32v24H8zM8 19h32" fill="none" stroke="currentColor" strokeWidth="1.75" />],
                ["polaroid", "Polaroid", <path key="o" d="M10 8h28v32H10zM13 11h22v20H13z" fill="none" stroke="currentColor" strokeWidth="1.75" />],
              ] as Array<[MockupKind, string, ReactNode]>
            ).map(([kind, label, preview]) => (
              <Tile key={kind} label={label} onClick={() => editor && insertMockup(editor.core, kind)}>
                {preview}
              </Tile>
            ))}
          </div>
        </section>
        <ProShapesAndDiagramsSection editor={editor} />
        <IconsSection add={addShape} />
      </>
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

function ProShapesAndDiagramsSection({ editor }: { editor: Editor | null }) {
  const [pins, setPins] = useState<string[]>(readPinnedShapes);
  const items = PRO_SHAPE_ITEMS;
  const pinnedItems = items.filter((it) => pins.includes(it.id));

  return (
    <>
      {pinnedItems.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-[12px] font-medium text-muted">Pinned shapes</h3>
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
        </section>
      )}
      <section className="flex flex-col gap-1.5">
        <h3 className="text-[12px] font-medium text-muted">Pro vector primitives</h3>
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
          <button type="button" onClick={() => editor && insertDotMatrixPattern(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Dot matrix
          </button>
          <button type="button" onClick={() => editor && insertRadialSunburst(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Sunburst rays
          </button>
        </div>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-[12px] font-medium text-muted">Diagrams & UI blocks</h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => editor && insertRadarShapeChart(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Radar chart
          </button>
          <button type="button" onClick={() => editor && insertBubblePlot(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Bubble plot
          </button>
          <button type="button" onClick={() => editor && insertFunnelGraphic(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Funnel chart
          </button>
          <button type="button" onClick={() => editor && insertVennDiagram(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Venn diagram
          </button>
          <button type="button" onClick={() => editor && insertQuadrantMatrix(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            2x2 Matrix
          </button>
          <button type="button" onClick={() => editor && insertOrgTree(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Org chart
          </button>
          <button type="button" onClick={() => editor && insertCircularBadgeText(editor.core)} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Stamp badge
          </button>
          <button type="button" onClick={() => editor && insertUiComponent(editor.core, "button")} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            UI Button
          </button>
          <button type="button" onClick={() => editor && insertUiComponent(editor.core, "code-card")} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Code card
          </button>
          <button type="button" onClick={() => editor && insertUiComponent(editor.core, "quote-card")} className="h-7 rounded-lg bg-field px-2 text-left text-[11px] font-medium hover:bg-line">
            Quote card
          </button>
        </div>
      </section>
    </>
  );
}
