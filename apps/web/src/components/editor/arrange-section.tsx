import { alignNodes, distributeNodes, flipNodes, movableLayers, resetRotation, rotateNodes, type AlignEdge, type Command, type EditorCore, type EditorState } from "@vash/engine";
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, type LucideIcon } from "lucide-react";
import { Section } from "./fields";
import { IconButton } from "./icon-button";

const ALIGN: { edge: AlignEdge; label: string; icon: LucideIcon }[] = [
  { edge: "left", label: "Align left", icon: AlignStartVertical },
  { edge: "center-x", label: "Align horizontal centres", icon: AlignCenterVertical },
  { edge: "right", label: "Align right", icon: AlignEndVertical },
  { edge: "top", label: "Align top", icon: AlignStartHorizontal },
  { edge: "center-y", label: "Align vertical centres", icon: AlignCenterHorizontal },
  { edge: "bottom", label: "Align bottom", icon: AlignEndHorizontal },
];

/** Canvas arrangement tools for the selected layers. Locked layers are skipped by the engine. */
export function ArrangeSection({ state, core }: { state: EditorState; core: EditorCore }) {
  const { doc, selection } = state;
  const count = movableLayers(doc, selection).length;
  const run = (command: Command | null) => {
    if (command) core.dispatch(command);
  };

  return (
    <Section title="Arrange">
      <div className="flex flex-wrap gap-1">
        {ALIGN.map(({ edge, label, icon: Icon }) => (
          <IconButton
            key={edge}
            label={label}
            disabled={count === 0}
            onClick={() => run(alignNodes(doc, selection, edge, count === 1 ? "artboard" : "selection"))}
          >
            <Icon aria-hidden />
          </IconButton>
        ))}
      </div>
      {count === 1 && <p className="text-xs text-muted">With one layer selected, alignment is to the design.</p>}
      <div className="flex flex-wrap gap-1">
        <IconButton label="Distribute horizontally" disabled={count < 3} onClick={() => run(distributeNodes(doc, selection, "x"))}>
          <AlignHorizontalSpaceAround aria-hidden />
        </IconButton>
        <IconButton label="Distribute vertically" disabled={count < 3} onClick={() => run(distributeNodes(doc, selection, "y"))}>
          <AlignVerticalSpaceAround aria-hidden />
        </IconButton>
      </div>
      <div className="flex flex-wrap gap-1">
        <IconButton label="Flip horizontally" disabled={count === 0} onClick={() => run(flipNodes(doc, selection, "x"))}>
          <FlipHorizontal2 aria-hidden />
        </IconButton>
        <IconButton label="Flip vertically" disabled={count === 0} onClick={() => run(flipNodes(doc, selection, "y"))}>
          <FlipVertical2 aria-hidden />
        </IconButton>
        <IconButton label="Rotate left" disabled={count === 0} onClick={() => run(rotateNodes(doc, selection, -90))}>
          <RotateCcw aria-hidden />
        </IconButton>
        <IconButton label="Rotate right" disabled={count === 0} onClick={() => run(rotateNodes(doc, selection, 90))}>
          <RotateCw aria-hidden />
        </IconButton>
        <button
          type="button"
          disabled={count === 0}
          onClick={() => run(resetRotation(doc, selection))}
          className="h-8 rounded-lg px-2 text-xs text-text hover:bg-field disabled:opacity-35 disabled:hover:bg-transparent"
        >
          Reset rotation
        </button>
      </div>
    </Section>
  );
}
