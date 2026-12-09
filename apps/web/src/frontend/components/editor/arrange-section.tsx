import { movableLayers, resetRotation, rotateNodes, type Command, type EditorCore, type EditorState } from "@vash/engine";
import { RotateCcw, RotateCw } from "lucide-react";
import { IconButton } from "./icon-button";

/** Quarter turns and a rotation reset for the selected layers, in the Arrange section. Locked layers are skipped by the engine. */
export function RotateRow({ state, core }: { state: EditorState; core: EditorCore }) {
  const { doc, selection } = state;
  const none = movableLayers(doc, selection).length === 0;
  const run = (command: Command | null) => {
    if (command) core.dispatch(command);
  };

  return (
    <div role="group" aria-label="Rotate" className="flex items-center gap-1">
      <IconButton label="Rotate left" disabled={none} onClick={() => run(rotateNodes(doc, selection, -90))}>
        <RotateCcw aria-hidden />
      </IconButton>
      <IconButton label="Rotate right" disabled={none} onClick={() => run(rotateNodes(doc, selection, 90))}>
        <RotateCw aria-hidden />
      </IconButton>
      <button
        type="button"
        disabled={none}
        onClick={() => run(resetRotation(doc, selection))}
        className="h-8 rounded-lg px-2 text-xs text-text hover:bg-field disabled:opacity-35 disabled:hover:bg-transparent"
      >
        Reset rotation
      </button>
    </div>
  );
}
