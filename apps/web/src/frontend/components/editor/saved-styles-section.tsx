"use client";

import { planPasteStyle, runPlan, type EditorCore } from "@vash/engine";
import type { Node } from "@vash/schema";
import { BookmarkPlus, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/frontend/components/ui/button";
import { getSavedStyles, removeSavedStyle, saveNodeStyle, stylesForType, subscribeSavedStyles } from "@/frontend/lib/saved-styles";
import { Section } from "./fields";

const EMPTY: ReturnType<typeof getSavedStyles> = [];

/** Per-type style presets saved in this browser, applied to the selected layer in one click. */
export function SavedStylesSection({ node, core, disabled }: { node: Node; core: EditorCore; disabled: boolean }) {
  const all = useSyncExternalStore(subscribeSavedStyles, getSavedStyles, () => EMPTY);
  const items = stylesForType(all, node.type);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const commitSave = () => {
    saveNodeStyle(node, name || node.name);
    setName("");
    setNaming(false);
  };

  return (
    <Section title="Saved styles">
      {naming ? (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            value={name}
            placeholder={node.name || "Style name"}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitSave();
              if (e.key === "Escape") setNaming(false);
            }}
            className="h-8 min-w-0 flex-1 rounded-lg bg-field px-2.5 text-[12px] text-text outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text"
          />
          <Button size="sm" onClick={commitSave}>
            Save
          </Button>
        </div>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setNaming(true)} icon={<BookmarkPlus aria-hidden className="size-3.5" />} className="w-full justify-center">
          Save current style
        </Button>
      )}
      {items.length === 0 ? (
        <p className="text-[12px] text-muted">Save a look here to reuse it on other {node.type} layers.</p>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {items.map((item) => (
            <div key={item.id} className="group flex items-center gap-1 rounded-lg bg-field pr-1 transition hover:bg-line">
              <button
                type="button"
                disabled={disabled}
                onClick={() => runPlan(core, planPasteStyle(core.doc, [node.id], core.mode, item.style))}
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-[12px] disabled:opacity-45"
                title={`Apply ${item.name}`}
              >
                <span aria-hidden className="size-3.5 flex-none rounded border border-line" style={{ backgroundColor: item.previewColor }} />
                <span className="truncate">{item.name}</span>
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.name}`}
                onClick={() => removeSavedStyle(item.id)}
                className="flex size-5 flex-none items-center justify-center rounded text-muted opacity-60 hover:bg-bg2 hover:text-text hover:opacity-100"
              >
                <X aria-hidden className="size-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
