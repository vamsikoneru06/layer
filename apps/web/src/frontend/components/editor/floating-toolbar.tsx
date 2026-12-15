"use client";

import { alignSelection, checkPolicy, handlePositions, selectionFrame, topLevelSelection, type AlignEdge, type Command, type EditorCore, type EditorState } from "@vash/engine";
import type { NodeId } from "@vash/schema";
import { Blend, ClipboardPaste, Copy, Crop, Ellipsis, Film, Group, Image as ImageIcon, Layers, Lock, LockOpen, Paintbrush, SlidersHorizontal, Trash2, Type, Ungroup } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { placePopover, placeToolbar } from "@/frontend/lib/toolbar-position";
import { ContextMenu } from "./context-menu";
import { actionTitle, CONTEXT_LAYOUTS, toMenuItems, type Action, type ActionId } from "./editor-actions";
import { Slider } from "./fields";
import { IconButton } from "./icon-button";
import { ARRANGE_ROWS, changer } from "./properties-panel";

type Actions = Record<ActionId, Action>;
type View = { width: number; height: number };

/** The selected layers an opacity change is allowed on, and why not when there are none. */
function opacityTargets(state: Pick<EditorState, "doc" | "selection" | "mode">): { ids: NodeId[]; reason?: string } {
  const ids: NodeId[] = [];
  let reason: string | undefined;
  for (const id of topLevelSelection(state.doc, state.selection)) {
    const verdict = checkPolicy(state.doc, { type: "update", id, patch: { opacity: 1 } }, state.mode);
    if (verdict.ok) ids.push(id);
    else reason ??= verdict.reason;
  }
  return ids.length > 0 ? { ids } : { ids, reason: reason ?? "Select a layer first." };
}

/**
 * Quick tools that float just above the selection. Hidden while the pointer is dragging, marquee
 * selecting, a text layer is being typed into or a photo is being moved in its frame, and when nothing is selected.
 * It starts with the tools for what is selected: Edit text, Replace photo, Adjust and Filters, Group or Ungroup.
 */
