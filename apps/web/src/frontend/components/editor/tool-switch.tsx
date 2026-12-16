"use client";

import type { Editor } from "@vash/engine";
import { Hand, MousePointer2, PenLine, PenTool, Pipette } from "lucide-react";
import { Segmented } from "./fields";

/** The pointer tool: `select`, `hand`, `draw`, `pen` or `eyedropper`. Derived from the engine's setter so the web does not repeat the union. */
export type PointerTool = Parameters<Editor["setTool"]>[0];

/** Select, Hand, Draw, Pen or Eyedropper: what a press on the canvas does. Holding Space pans in any mode. */
export function ToolSwitch({ tool, onChange }: { tool: PointerTool; onChange: (tool: PointerTool) => void }) {
  return (
    <Segmented<PointerTool>
      name="Tool"
      value={tool}
      options={[
        { value: "select", label: "Select", icon: <MousePointer2 aria-hidden /> },
        { value: "hand", label: "Hand", icon: <Hand aria-hidden /> },
        { value: "draw", label: "Draw", icon: <PenLine aria-hidden /> },
        { value: "pen", label: "Pen", icon: <PenTool aria-hidden /> },
        { value: "eyedropper", label: "Eyedropper", icon: <Pipette aria-hidden /> },
      ]}
      onChange={onChange}
    />
  );
}
