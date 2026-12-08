"use client";

import { aabb, apply, ROTATE_OFFSET, selectionFrame, toScreen, type Editor, type EditorState } from "@vash/engine";
import { Copy, Crop, Group, Image as ImageIcon, MoreHorizontal, SlidersHorizontal, Trash2, Type, Ungroup } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Action, ActionId } from "./editor-actions";

const GAP = 12;
const EDGE = 8;

/** Where the toolbar goes: centred above the selection (clear of the rotate handle), else below it, kept inside the view. */
function placement(state: EditorState, view: { width: number; height: number }, size: { width: number; height: number }) {
  const f = selectionFrame(state.doc, state.selection);
  if (!f) return null;
  const w = f.width / 2;
  const h = f.height / 2;
  const box = aabb([-w, w].flatMap((x) => [-h, h].map((y) => toScreen(state.viewport, apply(f.matrix, { x, y })))));
  const above = box.minY - ROTATE_OFFSET - GAP - size.height;
  const below = box.maxY + GAP;
  const top = above >= EDGE ? above : below + size.height <= view.height - EDGE ? below : EDGE;
  const centre = (box.minX + box.maxX) / 2;
  const left = Math.min(Math.max(centre - size.width / 2, EDGE), Math.max(EDGE, view.width - EDGE - size.width));
  return { left, top };
}

function ToolButton({ label, icon, onClick, disabled, showLabel = false }: { label: string; icon: ReactNode; onClick: (el: HTMLButtonElement) => void; disabled?: string; showLabel?: boolean }) {
  return (
    <button
      type="button"
      aria-label={showLabel ? undefined : label}
      title={disabled ?? label}
      disabled={disabled !== undefined}
      onClick={(e) => onClick(e.currentTarget)}
      className="flex h-8 flex-none items-center gap-1.5 rounded-lg px-2 text-[13px] text-text hover:bg-field disabled:opacity-35 disabled:hover:bg-transparent [&_svg]:size-4"
    >
      {icon}
      {showLabel && label}
    </button>
  );
}

/**
 * A small glass toolbar floating over the canvas above the selection, with the actions that fit what is
 * selected. Hidden while dragging, typing or moving a photo, so it never covers the work.
 */
export function SelectionToolbar({
  editor,
  state,
  actions,
  onPhotos,
  onFilters,
  onMore,
}: {
  editor: Editor;
  state: EditorState;
  actions: Record<ActionId, Action>;
  onPhotos: () => void;
  onFilters: () => void;
  onMore: (at: { x: number; y: number }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 40 });
  const [view, setView] = useState({ width: 0, height: 0 });
  const hidden = state.selection.length === 0 || state.dragging || state.editing !== null || state.cropping !== null;
  const single = state.selection.length === 1 ? state.doc.nodes[state.selection[0]!] : undefined;

  // Its width depends on the buttons shown, and the canvas area can resize, so both are measured after each render.
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const { width, height } = el.getBoundingClientRect();
    if (width !== size.width || height !== size.height) setSize({ width, height });
    if (parent.clientWidth !== view.width || parent.clientHeight !== view.height) setView({ width: parent.clientWidth, height: parent.clientHeight });
  });

  if (hidden) return null;
  const at = placement(state, view, size);
  if (!at) return null;

  const run = (a: Action) => () => a.run();
  const core = editor.core;

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Selected layer"
      className="glass-panel absolute z-10 flex h-10 items-center gap-0.5 rounded-xl px-1"
      // Hidden for the one frame before it has been measured, so it never jumps into place.
      style={{ left: at.left, top: at.top, visibility: size.width && view.width ? "visible" : "hidden" }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {single?.type === "text" && <ToolButton showLabel label="Edit text" icon={<Type aria-hidden />} onClick={() => core.startTextEdit(single.id)} />}
      {single?.type === "frame" && (
        <>
          <ToolButton showLabel label={single.content ? "Replace photo" : "Add photo"} icon={<ImageIcon aria-hidden />} onClick={onPhotos} />
          {single.content && (
            <>
              <ToolButton showLabel label="Adjust" icon={<Crop aria-hidden />} onClick={() => core.startCrop(single.id)} />
              <ToolButton showLabel label="Filters" icon={<SlidersHorizontal aria-hidden />} onClick={onFilters} />
            </>
          )}
        </>
      )}
      {state.selection.length > 1 && <ToolButton showLabel label="Group" icon={<Group aria-hidden />} onClick={run(actions.group)} disabled={actions.group.disabled} />}
      {single?.type === "group" && <ToolButton showLabel label="Ungroup" icon={<Ungroup aria-hidden />} onClick={run(actions.ungroup)} disabled={actions.ungroup.disabled} />}
      {(single?.type === "text" || single?.type === "frame" || single?.type === "group" || state.selection.length > 1) && <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />}
      <ToolButton label="Duplicate" icon={<Copy aria-hidden />} onClick={run(actions.duplicate)} disabled={actions.duplicate.disabled} />
      <ToolButton label="Delete" icon={<Trash2 aria-hidden />} onClick={run(actions.delete)} disabled={actions.delete.disabled} />
      <ToolButton
        label="More"
        icon={<MoreHorizontal aria-hidden />}
        onClick={(el) => {
          const r = el.getBoundingClientRect();
          onMore({ x: r.left, y: r.bottom + 4 });
        }}
      />
    </div>
  );
}