export function FloatingToolbar({
  core,
  state,
  actions,
  mac,
  container,
  focusCanvas,
  onPhotos,
  onFilters,
}: {
  core: EditorCore;
  state: EditorState;
  actions: Actions;
  mac: boolean;
  container: RefObject<HTMLElement | null>;
  focusCanvas: () => void;
  /** Opens the Photos panel, whose next pick fills the selected frame. */
  /** Opens the panel to pick a replacement: Videos when the frame holds a clip, else Photos. */
  onPhotos: (clip: boolean) => void;
  /** Shows the selected frame's filters in the side panel. */
  onFilters: () => void;
}) {
  const [view, setView] = useState<View | null>(null);

  // The canvas area changes size with the panels and the window; the toolbar stays inside it.
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const measure = () => setView((v) => (v && v.width === el.clientWidth && v.height === el.clientHeight ? v : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [container]);

  const frame = state.dragging || state.marquee || state.editing || state.cropping || !view ? null : selectionFrame(state.doc, state.selection);
  if (!frame || !view) return null;
  return <ToolbarBody core={core} state={state} actions={actions} mac={mac} view={view} points={Object.values(handlePositions(frame, state.viewport))} focusCanvas={focusCanvas} onPhotos={onPhotos} onFilters={onFilters} />;
}

function ToolbarBody({
  core,
  state,
  actions,
  mac,
  view,
  points,
  focusCanvas,
  onPhotos,
  onFilters,
}: {
  core: EditorCore;
  state: EditorState;
  actions: Actions;
  mac: boolean;
  view: View;
  points: { x: number; y: number }[];
  focusCanvas: () => void;
  onPhotos: (clip: boolean) => void;
  onFilters: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<View | null>(null);
  const [open, setOpen] = useState<"transparency" | "arrange" | null>(null);
  const [alignToPage, setAlignToPage] = useState(false);
  const [moreAt, setMoreAt] = useState<{ x: number; y: number } | null>(null);
  const triggers = { transparency: useRef<HTMLButtonElement>(null), arrange: useRef<HTMLButtonElement>(null) };
  const more = useRef<HTMLButtonElement>(null);
  const moreWasOpen = useRef(false);
  const idBase = useId();
  const ids = { transparency: `${idBase}-transparency`, arrange: `${idBase}-arrange`, more: `${idBase}-more` };

  // Measured after each render: the toolbar's size is only known once it exists, and placement needs it.
  useLayoutEffect(() => {
    const el = root.current;
    if (el) setSize((s) => (s && s.width === el.offsetWidth && s.height === el.offsetHeight ? s : { width: el.offsetWidth, height: el.offsetHeight }));
  });
  const place = size ? placeToolbar(points, size, view) : { x: 0, y: 0 };
  // Null only when there are no handles to place against: then there is nothing to put the toolbar next to.
  if (!place) return null;

  const targets = opacityTargets(state);
  // Delete removes the selection, and with it this toolbar. Focus then goes to the canvas, which stays mounted.
  const acts: Actions = { ...actions, delete: { ...actions.delete, run: () => (actions.delete.run(), focusCanvas()) } };
  const button = (id: ActionId, icon: ReactNode, label = acts[id].label) => (
    <IconButton label={label} title={actionTitle(acts[id], mac)} onClick={acts[id].run} unavailable={acts[id].disabled}>
      {icon}
    </IconButton>
  );
  const lockLabel = acts.toggleLock.label;
  const single = state.selection.length === 1 ? state.doc.nodes[state.selection[0]!] : undefined;
  const context: ReactNode[] = [];
  if (single?.type === "text") context.push(<LabelButton key="text" label="Edit text" icon={<Type aria-hidden />} onClick={() => core.startTextEdit(single.id)} />);
  if (single?.type === "frame") {
    const clip = !!single.content && state.doc.assets[single.content.assetId]?.kind === "video";
    const label = clip ? "Replace clip" : single.content ? "Replace photo" : "Add photo";
    context.push(<LabelButton key="photo" label={label} icon={clip ? <Film aria-hidden /> : <ImageIcon aria-hidden />} onClick={() => onPhotos(clip)} />);
    if (single.content) {
      context.push(<LabelButton key="adjust" label="Adjust" icon={<Crop aria-hidden />} onClick={() => core.startCrop(single.id)} />);
      context.push(<LabelButton key="filters" label="Filters" icon={<SlidersHorizontal aria-hidden />} onClick={onFilters} />);
    }
  }
  if (state.selection.length > 1) context.push(<LabelButton key="group" label="Group" icon={<Group aria-hidden />} onClick={acts.group.run} disabled={acts.group.disabled} />);
  if (single?.type === "group") context.push(<LabelButton key="ungroup" label="Ungroup" icon={<Ungroup aria-hidden />} onClick={acts.ungroup.run} disabled={acts.ungroup.disabled} />);

  const close = (returnFocus: boolean) => {
    if (open && returnFocus) triggers[open].current?.focus();
    setOpen(null);
  };
  const toggle = (which: "transparency" | "arrange") => setOpen((current) => (current === which ? null : which));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      // Keep the editor from also clearing the selection.
      e.stopPropagation();
      e.preventDefault();
      if (open) close(true);
      else focusCanvas();
      return;
    }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    // Arrow keys belong to the toolbar here, never to the canvas (they would nudge the layer).
    e.stopPropagation();
    const row = root.current;
    if (!row || !row.contains(e.target as Node)) return;
    const all = [...row.querySelectorAll<HTMLElement>("button")];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    all[(at + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length]?.focus();
  };

  const opacity = state.doc.nodes[targets.ids[0] ?? ""]?.opacity ?? 1;
  const setOpacity = (value: number, final: boolean) => {
    const commands = targets.ids.map((id): Command => ({ type: "update", id, patch: { opacity: value } }));
    changer(core)({ type: "batch", commands }, final);
  };

  return (
    <>
      <div
        ref={root}
        role="toolbar"
        aria-label="Layer tools"
        onKeyDown={onKeyDown}
        className="glass-panel absolute z-20 flex items-center gap-0.5 rounded-xl p-1"
        style={{ left: place.x, top: place.y, visibility: size ? undefined : "hidden" }}
        // A press on the toolbar is not a press on the canvas below it.
        onPointerDown={(e) => e.stopPropagation()}
      >
        {context.length > 0 && (
          <>
            {context}
            <Divider />
          </>
        )}
        {button("duplicate", <Copy aria-hidden />)}
        {button("copyStyle", <Paintbrush aria-hidden />)}
        {button("pasteStyle", <ClipboardPaste aria-hidden />)}
        <Divider />
        <IconButton
          ref={triggers.transparency}
          label="Transparency"
          title={targets.reason ?? "Transparency"}
          onClick={() => toggle("transparency")}
          unavailable={targets.reason}
          popup="dialog"
          expanded={open === "transparency"}
          controls={open === "transparency" ? ids.transparency : undefined}
        >
          <Blend aria-hidden />
        </IconButton>
        {button("toggleLock", lockLabel === "Unlock" ? <LockOpen aria-hidden /> : <Lock aria-hidden />)}
        <IconButton
          ref={triggers.arrange}
          label="Arrange"
          title="Arrange"
          onClick={() => toggle("arrange")}
          popup="dialog"
          expanded={open === "arrange"}
          controls={open === "arrange" ? ids.arrange : undefined}
        >
          <Layers aria-hidden />
        </IconButton>
        <Divider />
        {button("delete", <Trash2 aria-hidden />)}
        {/* The press already closes an open menu (outside click); remember that so the click does not open it again. */}
        <span
          className="flex"
          onPointerDownCapture={() => {
            moreWasOpen.current = moreAt !== null;
          }}
        >
          <IconButton
            ref={more}
            label="More layer actions"
            popup="menu"
            expanded={moreAt !== null}
            controls={moreAt ? ids.more : undefined}
            onClick={() => {
              if (moreWasOpen.current) return;
              const r = more.current!.getBoundingClientRect();
              setOpen(null);
              setMoreAt({ x: r.left, y: r.bottom + 6 });
            }}
          >
            <Ellipsis aria-hidden />
          </IconButton>
        </span>
        {open === "transparency" && (
          <Popover id={ids.transparency} label="Transparency" anchor={triggers.transparency.current} onClose={close}>
            <div className="w-[220px] p-2">
              <Slider label="Transparency" value={opacity} min={0} max={1} step={0.01} onChange={setOpacity} />
            </div>
          </Popover>
        )}
        {open === "arrange" && (
          <Popover id={ids.arrange} label="Arrange" anchor={triggers.arrange.current} onClose={close}>
            <div className="flex flex-col gap-1.5 p-1">
              {state.selection.length > 1 && (
                <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-muted">
                  <span>Align to</span>
                  <div role="group" aria-label="Align target" className="flex rounded-md bg-field p-0.5">
                    <button
                      type="button"
                      aria-pressed={!alignToPage}
                      onClick={() => setAlignToPage(false)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-muted aria-pressed:bg-(--seg) aria-pressed:text-text"
                    >
                      Selection
                    </button>
                    <button
                      type="button"
                      aria-pressed={alignToPage}
                      onClick={() => setAlignToPage(true)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-muted aria-pressed:bg-(--seg) aria-pressed:text-text"
                    >
                      Page
                    </button>
                  </div>
                </div>
              )}
              {ARRANGE_ROWS.map((row) => (
                <div key={row.name} role="group" aria-label={row.name} className="flex gap-1">
                  {row.buttons.map(({ id, icon }) => {
                    const edge = row.name === "Align" ? (id.slice(5).toLowerCase() as AlignEdge) : null;
                    const toPage = edge !== null && alignToPage && state.selection.length > 1;
                    const run = toPage ? () => void alignSelection(core, edge, "artboard") : acts[id].run;
                    const unavailable = toPage ? undefined : acts[id].disabled;
                    return (
                      <IconButton key={id} label={acts[id].label} title={toPage ? `${acts[id].label} to page` : actionTitle(acts[id], mac)} onClick={run} unavailable={unavailable}>
                        {icon}
                      </IconButton>
                    );
                  })}
                </div>
              ))}
            </div>
          </Popover>
        )}
      </div>

      <ContextMenu
        id={ids.more}
        at={moreAt}
        items={toMenuItems(acts, CONTEXT_LAYOUTS.node, mac)}
        onClose={() => {
          // Closed from the keyboard or by choosing an item: focus goes back to the button, not to the page.
          if (document.activeElement?.closest("[role=menu]")) more.current?.focus();
          setMoreAt(null);
        }}
      />
    </>
  );
}

const Divider = () => <div aria-hidden className="mx-0.5 h-5 w-px bg-line" />;

/** A toolbar button with its name written next to the icon, for the tools that fit what is selected. */
function LabelButton({ label, icon, onClick, disabled }: { label: string; icon: ReactNode; onClick: () => void; disabled?: string }) {
  return (
    <button
      type="button"
      title={disabled ?? label}
      aria-disabled={disabled !== undefined || undefined}
      onClick={disabled === undefined ? onClick : undefined}
      className="flex h-8 flex-none items-center gap-1.5 rounded-lg px-2 text-[13px] text-text hover:bg-field aria-disabled:opacity-35 aria-disabled:hover:bg-transparent [&_svg]:size-4"
    >
      {icon}
      {label}
    </button>
  );
}

/**
 * A small panel under (or above) its button. It sits in the page body so the canvas edge never clips it. An outside press or Tab away
 * closes it. `onClose` gets `returnFocus`: true only when focus was inside the panel and must go back to the trigger.
 */
function Popover({
  id,
  label,
  anchor,
  onClose,
  children,
}: {
  id: string;
  label: string;
  anchor: HTMLElement | null;
  onClose: (returnFocus: boolean) => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;

  // Placed again on every render, so it follows the toolbar when the canvas pans or zooms.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el || !anchor) return;
    const p = placePopover(anchor.getBoundingClientRect(), { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
  });

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>("input, button")?.focus();
    const away = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor?.contains(target)) latestClose.current(false);
    };
    const resize = () => latestClose.current(panel.current?.contains(document.activeElement) ?? false);
    document.addEventListener("pointerdown", away);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("resize", resize);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={panel}
      id={id}
      role="dialog"
      aria-label={label}
      className="glass-panel fixed z-50 rounded-xl p-1.5"
      style={{ left: 0, top: 0 }}
      onBlur={(e) => {
        // Tab moved focus out of the panel (and not onto its own button).
        const next = e.relatedTarget as Node | null;
        if (next && !panel.current?.contains(next) && !anchor?.contains(next)) latestClose.current(false);
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
