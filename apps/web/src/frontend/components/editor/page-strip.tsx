"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { IconButton } from "./icon-button";
import { canAddPage, canDeletePage, MAX_PAGES, pageLabel } from "./page-strip-helpers";

/**
 * The design's pages, under the artboard. The page on screen is highlighted; add, duplicate and delete act on it.
 * Delete asks first, inline, and the first page cannot be deleted.
 */
export function PageStrip({
  pageIds,
  activeId,
  local,
  busy,
  onSelect,
  onAdd,
  onDuplicate,
  onDelete,
}: {
  pageIds: string[];
  activeId: string;
  local: boolean;
  busy: boolean;
  onSelect: (pageId: string) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  // The page whose delete is waiting for a yes. Keyed by page, so switching pages cancels it.
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (local) {
    return (
      <div className="flex min-h-10 flex-none items-center gap-2 border-t-[.5px] border-line px-3 py-1.5 text-[13px] text-muted">
        <span className="flex-none font-medium text-text">Page 1</span>
        <span>Pages need an account. Save to account to add pages.</span>
      </div>
    );
  }

  const index = pageIds.indexOf(activeId);
  const full = !canAddPage(pageIds.length);
  const deletable = canDeletePage(activeId);

  return (
    <nav aria-label="Pages" className="flex h-10 flex-none items-center gap-1 border-t-[.5px] border-line px-3 text-[13px] text-muted">
      <div data-scroll-x className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {pageIds.map((id, i) => (
          <button
            key={id}
            type="button"
            aria-current={id === activeId ? "page" : undefined}
            disabled={busy}
            onClick={() => onSelect(id)}
            className={`h-7 flex-none rounded-md px-2.5 disabled:opacity-50 ${id === activeId ? "bg-field font-medium text-text" : "hover:bg-field"}`}
          >
            {pageLabel(i)}
          </button>
        ))}
        <button
          type="button"
          onClick={onAdd}
          disabled={busy || full}
          title={full ? `A design can have up to ${MAX_PAGES} pages.` : "Adds a blank page the same size as Page 1."}
          className="flex h-7 flex-none items-center gap-1 rounded-md px-2 font-medium text-text hover:bg-field disabled:opacity-50">
          <Plus aria-hidden className="size-3.5" />
          Add page
        </button>
      </div>
      {confirmId === activeId ? (
        <div className="flex flex-none items-center gap-1.5">
          <span className="text-text">Delete {pageLabel(index)}?</span>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => { setConfirmId(null); onDelete(); }}>
            Delete
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setConfirmId(null)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-none items-center gap-0.5">
          <IconButton label="Duplicate page" title={full ? `A design can have up to ${MAX_PAGES} pages.` : "Duplicate page"} onClick={onDuplicate} disabled={busy || full}>
            <Copy aria-hidden />
          </IconButton>
          <IconButton
            label="Delete page"
            title={deletable ? "Delete page" : "The first page can’t be deleted."}
            onClick={() => setConfirmId(activeId)}
            disabled={busy || !deletable}
          >
            <Trash2 aria-hidden />
          </IconButton>
        </div>
      )}
      <span className="flex-none tabular-nums" title={full ? `A design can have up to ${MAX_PAGES} pages.` : undefined}>
        {full ? `${MAX_PAGES} of ${MAX_PAGES} pages, the most a design can have` : `${pageIds.length} of ${MAX_PAGES} pages`}
      </span>
    </nav>
  );
}
