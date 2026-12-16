"use client";

import type { Editor } from "@vash/engine";
import { Hand, MousePointer2, PenLine } from "lucide-react";
import { Segmented } from "./fields";

/** The pointer tool: `select`, `hand` or `draw`. Derived from the engine's setter so the web does not repeat the union. */
export type PointerTool = Parameters<Editor["setTool"]>[0];

/** Select, Hand or Draw: what a drag on the canvas does. Holding Space pans in any mode. */
export function ToolSwitch({ tool, onChange }: { tool: PointerTool; onChange: (tool: PointerTool) => void }) {
  return (
    <Segmented<PointerTool>
      name="Tool"
      value={tool}
      options={[
        { value: "select", label: "Select", icon: <MousePointer2 aria-hidden /> },
        { value: "hand", label: "Hand", icon: <Hand aria-hidden /> },
        { value: "draw", label: "Draw", icon: <PenLine aria-hidden /> },
      ]}
      onChange={onChange}
    />
  );
}
