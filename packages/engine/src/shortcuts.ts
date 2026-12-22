import type { BooleanOp } from "./boolean";
import type { Command } from "./commands";
import { combineSelection, copyStyleOfSelection, duplicateSelection, groupSelection, pasteStyleToSelection, reorderSelection, toggleLockSelection, ungroupSelection } from "./edit-ops";
import type { EditorCore } from "./editor-core";
import type { Tool } from "./interaction";
import { maskSelection } from "./layer-ops";
import { selectInvert } from "./layout-ops";

/** A key press; `mod` is ⌘ on macOS and Ctrl elsewhere. */
export interface KeyInput {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

const NUDGE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Ctrl/Cmd+Alt + U, S, I or E: union, subtract, intersect or exclude the selected shapes. */
const COMBINE_KEYS: Record<string, BooleanOp> = { u: "union", s: "subtract", i: "intersect", e: "exclude" };

/**
 * Editor shortcuts. Returns true when the key was used (the caller then prevents the browser default).
 * `setTool` is the pointer tool setter; without it the tool keys (V, H) are not handled.
 */
export function handleKey(core: EditorCore, e: KeyInput, setTool?: (tool: Tool) => void): boolean {
  const { selection, doc } = core.getState();
  const k = e.key.toLowerCase();

  if (e.mod && k === "z") {
    if (e.shift) core.redo();
    else core.undo();
    return true;
  }
  if (e.mod && e.shift && k === "y") {
    core.setChrome({ wireframe: !core.getState().wireframe });
    return true;
  }
  if (e.mod && e.shift && k === "i") {
    selectInvert(core);
    return true;
  }
  if (e.mod && k === "y") {
    core.redo();
    return true;
  }
  if (e.mod && k === "a") {
    core.select(doc.root);
    return true;
  }
  // With nothing selected these still count as used, so the browser's bookmark (D) and find (G) stay quiet.
  if (e.mod && !e.alt && k === "d" && !e.shift) {
    duplicateSelection(core);
    return true;
  }
  if (e.mod && !e.alt && k === "g") {
    if (e.shift) ungroupSelection(core);
    else groupSelection(core);
    return true;
  }
  // Layer order. With Shift held, a US keyboard reports "}" and "{" for the bracket keys.
  if (e.mod && !e.alt && (k === "]" || k === "}")) {
    reorderSelection(core, e.shift ? "front" : "forward");
    return true;
  }
  if (e.mod && !e.alt && (k === "[" || k === "{")) {
    reorderSelection(core, e.shift ? "back" : "backward");
    return true;
  }
  if (e.alt && e.shift && !e.mod && k === "l") {
    toggleLockSelection(core);
    return true;
  }
  if (e.mod && e.alt && !e.shift && k === "c") {
    copyStyleOfSelection(core);
    return true;
  }
  if (e.mod && e.alt && !e.shift && k === "v") {
    pasteStyleToSelection(core);
    return true;
  }
  if (e.mod && e.alt && !e.shift && k === "m") {
    maskSelection(core);
    return true;
  }
  const combine = e.mod && e.alt && !e.shift ? COMBINE_KEYS[k] : undefined;
  if (combine) {
    combineSelection(core, combine);
    return true;
  }
  // Tool keys work with or without a selection. Ctrl, Cmd and Alt combinations are left alone.
  if (setTool && !e.mod && !e.alt && !e.shift && (k === "v" || k === "h" || k === "b" || k === "p" || k === "i")) {
    setTool(k === "v" ? "select" : k === "h" ? "hand" : k === "b" ? "draw" : k === "p" ? "pen" : "eyedropper");
    return true;
  }
  if (e.key === "Escape") {
    if (selection.length === 0) return false;
    core.select([]);
    return true;
  }
  if (selection.length === 0) return false;

  if (e.key === "Enter" && !e.mod && selection.length === 1 && doc.nodes[selection[0]!]?.type === "text") {
    core.startTextEdit(selection[0]!);
    return true;
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    core.dispatch({ type: "batch", commands: selection.map((id): Command => ({ type: "delete", id })) });
    return true;
  }
  const nudge = NUDGE[e.key];
  // Arrow keys move by the editor's nudge step (a preference), ten times that with Shift.
  if (nudge) return core.nudgeSelection(nudge, e.shift);
  return false;
}
