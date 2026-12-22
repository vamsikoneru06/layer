"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/frontend/lib/utils";
import { Select, type SelectOption } from "../ui/select";
import { ColorPicker } from "./color-picker";

const FIELD = "flex h-8 min-w-0 items-center gap-2 rounded-lg bg-field px-2.5 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-text";

const round = (n: number, digits: number) => Number(n.toFixed(digits));

/**
 * A compact numeric input: type a value, then Enter or Tab away to apply it (one undo step); Escape
 * reverts. Arrow keys step by `step` (×10 with Shift) and apply straight away.
 */
export function NumberField({
  label,
  name,
  value,
  onCommit,
  min = -Infinity,
  max = Infinity,
  step = 1,
  digits = 0,
  suffix,
  disabled,
}: {
  /** Short visible label ("X", "W", "↻"). */
  label: ReactNode;
  /** Accessible name ("X position"). */
  name: string;
  value: number;
  onCommit: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  digits?: number;
  suffix?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const skip = useRef(false);
  const shown = draft ?? String(round(value, digits));

  const apply = (n: number) => {
    const next = round(Math.min(max, Math.max(min, n)), digits);
    if (next !== round(value, digits)) onCommit(next);
  };
  const commit = () => {
    if (draft !== null && !skip.current) {
      const n = Number(draft.replace(",", "."));
      if (Number.isFinite(n) && draft.trim() !== "") apply(n);
    }
    skip.current = false;
    setDraft(null);
  };

  return (
    <label className={cn(FIELD, disabled && "opacity-45")}>
      <span aria-hidden className="min-w-3.5 flex-none whitespace-nowrap text-center text-[12px] text-muted">
        {label}
      </span>
      <input
        aria-label={name}
        inputMode="decimal"
        disabled={disabled}
        value={shown}
        onFocus={(e) => {
          setDraft(String(round(value, digits)));
          e.currentTarget.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          else if (e.key === "Escape") {
            skip.current = true;
            e.currentTarget.blur();
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const base = Number(draft ?? value);
            const n = (Number.isFinite(base) ? base : value) + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const next = round(Math.min(max, Math.max(min, n)), digits);
            setDraft(String(next));
            apply(next);
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-[13px] font-medium tabular-nums outline-none disabled:cursor-not-allowed"
      />
      {suffix && (
        <span aria-hidden className="flex-none text-[12px] text-muted">
          {suffix}
        </span>
      )}
    </label>
  );
}

const HEX = /^#?([0-9a-f]{6})$/i;

/**
 * A colour swatch that opens the picker, plus its hex code. Drags in the picker preview live and
 * apply once on release (`final`), so each drag is one undo step. Alpha in #RRGGBBAA is kept.
 */
export function ColorField({
  name,
  value,
  onChange,
  disabled,
  display,
}: {
  name: string;
  value: string;
  onChange: (color: string, final: boolean) => void;
  disabled?: boolean;
  /** Text shown instead of the hex code (e.g. "Gradient"). */
  display?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const alpha = value.length === 9 ? value.slice(7) : "";
  const rgb = value.slice(0, 7).toUpperCase();

  const commitHex = () => {
    const m = draft && HEX.exec(draft.trim());
    if (m && `#${m[1]!.toUpperCase()}` !== rgb) onChange(`#${m[1]!.toUpperCase()}${alpha}`, true);
    setDraft(null);
  };

  return (
    <div className={cn(FIELD, "pl-1.5", disabled && "opacity-45")}>
      <ColorPopover name={name} value={value} onChange={onChange} disabled={disabled} />
      <input
        aria-label={`${name} hex code`}
        disabled={disabled}
        spellCheck={false}
        value={draft ?? display ?? rgb}
        onFocus={(e) => {
          setDraft(rgb);
          requestAnimationFrame(() => e.target.select());
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitHex}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          else if (e.key === "Escape") {
            setDraft(null);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-[13px] font-medium uppercase tabular-nums outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}

const POPOVER_W = 256;
const POPOVER_H = 440;

/** The swatch that opens the colour picker, in a popover placed below (or above) it on screen. */
function ColorPopover({ name, value, onChange, disabled }: { name: string; value: string; onChange: (color: string, final: boolean) => void; disabled?: boolean }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = (refocus: boolean) => {
    setAt(null);
    if (refocus) anchor.current?.focus();
  };

  useEffect(() => {
    if (!at) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !anchor.current?.contains(t)) close(false);
    };
    const onResize = () => close(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
    };
  }, [at]);

  const isOpen = at !== null;
  // Move focus into the picker when it opens, so keyboard users land on the colour square.
  useLayoutEffect(() => {
    if (isOpen) panel.current?.querySelector<HTMLElement>("[role=slider]")?.focus();
  }, [isOpen]);

  const toggle = () => {
    if (at) return close(false);
    const r = anchor.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_W - 8));
    const below = r.bottom + 6;
    setAt({ left, top: below + POPOVER_H <= window.innerHeight - 8 ? below : Math.max(8, r.top - POPOVER_H - 6) });
  };

  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label={`${name} colour`}
        aria-haspopup="dialog"
        aria-expanded={at !== null}
        aria-controls={at ? id : undefined}
        disabled={disabled}
        onClick={toggle}
        className="relative size-5 flex-none cursor-pointer overflow-hidden rounded-[5px] shadow-[inset_0_0_0_.5px_var(--line)] transition active:scale-90 disabled:cursor-not-allowed"
        style={{ background: value.length === 9 ? `linear-gradient(${value}, ${value}), repeating-conic-gradient(#c8c8c8 0 25%, #fff 0 50%) 0 0 / 6px 6px` : value }}
      />
      {at &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={`${name} colour`}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                close(true);
              }
            }}
            className="fixed z-50 rounded-2xl bg-bg p-3 shadow-[0_0_0_.5px_var(--line),0_12px_32px_rgba(0,0,0,.16)] motion-safe:animate-[toast-in_.18s_var(--ease)]"
            style={{ left: at.left, top: at.top, width: POPOVER_W }}
          >
            <ColorPicker name={name} value={value} onChange={onChange} />
          </div>,
          document.body,
        )}
    </>
  );
}

