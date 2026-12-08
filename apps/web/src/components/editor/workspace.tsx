"use client";

import { createEditor, hitTest, toWorld, topLevelOf, type Editor, type EditorState } from "@vash/engine";
import { parseDoc, type Doc } from "@vash/schema";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useEditorPrefs } from "@/lib/editor-prefs";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { GlassSurface } from "@/components/ui/glass-surface";
import { useToast } from "@/components/ui/toast";
import { duplicateDesign, getDesign, saveDesign, saveDesignAsCopy, type Design } from "@/lib/api";
import { copyLocalDesign, localDesigns } from "@/lib/local-designs";
import { createAutosaver, type Autosaver, type SaveStatus } from "@/lib/autosave";
import { createImageLoader } from "@/lib/images";
import { ArtboardGlow } from "./artboard-glow";
import { BottomBar } from "./bottom-bar";
import { DesignInfoDialog } from "./design-info-dialog";
import { ContextMenu } from "./context-menu";
import { buildActions, CONTEXT_LAYOUTS, toMenuItems, type ActionHost } from "./editor-actions";
import { EditorHeader } from "./editor-header";
import { Segmented } from "./fields";
import { InsertRail, type InsertTab } from "./insert-rail";
import { SelectionToolbar } from "./selection-toolbar";
import { SaveToAccount } from "./save-to-account";
import { TimelineBar, type PlayerHandle } from "./timeline-bar";
import { VideoExportPopover } from "./video-export-popover";
import { usePhotoDrop } from "./use-photo-drop";
import { LayersPanel } from "./layers-panel";
import { MoveDialog } from "./move-dialog";
import { PreferencesDialog } from "./preferences-dialog";
import { FILTERS_SECTION_ID, PropertiesPanel } from "./properties-panel";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { TextEditor } from "./text-editor";
import { useClipboard } from "./use-clipboard";
import { useFullscreen } from "./use-fullscreen";
// Self-hosted allowlisted fonts, loaded only on the editor route.
import "./fonts.css";

const NO_EDITOR = { subscribe: () => () => {}, get: () => null };

function useEditorState(editor: Editor | null): EditorState | null {
  return useSyncExternalStore(editor ? editor.subscribe : NO_EDITOR.subscribe, editor ? editor.getState : NO_EDITOR.get, NO_EDITOR.get);
}

/** Saves a design kept on this device; versions count up locally so the autosaver works the same. */
const saveLocal = (id: string) => async (doc: Doc, version: number) => {
  await localDesigns.put({ id, doc, version: version + 1, updatedAt: new Date().toISOString() });
  return version + 1;
};

