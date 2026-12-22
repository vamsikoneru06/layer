"use client";

import { planPasteStyle, planSelectiveStylePaste, runPlan, type EditorCore } from "@vash/engine";
import type { Node } from "@vash/schema";
import { BookmarkPlus, Component, MessageSquare, Plus, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/frontend/components/ui/button";
import { readLayerNotes, writeLayerNote } from "@/frontend/lib/layer-notes";
import { getSavedComponents, insertSavedComponent, removeSavedComponent, saveNodeComponent, subscribeSavedComponents } from "@/frontend/lib/saved-components";
import { getSavedStyles, removeSavedStyle, saveNodeStyle, stylesForType, subscribeSavedStyles } from "@/frontend/lib/saved-styles";
import { Section } from "./fields";

const EMPTY: ReturnType<typeof getSavedStyles> = [];
const EMPTY_COMPONENTS: ReturnType<typeof getSavedComponents> = [];

/** Per-type style presets saved in this browser, applied to the selected layer in one click. */
export function SavedStylesSection({ node, core, disabled }: { node: Node; core: EditorCore; disabled: boolean }) {
  const all = useSyncExternalStore(subscribeSavedStyles, getSavedStyles, () => EMPTY);
  const items = stylesForType(all, node.type);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const designId = core.doc.id;
  const [prevId, setPrevId] = useState(node.id);
  const [noteText, setNoteText] = useState(() => readLayerNotes(designId)[node.id] ?? "");
  if (prevId !== node.id) {
    setPrevId(node.id);
    setNoteText(readLayerNotes(designId)[node.id] ?? "");
  }

  const commitSave = () => {
    saveNodeStyle(node, name || node.name);
    setName("");
    setNaming(false);
  };

  return (
    <Section title="Saved styles" collapsible defaultOpen={false}>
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
                aria-label={`Paste fill only from ${item.name}`}
                disabled={disabled}
                onClick={() => runPlan(core, planSelectiveStylePaste(core.doc, [node.id], core.mode, item.style, "fill"))}
                className="rounded px-1 py-0.5 text-[10px] font-medium text-muted hover:bg-bg2 hover:text-text disabled:opacity-45"
                title={`Paste fill only from ${item.name}`}
              >
                Fill
              </button>
              <button
                type="button"
                aria-label={`Paste effects only from ${item.name}`}
                disabled={disabled}
                onClick={() => runPlan(core, planSelectiveStylePaste(core.doc, [node.id], core.mode, item.style, "effects"))}
                className="rounded px-1 py-0.5 text-[10px] font-medium text-muted hover:bg-bg2 hover:text-text disabled:opacity-45"
                title={`Paste effects only from ${item.name}`}
              >
                FX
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
      <div className="mt-1 flex flex-col gap-1 border-t-[.5px] border-line pt-2.5">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <MessageSquare aria-hidden className="size-3" />
          Review note (this browser)
        </span>
        <textarea
          rows={2}
          aria-label="Layer review note"
          placeholder="Add a critique or handoff note for this layer…"
          value={noteText}
          onChange={(e) => {
            setNoteText(e.target.value);
            writeLayerNote(designId, node.id, e.target.value);
          }}
          className="w-full resize-none rounded-lg border-[.5px] border-line bg-field px-2 py-1.5 text-[12px] text-text outline-none focus:border-text/40"
        />
      </div>
    </Section>
  );
}

/** Saves and instantiates reusable layer/group components in this browser. */
export function SavedComponentsSection({ node, core }: { node: Node; core: EditorCore }) {
  const items = useSyncExternalStore(subscribeSavedComponents, getSavedComponents, () => EMPTY_COMPONENTS);
  return (
    <Section title="Components" collapsible defaultOpen={false}>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          const saved = saveNodeComponent(core.doc, node.id, node.name);
          if (saved) core.setChrome({ notice: `Saved "${saved.name}" as reusable component.` });
        }}
        icon={<Component aria-hidden className="size-3.5" />}
        className="w-full justify-center"
      >
        Save as component
      </Button>
      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {items.map((item) => (
            <div key={item.id} className="group flex items-center gap-1 rounded-lg bg-field pr-1 transition hover:bg-line">
              <button
                type="button"
                onClick={() => insertSavedComponent(core, item)}
                className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1.5 text-left text-[12px]"
                title={`Insert ${item.name}`}
              >
                <Plus aria-hidden className="size-3 flex-none text-muted" />
                <span className="truncate">{item.name}</span>
              </button>
              <button
                type="button"
                aria-label={`Delete component ${item.name}`}
                onClick={() => removeSavedComponent(item.id)}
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