export function Segmented<T extends string>({
  name,
  value,
  options,
  onChange,
  disabled,
}: {
  name: string;
  value: T;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={name} className={cn("flex rounded-[10px] bg-field p-[3px]", disabled && "opacity-45")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.icon ? o.label : undefined}
          title={o.icon ? o.label : undefined}
          disabled={disabled}
          onClick={() => value !== o.value && onChange(o.value)}
          className={cn(
            "flex h-[26px] flex-1 items-center justify-center rounded-[7px] px-2 text-[12px] whitespace-nowrap text-muted hover:text-text disabled:cursor-not-allowed [&_svg]:size-4",
            value === o.value && "bg-(--seg) font-medium text-text shadow-(--segsh)",
          )}
        >
          {o.icon ?? o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative h-[22px] w-[38px] flex-none rounded-full bg-field shadow-[inset_0_0_0_.5px_var(--line)] transition-[background-color,box-shadow] hover:shadow-[inset_0_0_0_.5px_var(--line),0_0_0_3px_var(--field)] disabled:opacity-45", checked && "bg-text")}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-[2px] left-[2px] size-[18px] rounded-full bg-bg shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform motion-reduce:transition-none",
          checked && "translate-x-4",
        )}
      />
    </button>
  );
}

export function SelectField({
  name,
  value,
  onChange,
  children,
  disabled,
  style,
  searchable,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  /** `<option>` elements, as for a native select. */
  children: ReactNode;
  disabled?: boolean;
  style?: React.CSSProperties;
  /** A search box in the open list, for long lists such as fonts. */
  searchable?: boolean;
}) {
  return (
    <div className={cn(FIELD, "relative p-0", disabled && "opacity-45")}>
      <Select label={name} value={value} onChange={onChange} options={optionsOf(children)} disabled={disabled} style={style} searchable={searchable} />
    </div>
  );
}

/** Reads `<option value style disabled>label</option>` children into the list `Select` takes. */
function optionsOf(children: ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; style?: React.CSSProperties; disabled?: boolean }>(child)) return;
    if (child.type === Fragment) {
      out.push(...optionsOf(child.props.children));
      return;
    }
    const label = Children.toArray(child.props.children).join("");
    out.push({ value: String(child.props.value ?? label), label, style: child.props.style, disabled: child.props.disabled });
  });
  return out;
}

/**
 * A labelled range slider. Dragging previews live (`final` false) and the release applies once, so a
 * drag is one undo step; arrow keys apply each step.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  disabled,
  valueText = (v) => `${Math.round(v * 100)}%`,
  readout = (v) => String(Math.round(v * 100)),
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number, final: boolean) => void;
  disabled?: boolean;
  /** What screen readers announce for the value. Defaults to the percent shown on the slider. */
  valueText?: (value: number) => string;
  /** The number shown beside the label. Defaults to the value times 100, for 0 to 1 ranges. */
  readout?: (value: number) => string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;

  // React's onChange is the native `input` event; the native `change` fires once, on release.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const done = () => latest.current(Number(el.value), true);
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);

  return (
    <label className={cn("flex flex-col gap-1", disabled && "opacity-45")}>
      <span className="flex items-center justify-between text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="font-medium tabular-nums">{readout(value)}</span>
      </span>
      <input
        ref={input}
        type="range"
        aria-label={label}
        aria-valuetext={valueText(value)}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value), false)}
        className="h-4 w-full cursor-pointer accent-(--text) disabled:cursor-not-allowed"
      />
    </label>
  );
}

/** A labelled row: muted label on the left, control on the right. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      {children}
    </div>
  );
}

export function Section({
  title,
  id,
  children,
  collapsible,
  defaultOpen = true,
  badge,
}: {
  title: string;
  id?: string;
  children: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  badge?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (!collapsible) {
    return (
      <section id={id} className="scroll-mt-3 flex flex-col gap-2.5 border-t-[.5px] border-line pt-3.5 first:border-t-0 first:pt-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">{title}</h3>
          {badge && <span className="rounded-md bg-field px-1.5 py-0.5 text-[10px] font-medium text-muted">{badge}</span>}
        </div>
        {children}
      </section>
    );
  }
  return (
    <section id={id} className="scroll-mt-3 flex flex-col gap-2.5 border-t-[.5px] border-line pt-3.5 first:border-t-0 first:pt-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 text-left text-text hover:opacity-80"
      >
        <span className="flex items-center gap-1.5 font-semibold">
          {open ? <ChevronDown aria-hidden className="size-3.5 text-muted" /> : <ChevronRight aria-hidden className="size-3.5 text-muted" />}
          {title}
        </span>
        {badge && <span className="rounded-md bg-field px-1.5 py-0.5 text-[10px] font-medium text-muted">{badge}</span>}
      </button>
      {open && children}
    </section>
  );
}
