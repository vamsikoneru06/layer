"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog } from "@/frontend/components/ui/dialog";
import { cn } from "@/frontend/lib/utils";
import { categoryOfAction, formatShortcut, type Action, type ActionCategory, type ActionId } from "./editor-actions";

/** Searches every editor action by name (Ctrl+K). Enter runs the highlighted one; actions that can't run say why. */
export function CommandPalette({ open, onClose, actions, mac }: { open: boolean; onClose: () => void; actions: Record<ActionId, Action> | null; mac: boolean }) {
  return open && actions ? <Palette onClose={onClose} actions={actions} mac={mac} /> : null;
}

const RECENT_KEY = "vash:recent-actions";

function readRecent(): ActionId[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is ActionId => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function pushRecent(id: ActionId) {
  try {
    const next = [id, ...readRecent().filter((r) => r !== id)].slice(0, 5);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

const CATEGORIES: readonly ActionCategory[] = ["All", "Insert", "Layout", "Vector", "Type", "Color", "View", "File"];

function Palette({ onClose, actions, mac }: { onClose: () => void; actions: Record<ActionId, Action>; mac: boolean }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<ActionCategory>("All");
  const [active, setActive] = useState(0);
  const recentIds = useMemo(() => readRecent(), []);
  const list = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = Object.values(actions).filter((a) => {
      if (a.hidden || a.id === "commandPalette") return false;
      if (cat !== "All" && categoryOfAction(a.id) !== cat) return false;
      return words.every((w) => a.label.toLowerCase().includes(w) || categoryOfAction(a.id).toLowerCase().includes(w));
    });
    if (words.length > 0 || recentIds.length === 0) return matching;
    const rank = new Map(recentIds.map((id, i) => [id, i]));
    return [...matching].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  }, [actions, cat, query, recentIds]);
  const at = Math.min(active, Math.max(0, list.length - 1));
  const run = (a: Action | undefined) => {
    if (!a || a.disabled) return;
    pushRecent(a.id);
    onClose();
    // After the dialog has closed, so an action that opens another dialog can.
    setTimeout(a.run);
  };
  return (
    <Dialog open onClose={onClose} title="Search actions">
      <div className="flex items-center gap-2 rounded-lg bg-field px-3">
        <Search aria-hidden className="size-4 text-muted" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="palette-list"
          aria-activedescendant={list[at] ? `palette-${list[at].id}` : undefined}
          aria-label="Action name"
          placeholder="Type an action, like mask or split"
          className="h-10 w-full bg-transparent text-[14px] outline-none"
          value={query}
          onChange={(e) => (setQuery(e.target.value), setActive(0))}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setActive((i) => Math.min(list.length - 1, i + 1));
            else if (e.key === "ArrowUp") setActive((i) => Math.max(0, i - 1));
            else if (e.key === "Enter") run(list[at]);
            else return;
            e.preventDefault();
          }}
        />
      </div>
      <div role="tablist" aria-label="Action categories" className="flex flex-wrap gap-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={cat === c}
            onClick={() => {
              setCat(c);
              setActive(0);
            }}
            className={cn(
              "h-6 rounded-lg px-2 text-[11px] font-medium",
              cat === c ? "bg-text text-bg" : "bg-field text-muted hover:text-text",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <ul id="palette-list" role="listbox" aria-label="Actions" className="-mx-2 flex max-h-[50vh] flex-col overflow-y-auto">
        {list.length === 0 && <li className="px-2 py-2 text-[13px] text-muted">No action has that name.</li>}
        {list.map((a, i) => (
          <li
            key={a.id}
            id={`palette-${a.id}`}
            role="option"
            aria-selected={i === at}
            aria-disabled={!!a.disabled}
            onPointerMove={() => setActive(i)}
            onClick={() => run(a)}
            className={cn("flex cursor-default items-center justify-between gap-4 rounded-lg px-2 py-2 text-[14px]", i === at && "bg-field", a.disabled && "text-muted")}
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{a.label}</span>
              {a.disabled && i === at && <span className="text-[12px] text-muted">{a.disabled}</span>}
            </span>
            <span className="flex flex-none items-center gap-1.5">
              <span className="rounded-md bg-field px-1.5 py-0.5 text-[10px] font-medium text-muted">{categoryOfAction(a.id)}</span>
              {a.shortcut && <kbd className="rounded-md bg-bg2 px-2 py-0.5 font-sans text-[12px] text-muted">{formatShortcut(a.shortcut, mac)}</kbd>}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
