"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/frontend/lib/utils";
import { MENU_PANEL } from "./menu";

export type SelectOption = { value: string; label: string; style?: CSSProperties; disabled?: boolean };

const GAP = 6;
const MAX_H = 320;

/**
 * A dropdown in the app's own look, in place of the browser's `<select>` (whose list can't be styled).
 * Focus stays on the button; arrow keys, Home, End and typing a letter move the highlight, Enter or Space
 * picks it, Escape and Tab close. The list sits in a portal so a scrolling side panel can't clip it, and
 * opens upward when there's no room below. With `searchable`, a search box at the top of the list takes the
 * focus and filters it as you type; the arrow keys and Enter work from there.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  disabled,
  className,
  style,
  plain = false,
  searchable = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  /** The accessible name; not shown. */
  label: string;
  disabled?: boolean;
  /** Classes for the button. */
  className?: string;
  /** Style for the button's text, for example a font preview. */
  style?: CSSProperties;
  /** Toolbar look: no field background, muted text that darkens on hover. */
  plain?: boolean;
  /** A search box at the top of the open list, for long lists. */
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const typed = useRef({ text: "", at: 0 });
  const id = useId();
  const current = options.find((o) => o.value === value);
  const q = query.trim().toLowerCase();
  // The rows on show: every option, or the ones whose label contains the search.
  const shown = searchable && q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  const place = useCallback(() => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - GAP * 2;
    const above = r.top - GAP * 2;
    const up = below < Math.min(MAX_H, 200) && above > below;
    const width = Math.max(r.width, 180);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    setPos(up ? { left, bottom: window.innerHeight - r.top + GAP, width, maxHeight: Math.min(MAX_H, above) } : { left, top: r.bottom + GAP, width, maxHeight: Math.min(MAX_H, below) });
  }, []);

  const show = () => {
    if (disabled) return;
    place();
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setPos(null);
  };

  const pick = (i: number) => {
    const o = shown[i];
    if (!o || o.disabled) return;
    close();
    button.current?.focus();
    if (o.value !== value) onChange(o.value);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!button.current?.contains(t) && !list.current?.contains(t)) close();
    };
    // Any scroll outside the list (a side panel, the page) would leave it floating in the wrong place.
    const onScroll = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  useEffect(() => {
    if (open && searchable) search.current?.focus();
  }, [open, searchable]);

  useLayoutEffect(() => {
    if (!open || active < 0) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const step = (from: number, dir: 1 | -1) => {
    for (let n = 1; n <= shown.length; n++) {
      const i = (from + dir * n + shown.length * n) % shown.length;
      if (!shown[i]?.disabled) return i;
    }
    return from;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    const k = e.key;
    if (!open) {
      if (k === "ArrowDown" || k === "ArrowUp" || k === "Enter" || k === " ") {
        e.preventDefault();
        show();
      }
      return;
    }
    if (k === "Escape") {
      e.preventDefault();
      close();
      button.current?.focus();
    } else if (k === "Tab") {
      // From the search box (in a portal at the end of the page) Tab would jump to the page's end: go back instead.
      if (searchable) {
        e.preventDefault();
        button.current?.focus();
      }
      close();
    } else if (k === "ArrowDown" || k === "ArrowUp") {
      e.preventDefault();
      setActive((a) => step(a < 0 ? (k === "ArrowDown" ? -1 : 0) : a, k === "ArrowDown" ? 1 : -1));
    } else if (k === "Home" || k === "End") {
      e.preventDefault();
      setActive(k === "Home" ? step(-1, 1) : step(0, -1));
    } else if (k === "Enter" || (k === " " && !searchable)) {
      e.preventDefault();
      pick(active);
    } else if (!searchable && k.length === 1 && /\S/.test(k)) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + k.toLowerCase(), at: now };
      const found = shown.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        className={cn(
          "flex min-w-0 cursor-pointer items-center gap-1.5 text-left outline-none disabled:cursor-not-allowed",
          // A field draws its own focus ring around the whole box (`focus-within`); the plain look rings the button.
          plain
            ? "h-10 rounded-lg px-2 text-sm text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text aria-expanded:text-text"
            : "h-full w-full flex-1 pr-2 pl-2.5 text-[13px] font-medium",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate" style={style}>
          {current?.label ?? ""}
        </span>
        <ChevronDown aria-hidden className={cn("size-3.5 flex-none text-muted transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={list}
            style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.width, maxHeight: pos.maxHeight }}
            className={cn(MENU_PANEL, "z-[70] flex max-w-[min(360px,calc(100vw-16px))] flex-col")}
            // Keep focus where it is (the button, or the search box) so the keyboard keeps working after a click.
            onPointerDown={(e) => {
              if (e.target !== search.current) e.preventDefault();
            }}
          >
            {searchable && (
              <label className="mb-1 flex h-8 flex-none items-center gap-2 rounded-lg bg-field px-2.5 text-[13px] text-muted">
                <Search aria-hidden className="size-3.5 flex-none" />
                <input
                  ref={search}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onKeyDown}
                  role="combobox"
                  aria-label={`Search ${label.toLowerCase()}`}
                  aria-expanded
                  aria-controls={id}
                  aria-autocomplete="list"
                  aria-activedescendant={active >= 0 && shown[active] ? `${id}-${active}` : undefined}
                  placeholder="Search"
                  className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-muted"
                />
              </label>
            )}
            <div id={id} role="listbox" aria-label={label} className="min-h-0 overflow-y-auto overscroll-contain">
              {shown.length === 0 && <p className="px-2.5 py-2 text-[13px] text-muted">Nothing matches.</p>}
              {shown.map((o, i) => (
                <div
                  key={o.value}
                  id={`${id}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={o.value === value}
                  aria-disabled={o.disabled || undefined}
                  onPointerEnter={() => !o.disabled && setActive(i)}
                  onClick={() => pick(i)}
                  className={cn(
                    "flex h-9 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 text-sm text-text",
                    i === active && "bg-field",
                    o.disabled && "cursor-not-allowed opacity-45",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate" style={o.style}>
                    {o.label}
                  </span>
                  {o.value === value && <Check aria-hidden className="size-4 flex-none" />}
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
