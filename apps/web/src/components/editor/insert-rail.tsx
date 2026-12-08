"use client";

import { insertLayer, type Editor, type InsertKind } from "@vash/engine";
import { Film, Image as ImageIcon, Shapes, Sparkles, Sticker, Type, Volume2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ClipsPanel } from "./clips-panel";
import { FxPanel } from "./fx-panel";
import { PhotosPanel } from "./photos-panel";
import { SfxPanel } from "./sfx-panel";
import { StickersPanel } from "./stickers-panel";

export type InsertTab = "text" | "shapes" | "stickers" | "photos" | "videos" | "fx" | "sfx";

const TABS: readonly { key: InsertTab; label: string; Icon: LucideIcon }[] = [
  { key: "text", label: "Text", Icon: Type },
  { key: "shapes", label: "Shapes", Icon: Shapes },
  { key: "stickers", label: "Stickers", Icon: Sticker },
  { key: "photos", label: "Photos", Icon: ImageIcon },
  { key: "videos", label: "Videos", Icon: Film },
  { key: "fx", label: "Effects", Icon: Sparkles },
  { key: "sfx", label: "Sounds", Icon: Volume2 },
];

const TILE = "flex flex-col items-center gap-2 rounded-xl bg-field p-3 text-[12px] text-muted hover:bg-line hover:text-text";

function Tile({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={TILE}>
      <svg aria-hidden viewBox="0 0 48 48" className="size-12 text-text">
        {children}
      </svg>
      {label}
    </button>
  );
}

function Panel({
  tab,
  add,
  editor,
  getPlayheadMs,
}: {
  tab: InsertTab;
  add: (kind: InsertKind) => void;
  editor: Editor | null;
  getPlayheadMs?: () => number;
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
        <h2 className="text-[15px] font-semibold">Shapes</h2>
        <div className="grid grid-cols-2 gap-2">
          <Tile label="Rectangle" onClick={() => add("rect")}>
            <rect x="8" y="8" width="32" height="32" fill="currentColor" opacity=".35" />
          </Tile>
          <Tile label="Rounded" onClick={() => add("rounded")}>
            <rect x="8" y="8" width="32" height="32" rx="7" fill="currentColor" opacity=".35" />
          </Tile>
          <Tile label="Circle" onClick={() => add("ellipse")}>
            <circle cx="24" cy="24" r="16" fill="currentColor" opacity=".35" />
          </Tile>
          <Tile label="Triangle" onClick={() => add("triangle")}>
            <polygon points="24,8 40,38 8,38" fill="currentColor" opacity=".35" />
          </Tile>
        </div>
      </>
    );
  }
  if (tab === "stickers") return <StickersPanel editor={editor} />;
  if (tab === "videos") return <ClipsPanel editor={editor} />;
  if (tab === "fx") return <FxPanel editor={editor} />;
  if (tab === "sfx") return <SfxPanel editor={editor} getPlayheadMs={getPlayheadMs} />;
  return (
    <PhotosPanel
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

/** The editor's left rail: pick Text, Shapes, Stickers, Photos (plus Videos, Effects and Sounds in a video) to open a panel. */
export function InsertRail({
  editor,
  video = false,
  getPlayheadMs,
  open,
  onOpenChange,
}: {
  editor: Editor | null;
  video?: boolean;
  getPlayheadMs?: () => number;
  /** The open panel; the workspace owns it so the selection toolbar can open Photos. */
  open: InsertTab | null;
  onOpenChange: (tab: InsertTab | null) => void;
}) {

  return (
    <>
      <nav aria-label="Add to design" className="glass-panel flex w-[72px] flex-none flex-col gap-0.5 self-start rounded-[20px] p-1.5">
        {TABS.filter((t) => video || (t.key !== "videos" && t.key !== "fx" && t.key !== "sfx")).map(({ key, label, Icon }) => (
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
      {open && (
        <div className="glass-panel flex w-[260px] flex-none flex-col gap-3 overflow-y-auto rounded-[20px] p-4">
          <Panel tab={open} editor={editor} add={(kind) => editor && insertLayer(editor.core, kind)} getPlayheadMs={getPlayheadMs} />
        </div>
      )}
    </>
  );
}
