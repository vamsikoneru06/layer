"use client";

import { EditorPrefsControls } from "@/components/editor/preferences-dialog";

export function EditorSection() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">Editor</h2>
        <p className="text-sm text-muted">How the design editor snaps, nudges and shows guides. Saved in this browser only.</p>
      </div>
      <EditorPrefsControls />
    </section>
  );
}
