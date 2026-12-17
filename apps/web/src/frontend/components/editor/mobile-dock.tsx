"use client";

import { Files, Layers, Plus, Scan, SlidersHorizontal, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/frontend/lib/utils";
import { IconButton } from "./icon-button";

export type MobileSheet = "add" | "edit" | "layers" | "pages";

const ITEMS: readonly { key: MobileSheet; label: string; Icon: LucideIcon }[] = [
  { key: "add", label: "Add", Icon: Plus },
  { key: "edit", label: "Edit", Icon: SlidersHorizontal },
  { key: "layers", label: "Layers", Icon: Layers },
  { key: "pages", label: "Pages", Icon: Files },
];

const BUTTON = "flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-muted hover:bg-field hover:text-text";

/**
 * The editor's tools on a phone or small tablet. Each button opens its panel as a sheet above the dock (the
 * same panels the desktop shows at the sides); Fit brings the whole design back into view after pinching.
 */
export function MobileDock({ open, onOpenChange, pages, onFit }: { open: MobileSheet | null; onOpenChange: (sheet: MobileSheet | null) => void; pages: boolean; onFit: () => void }) {
  return (
    <nav aria-label="Editor tools" className="glass-panel flex flex-none gap-0.5 rounded-[20px] p-1.5">
      {ITEMS.filter((i) => pages || i.key !== "pages").map(({ key, label, Icon }) => (
        <button key={key} type="button" aria-expanded={open === key} onClick={() => onOpenChange(open === key ? null : key)} className={cn(BUTTON, open === key && "bg-field text-text")}>
          <Icon aria-hidden className="size-5" strokeWidth={1.75} />
          <span className="text-[11px]">{label}</span>
        </button>
      ))}
      <button type="button" onClick={onFit} className={BUTTON}>
        <Scan aria-hidden className="size-5" strokeWidth={1.75} />
        <span className="text-[11px]">Fit</span>
      </button>
    </nav>
  );
}

/** A panel opened from the dock. It sits in the layout above the dock, so the canvas shrinks rather than hides. */
export function MobileSheetPanel({ title, onClose, tall = true, children }: { title?: string; onClose: () => void; tall?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn("glass-panel flex max-h-[46svh] flex-none flex-col overflow-hidden overscroll-contain rounded-[20px] text-[13px]", tall && "h-[46svh]")}>
      {title && (
        <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-2 bg-bg/85 py-1.5 pr-1.5 pl-4 backdrop-blur-md">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X aria-hidden />
          </IconButton>
        </header>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden overscroll-contain">{children}</div>
    </section>
  );
}
