"use client";

import { EditorPrefsControls } from "@/frontend/components/editor/preferences-dialog";

export function EditorSection() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">Editor</h2>
        <p className="text-sm text-muted">How far the arrow keys move a layer. Saved in this browser only. Grid, guides and snapping are in the editor&apos;s View menu.</p>
      </div>
      <EditorPrefsControls />
    </section>
  );
}