export function Workspace({ design, local = false }: { design: Design; local?: boolean }) {
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLCanvasElement>(null);
  const playerHandle = useRef<PlayerHandle>(null);
  const saver = useRef<Autosaver<Doc> | null>(null);
  const [media, setMedia] = useState<ReturnType<typeof createImageLoader> | null>(null);
  // Counts media loads, so scene thumbnails redraw once their photos and clips arrive.
  const [mediaLoaded, setMediaLoaded] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [status, setStatus] = useState<SaveStatus>("saved");
  // Written where the status is produced, so async code that resumes after `flush()` sees it before React re-renders.
  const statusRef = useRef<SaveStatus>("saved");
  const [panel, setPanel] = useState<"properties" | "layers">("properties");
  const [rail, setRail] = useState<InsertTab | null>(null);
  const [conflictOpen, setConflictOpen] = useState(true);
  const [conflictBusy, setConflictBusy] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const state = useEditorState(editor);
  const toast = useToast();
  const clipboard = useClipboard(editor);
  const fullscreen = useFullscreen();
  const [infoOpen, setInfoOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefs = useEditorPrefs();
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; onLayer: boolean } | null>(null);
  const [panelsHidden, setPanelsHidden] = useState(false);
  const [savedAt, setSavedAt] = useState(design.updatedAt);
  const [folderId, setFolderId] = useState(design.folderId);
  const mac = useMemo(() => typeof navigator !== "undefined" && navigator.platform.startsWith("Mac"), []);

  useEffect(() => {
    // Photos load in the background; the canvas redraws as each arrives.
    let e: Editor | null = null;
    const images = createImageLoader(
      () => e?.invalidate(),
      () => setMediaLoaded((n) => n + 1),
    );
    e = createEditor({ container: container.current!, scene: scene.current!, overlay: overlay.current!, doc: design.doc, image: images.image, imagesReady: images.ready });
    setEditor(e);
    setMedia(images);
    const s = createAutosaver<Doc>({
      version: design.version,
      delayMs: 1500,
      retryMs: 5000,
      save: local ? saveLocal(design.id) : (doc, v) => saveDesign(design.id, doc, v),
      onStatus: (st) => {
        statusRef.current = st;
        setStatus(st);
      },
    });
    saver.current = s;
    let last = e.getState().doc;
    const off = e.subscribe(() => {
      const doc = e.getState().doc;
      if (doc !== last) {
        last = doc;
        s.change(doc);
      }
    });
    const warn = (ev: BeforeUnloadEvent) => {
      if (s.dirty) ev.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    // Back from signing in (or from another tab): try the pending save again.
    const resume = () => {
      if (document.visibilityState === "visible" && s.dirty) void s.flush();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", resume);
      off();
      // Leaving within the app: send whatever is pending, then stop.
      void s.flush().finally(() => s.dispose());
      e.destroy();
      images.dispose();
    };
  }, [design, local]);

  // Snapping, nudge step, grid and safe area come from this browser's editor preferences.
  useEffect(() => {
    editor?.setPrefs(prefs);
  }, [editor, prefs]);

  const photoDrop = usePhotoDrop(editor);

  // Refusals ("Layout locked by the template.") and other engine messages show as a toast, then clear.
  const notice = state?.notice ?? null;
  useEffect(() => {
    if (!notice || !editor) return;
    toast({ message: notice, duration: 3500 });
    editor.core.setChrome({ notice: null });
  }, [notice, editor, toast]);

  // A new conflict always shows the dialog again.
  useEffect(() => {
    if (status !== "conflict") return;
    setConflictOpen(true);
    setConflictError(null);
  }, [status]);

  /** Runs a conflict action, keeping the dialog open with the reason if it fails. */
  async function resolving(action: () => Promise<void>) {
    setConflictBusy(true);
    setConflictError(null);
    try {
      await action();
    } catch (err) {
      setConflictError(err instanceof Error ? err.message : "That didn’t work. Try again.");
    } finally {
      setConflictBusy(false);
    }
  }

  const reloadTheirs = () =>
    resolving(async () => {
      if (!editor || !saver.current) return;
      const fresh = await getDesign(design.id);
      // The same validation as on first open; never hand the engine a malformed document.
      const parsed = parseDoc(fresh.doc, { kind: "design" });
      if (!parsed.ok) throw new Error("The newer version couldn’t be opened. Keep yours as a copy instead.");
      editor.core.endTextEdit(false);
      editor.core.history.reset(parsed.doc);
      saver.current.reset(fresh.version);
    });

  const keepMineAsCopy = () =>
    resolving(async () => {
      if (!editor) return;
      const doc = editor.getState().doc;
      const { id } = await saveDesignAsCopy(doc, `Copy of ${doc.meta.title}`.slice(0, 120));
      saver.current?.reset(saver.current.version);
      router.push(`/edit/${id}`);
    });

  // When a save finishes, "Last saved" in Design info moves on.
  const wasSaved = useRef(true);
  useEffect(() => {
    if (status === "saved" && !wasSaved.current) setSavedAt(new Date().toISOString());
    wasSaved.current = status === "saved";
  }, [status]);

  const saveInProgress = () => statusRef.current === "saving" || statusRef.current === "unsaved";

  /** Saves now. `flush` never throws and returns at once if a save is already running, so a leftover `dirty` needs the status to tell progress from failure. */
  async function saveNow() {
    const s = saver.current;
    if (!s) return;
    await s.flush();
    const message = !s.dirty ? "All changes saved." : saveInProgress() ? "Saving your changes." : "Not saved yet. The status at the top shows why.";
    toast({ message, duration: 3000 });
  }

  async function makeCopy() {
    const s = saver.current;
    try {
      if (s?.dirty) await s.flush();
      if (s?.dirty) {
        toast({
          message: saveInProgress()
            ? "Your latest changes are still saving. Try again in a moment."
            : "Your latest changes could not be saved, so the copy would miss them. Check the status at the top.",
        });
        return;
      }
      // A design kept in this browser is copied in this browser.
      const copy = local ? await copyLocalDesign(localDesigns, design.id) : await duplicateDesign(design.id);
      router.push(`/edit/${copy.id}`);
    } catch (err) {
      toast({ message: err instanceof Error ? err.message : "Couldn’t make a copy. Try again." });
    }
  }

  // Ctrl+S saves and keeps the browser's Save dialog away.
  const save = useRef(saveNow);
  save.current = saveNow;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((mac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mac]);

  // Escape brings hidden panels back.
  useEffect(() => {
    if (!panelsHidden) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanelsHidden(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelsHidden]);

  // Right-click selects the layer under the pointer (unless it is already selected) and opens the menu.
  useEffect(() => {
    const el = overlay.current;
    if (!el || !editor) return;
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      editor.core.endTextEdit(true);
      const rect = el.getBoundingClientRect();
      const s = editor.getState();
      const hit = hitTest(s.doc, toWorld(s.viewport, { x: e.clientX - rect.left, y: e.clientY - rect.top }));
      if (hit) {
        const top = topLevelOf(s.doc, hit);
        if (!s.selection.includes(hit) && !s.selection.includes(top)) editor.core.select([top]);
      } else {
        editor.core.select([]);
      }
      setMenuAt({ x: e.clientX, y: e.clientY, onLayer: hit !== null });
    };
    el.addEventListener("contextmenu", onContext);
    return () => el.removeEventListener("contextmenu", onContext);
  }, [editor]);

  // The canvas area changes size when panels hide or fullscreen starts: fit once the layout has settled.
  useEffect(() => {
    if (!editor) return;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => editor.fit()));
    return () => cancelAnimationFrame(frame);
  }, [editor, panelsHidden, fullscreen.active]);

  const host: ActionHost = {
    panelsHidden,
    canFullscreen: fullscreen.supported,
    local,
    copy: () => void clipboard.copy(),
    cut: () => void clipboard.cut(),
    paste: () => void clipboard.paste(),
    newDesign: () => router.push("/home#create"),
    open: () => router.push("/designs"),
    makeCopy: () => void makeCopy(),
    rename: () => setRenaming(true),
    moveToFolder: () => setMoveOpen(true),
    designInfo: () => setInfoOpen(true),
    save: () => void saveNow(),
    download: () => setExportOpen(true),
    zoomIn: () => editor?.zoomTo(editor.getState().viewport.zoom * 1.25),
    zoomOut: () => editor?.zoomTo(editor.getState().viewport.zoom / 1.25),
    fit: () => editor?.fit(),
    fullscreen: () => void fullscreen.toggle().catch(() => toast({ message: "Fullscreen isn’t available right now." })),
    togglePanels: () => setPanelsHidden((hidden) => !hidden),
    shortcuts: () => setShortcutsOpen(true),
    preferences: () => setPrefsOpen(true),
  };
  const actions = state && editor ? buildActions(state, editor.core, host) : null;

  /** Opens Properties and brings the Filters section into view, with focus on its first control. */
  function showFilters() {
    setPanelsHidden(false);
    setPanel("properties");
    // After React has shown the Properties panel (a click's state update renders before timers run).
    setTimeout(() => {
      const section = document.getElementById(FILTERS_SECTION_ID);
      if (!section) return;
      // An instant jump: a smooth scroll is cut short by the focus change and by re-renders.
      section.scrollIntoView({ block: "start" });
      section.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true });
    });
  }

  const zoom = state?.viewport.zoom ?? 1;
  const artboard = state?.doc.artboard ?? design.doc.artboard;

  return (
    <main className="pasteboard flex h-svh flex-col gap-2 overflow-hidden p-2 text-text">
      <EditorHeader
        editor={editor}
        doc={state?.doc ?? design.doc}
        canUndo={state?.canUndo ?? false}
        canRedo={state?.canRedo ?? false}
        status={status}
        local={local}
        onRetry={() => void saver.current?.flush()}
        onResolve={() => setConflictOpen(true)}
        exportOpen={exportOpen}
        onExportOpenChange={setExportOpen}
        renaming={renaming}
        onRenamingChange={setRenaming}
        actions={actions}
        mac={mac}
        saveToAccount={local ? <SaveToAccount id={design.id} saver={saver} /> : null}
        exportControl={
          (state?.doc ?? design.doc).video ? (
            <VideoExportPopover editor={editor} doc={state?.doc ?? design.doc} media={media} player={playerHandle} open={exportOpen} onOpenChange={setExportOpen} />
          ) : undefined
        }
      />

      <div className="flex min-h-0 flex-1 gap-2">
        {!panelsHidden && <InsertRail editor={editor} video={!!state?.doc.video} getPlayheadMs={() => playerHandle.current?.timeMs() ?? 0} open={rail} onOpenChange={setRail} />}
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div ref={container} {...photoDrop} className="relative min-h-0 flex-1 overflow-hidden rounded-[20px]">
            {state && <ArtboardGlow scene={scene} viewport={state.viewport} size={artboard} version={state.doc} />}
            <canvas ref={scene} className="absolute inset-0" aria-hidden />
            <canvas ref={overlay} className="absolute inset-0 touch-none" aria-label="Design canvas. Use the Layers panel to select layers with the keyboard." />
            {/* The video as it plays, with transitions; shown only while playing or scrubbing. */}
            <canvas ref={player} className="pointer-events-none invisible absolute inset-0 size-full" aria-hidden />
            {state && editor && <TextEditor editor={editor} state={state} />}
            {state && editor && actions && (
              <SelectionToolbar
                editor={editor}
                state={state}
                actions={actions}
                onPhotos={() => {
                  setPanelsHidden(false);
                  setRail("photos");
                }}
                onFilters={showFilters}
                onMore={(at) => setMenuAt({ ...at, onLayer: true })}
              />
            )}
            {panelsHidden && (
              <button type="button" onClick={() => setPanelsHidden(false)} className="glass-btn glass-secondary absolute top-3 right-3 h-8 rounded-lg px-3 text-[13px]">
                <GlassSurface variant="secondary" />
                <span className="glass-label">Show panels</span>
              </button>
            )}
          </div>
          {state?.doc.video && editor && media && <TimelineBar editor={editor} doc={state.doc} media={media} player={player} view={container} handle={playerHandle} loaded={mediaLoaded} />}
          {!panelsHidden && <BottomBar editor={editor} zoom={zoom} size={artboard} actions={actions} />}
        </div>
        {!panelsHidden && (
          <aside className="glass-panel flex w-[288px] flex-none flex-col overflow-hidden rounded-[20px] text-[13px]" aria-label="Design panel">
            <div className="px-4 pt-3.5 pb-3">
              <Segmented
                name="Panel"
                value={panel}
                options={[
                  { value: "properties", label: "Properties" },
                  { value: "layers", label: "Layers" },
                ]}
                onChange={setPanel}
              />
            </div>
            {state && editor && panel === "properties" && (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                <PropertiesPanel state={state} core={editor.core} image={media?.image} />
              </div>
            )}
            {state && editor && panel === "layers" && <LayersPanel state={state} core={editor.core} />}
          </aside>
        )}
      </div>

      <Dialog open={status === "conflict" && conflictOpen} onClose={() => setConflictOpen(false)} title="This design changed in another tab">
        <p className="text-sm text-muted">
          Someone (maybe you, in another tab) saved a newer version. Choose which one to keep. Until you do, your changes here aren&apos;t saved.
        </p>
        {conflictError && (
          <p role="alert" className="text-sm text-danger">
            {conflictError}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setConflictOpen(false)} disabled={conflictBusy}>
            Decide later
          </Button>
          <Button variant="secondary" onClick={() => void keepMineAsCopy()} disabled={conflictBusy}>
            Keep mine as a copy
          </Button>
          <Button onClick={() => void reloadTheirs()} loading={conflictBusy}>
            Reload their version
          </Button>
        </div>
      </Dialog>

      {actions && (
        <ContextMenu
          at={menuAt}
          items={toMenuItems(actions, menuAt?.onLayer ? CONTEXT_LAYOUTS.node : CONTEXT_LAYOUTS.canvas, mac)}
          onClose={() => setMenuAt(null)}
        />
      )}
      {actions && <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} actions={actions} mac={mac} />}
      <PreferencesDialog open={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <DesignInfoDialog open={infoOpen} onClose={() => setInfoOpen(false)} doc={state?.doc ?? design.doc} savedAt={savedAt} />
      <MoveDialog
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        designId={design.id}
        folderId={folderId}
        onMoved={(id, name) => {
          setFolderId(id);
          toast({ message: name ? `Moved to ${name}.` : "Removed from its folder." });
        }}
      />
    </main>
  );
}
