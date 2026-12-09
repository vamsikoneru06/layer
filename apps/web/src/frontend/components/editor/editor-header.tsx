"use client";

import type { Editor } from "@vash/engine";
import type { Doc } from "@vash/schema";
import { Play, Redo2, Undo2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import type { SaveStatus } from "@/frontend/lib/autosave";
import type { Action, ActionId } from "./editor-actions";
import { ExportPopover } from "./export-popover";
import { IconButton } from "./icon-button";
import { MenuBar } from "./menu-bar";
import { SaveIndicator } from "./save-indicator";
import { TitleField } from "./title-field";

export function EditorHeader({
  editor,
  doc,
  canUndo,
  canRedo,
  status,
  local,
  onRetry,
  onResolve,
  exportOpen,
  onExportOpenChange,
  renaming,
  onRenamingChange,
  actions,
  mac,
  saveToAccount,
  exportControl,
  designId,
  pageId,
  presence,
  onPresent,
}: {
  editor: Editor | null;
  doc: Doc;
  canUndo: boolean;
  canRedo: boolean;
  status: SaveStatus;
  /** Kept in this browser (guest mode), not in an account. */
  local: boolean;
  onRetry: () => void;
  onResolve: () => void;
  exportOpen: boolean;
  onExportOpenChange: (open: boolean) => void;
  renaming: boolean;
  onRenamingChange: (renaming: boolean) => void;
  actions: Record<ActionId, Action> | null;
  mac: boolean;
  /** The "Save to account" button, for a design kept in this browser. */
  saveToAccount: ReactNode;
  /** Replaces the PNG export (videos export as video). */
  exportControl?: ReactNode;
  /** The saved design's id, so the PDF can include every page. Omitted for a design kept in this browser. */
  designId?: string;
  /** The page the editor is on. */
  pageId: string;
  /** Who else has the design open (co-editing). */
  presence?: ReactNode;
  /** Starts the slideshow. Omitted where presenting does not apply (videos play in the editor). */
  onPresent?: () => void;
}) {
  return (
    // Three floating groups: the design on the left, history in the middle, sharing on the right.
    // Each glass group is its own stacking context (backdrop-filter), so the header is raised as a whole:
    // otherwise the panels below paint over its menus and the Export popover.
    <header className="relative z-30 grid h-12 flex-none grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      <div className="glass-panel flex h-12 min-w-0 items-center gap-2 justify-self-start rounded-2xl pr-3 pl-2">
        <Link href="/designs" aria-label="Back to your designs" className="flex-none rounded-lg transition-opacity hover:opacity-75">
          <Image src="/vash-logo.png" alt="" width={28} height={28} className="size-7 rounded-lg" priority />
        </Link>
        {actions && <MenuBar actions={actions} mac={mac} />}
        <span aria-hidden className="h-5 w-px flex-none bg-line" />
        <TitleField title={doc.meta.title} editing={renaming} onEditingChange={onRenamingChange} onCommit={(title) => editor?.core.dispatch({ type: "meta", patch: { title } })} />
        <SaveIndicator status={status} local={local} onRetry={onRetry} onResolve={onResolve} />
      </div>
      <div className="glass-panel flex h-12 items-center gap-0.5 rounded-2xl px-1.5">
        <IconButton label="Undo (Ctrl+Z)" onClick={() => editor?.core.undo()} disabled={!canUndo}>
          <Undo2 aria-hidden />
        </IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" onClick={() => editor?.core.redo()} disabled={!canRedo}>
          <Redo2 aria-hidden />
        </IconButton>
      </div>
      <div className="glass-panel flex h-12 items-center gap-2 justify-self-end rounded-2xl px-2">
        {presence}
        {saveToAccount}
        {onPresent && (
          <button type="button" onClick={onPresent} className="glass-btn glass-secondary flex h-8 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium">
            <GlassSurface variant="secondary" />
            <Play aria-hidden className="glass-label size-3.5" />
            <span className="glass-label">Present</span>
          </button>
        )}
        {exportControl ?? <ExportPopover editor={editor} doc={doc} designId={designId} pageId={pageId} open={exportOpen} onOpenChange={onExportOpenChange} />}
      </div>
    </header>
  );
}
