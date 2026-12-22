"use client";

import { applyOccasionTemplateToDoc, copiedStyleOf, createEditor, hitTest, renderDoc, resizeDesign, safeAreaGuides, toWorld, topLevelOf, ZOOM_MAX, ZOOM_MIN, type Editor, type EditorState, type Measure, type SafeAreaPreset, type Viewport } from "@vash/engine";
import { pushRecent } from "@/frontend/lib/design-colors";
import { parseDoc, type Doc } from "@vash/schema";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { useEditorPrefs } from "@/frontend/lib/editor-prefs";
import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { useToast } from "@/frontend/components/ui/toast";
import { ApiError, createPage, deletePage, duplicateDesign, getDesign, getPage, listPages, restoreVersion, saveDesign, saveDesignAsCopy, savePage, uploadDesignThumbnail, type Design, type PageItem } from "@/frontend/lib/api";
import { designPhotoLookup, pollLive, type Here } from "@/frontend/lib/collab";
import { mergeDocs } from "@/frontend/lib/merge";
import { addGuide, loadGuides, loadView, moveGuide, removeGuide, saveGuides, saveView, toDesign, type GuideAxis, type Guides, type ViewSettings } from "@/frontend/lib/guides";
import { copyLocalDesign, localDesigns } from "@/frontend/lib/local-designs";
import { localPhotoBlob } from "@/frontend/lib/local-photos";
import { createAutosaver, type Autosaver, type SaveStatus } from "@/frontend/lib/autosave";
import { createImageLoader } from "@/frontend/lib/images";
import { createThumbnailer, THUMBNAIL_SIDE, toThumbnail } from "@/frontend/lib/thumbnailer";
import { ArtboardGlow } from "./artboard-glow";
import { BottomBar } from "./bottom-bar";
import { CanvasOverlay } from "./canvas-overlay";
import { ContextMenu } from "./context-menu";
import { buildActions, CONTEXT_LAYOUTS, toMenuItems, type ActionHost } from "./editor-actions";
import { EditorHeader } from "./editor-header";
import { FloatingToolbar } from "./floating-toolbar";
import { Segmented } from "./fields";
import { InsertRail, type InsertTab } from "./insert-rail";
import { Ruler, RULER_THICKNESS } from "./ruler";
import { SaveToAccount } from "./save-to-account";
import { TimelineBar, type PlayerHandle } from "./timeline-bar";
import { VideoExportPopover } from "./video-export-popover";
import { usePhotoDrop } from "./use-photo-drop";
import { lazyDialog, lazyPanel } from "./lazy";
import { LayersPanel } from "./layers-panel";
import { MobileDock, MobileSheetPanel, type MobileSheet } from "./mobile-dock";
import { MoveDialog } from "./move-dialog";
import { PageStrip } from "./page-strip";
import { canAddPage, MAIN_PAGE_ID, previousPageId } from "./page-strip-helpers";
import { FILTERS_SECTION_ID } from "./filters-section";
import { PropertiesPanel } from "./properties-panel";
import { TextEditor } from "./text-editor";
import { DrawPanel, PenPanel } from "./draw-panel";
import { ToolSwitch } from "./tool-switch";
import { useClipboard } from "./use-clipboard";
import { useCompact } from "./use-compact";
import { useElementSize } from "./use-element-size";
import { useFullscreen } from "./use-fullscreen";
import { AlsoHere } from "./also-here";
// Self-hosted allowlisted fonts, loaded only on the editor route.
import "./fonts.css";

// Opened now and then, so their code is fetched when they first open instead of with the editor.
const AuditDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.AuditDialog));
const BarcodeDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.BarcodeDialog));
const BeginnerGuideDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.BeginnerGuideDialog));
const BlobDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.BlobDialog));
const FindReplaceDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.FindReplaceDialog));
const OffsetPathDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.OffsetPathDialog));
const QrDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.QrDialog));
const RepeatDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.RepeatDialog));
const ReplaceColorDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.ReplaceColorDialog));
const ReplaceFontDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.ReplaceFontDialog));
const RoundCornersDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.RoundCornersDialog));
const StudioHubDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.StudioHubDialog));
const SvgImportDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.SvgImportDialog));
const VectorGeneratorDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.VectorGeneratorDialog));
const WordAndMergeDialog = lazyDialog(() => import("./tool-dialogs").then((m) => m.WordAndMergeDialog));
const ShareDialog = lazyDialog(() => import("./share-dialog").then((m) => m.ShareDialog));
const ShortcutsDialog = lazyDialog(() => import("./shortcuts-dialog").then((m) => m.ShortcutsDialog));
const PreferencesDialog = lazyDialog(() => import("./preferences-dialog").then((m) => m.PreferencesDialog));
const CommandPalette = lazyDialog(() => import("./command-palette").then((m) => m.CommandPalette));
const DesignInfoDialog = lazyDialog(() => import("./design-info-dialog").then((m) => m.DesignInfoDialog));
const ResizeDialog = lazyDialog(() => import("./resize-dialog").then((m) => m.ResizeDialog));
const PresentView = lazyPanel(() => import("./present-view").then((m) => m.PresentView));
const VersionHistoryPanel = lazyPanel(() => import("./version-history-panel").then((m) => m.VersionHistoryPanel));

const NO_EDITOR = { subscribe: () => () => {}, get: () => null };

/** Where a key press is typed into a field, or belongs to a dialog or menu, so it is not a canvas shortcut. */
const TYPING_OR_MODAL = "input, textarea, select, [contenteditable]:not([contenteditable=false]), dialog, [role=dialog], [role=menu]";

function useEditorState(editor: Editor | null): EditorState | null {
  return useSyncExternalStore(editor ? editor.subscribe : NO_EDITOR.subscribe, editor ? editor.getState : NO_EDITOR.get, NO_EDITOR.get);
}

/** Saves a design kept on this device; versions count up locally so the autosaver works the same. */
const saveLocal = (id: string) => async (doc: Doc, version: number) => {
  await localDesigns.put({ id, doc, version: version + 1, updatedAt: new Date().toISOString() });
  return version + 1;
};

/** How often the editor asks who else is here and whether the open page changed: quickly while others are here. */
const POLL_BUSY_MS = 2000;
const POLL_IDLE_MS = 15000;

let measureContext: CanvasRenderingContext2D | null = null;
/** Text widths for the version previews, measured as the editor measures them (the engine's own measure is not exported). */
const measure: Measure = (text, font, size) => {
  measureContext ??= document.createElement("canvas").getContext("2d")!;
  measureContext.font = `${font.style} ${font.weight} ${size}px "${font.family}", system-ui, sans-serif`;
  return measureContext.measureText(text).width;
};

/** Zoom that makes the artboard as wide as the canvas, with the same 48 px padding as Fit to screen. Centred across; down from the top margin when the page is taller than the canvas. */
function fitWidthViewport(view: { width: number; height: number }, artboard: { width: number; height: number }): Viewport {
  const padding = 48;
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, (view.width - padding * 2) / artboard.width));
  return { zoom, panX: (view.width - artboard.width * zoom) / 2, panY: Math.max(padding, (view.height - artboard.height * zoom) / 2) };
}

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
  // Phones and small tablets: the side panels open one at a time as sheets above a dock.
  const compact = useCompact();
  const [sheet, setSheet] = useState<MobileSheet | null>(null);
  /** Opens an insert panel: in the side rail, or in the Add sheet on small screens. */
  const openRail = (tab: InsertTab) => {
    setPanelsHidden(false);
    setRail(tab);
    if (compact) setSheet("add");
  };
  const [conflictOpen, setConflictOpen] = useState(true);
  const [conflictBusy, setConflictBusy] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // The page on screen. The main page is the design itself; other pages load and save on their own rows.
  const [current, setCurrent] = useState(() => ({ base: design, pageId: MAIN_PAGE_ID, doc: design.doc, version: design.version }));
  if (current.base !== design) setCurrent({ base: design, pageId: MAIN_PAGE_ID, doc: design.doc, version: design.version });
  const [pageIds, setPageIds] = useState<string[]>([MAIN_PAGE_ID]);
  const [pageBusy, setPageBusy] = useState(false);
  // The main page as last saved. Kept while another page is open, so switching back starts from it.
  const mainSaved = useRef<{ doc: Doc; version: number } | null>(null);
  const onMain = current.pageId === MAIN_PAGE_ID;
  // Set by an explicit save (Ctrl+S, File > Save) so the server keeps the replaced content as a version.
  const checkpointNext = useRef(false);
  // The photo loader of the open design, for the version previews.
  const photos = useRef<ReturnType<typeof createImageLoader> | null>(null);
  const state = useEditorState(editor);
  const toast = useToast();
  // For the async page code, which can outlive the render that started it.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const clipboard = useClipboard(editor);
  const fullscreen = useFullscreen();
  const [infoOpen, setInfoOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [replaceColorOpen, setReplaceColorOpen] = useState(false);
  const [replaceFontOpen, setReplaceFontOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [offsetOpen, setOffsetOpen] = useState(false);
  const [roundCornersOpen, setRoundCornersOpen] = useState(false);
  const [blobOpen, setBlobOpen] = useState(false);
  const [vectorOpen, setVectorOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [svgImportOpen, setSvgImportOpen] = useState(false);
  const [wordMergeMode, setWordMergeMode] = useState<"wordcloud" | "merge" | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [studioHubOpen, setStudioHubOpen] = useState(false);
  const [beginnerGuideOpen, setBeginnerGuideOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const prefs = useEditorPrefs();
  const [menuAt, setMenuAt] = useState<{ x: number; y: number; onLayer: boolean } | null>(null);
  const [panelsHidden, setPanelsHidden] = useState(false);
  const [splitCompare, setSplitCompare] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const beforeCanvas = useRef<HTMLCanvasElement>(null);
  const [savedAt, setSavedAt] = useState(design.updatedAt);
  const [folderId, setFolderId] = useState(design.folderId);
  const role = design.role ?? "owner";
  const hasThumbnail = Boolean(design.thumbnailAssetId);
  // Others with this design open, from the live poll.
  const [here, setHere] = useState<Here[]>([]);
  // Called by the poll when someone else deleted the page on screen.
  const pageGone = useRef<() => void>(() => {});
  const [view, setView] = useState<ViewSettings>(loadView);
  // Guides belong to one design. The state records which, so opening another design loads its guides.
  const [guideState, setGuideState] = useState(() => ({ designId: design.id, guides: loadGuides(design.id) }));
  if (guideState.designId !== design.id) setGuideState({ designId: design.id, guides: loadGuides(design.id) });
  const guides = guideState.guides;
  const setGuides = (change: (g: Guides) => Guides) => setGuideState((s) => ({ designId: s.designId, guides: change(s.guides) }));
  const guideCount = guides.x.length + guides.y.length;
  const size = useElementSize(container);
  const mac = useMemo(() => typeof navigator !== "undefined" && navigator.platform.startsWith("Mac"), []);

  useEffect(() => saveView(view), [view]);
  useEffect(() => saveGuides(guideState.designId, guideState.guides), [guideState]);
  // On a phone a sheet takes about half the screen: fit the design into the space that is left, once the
  // canvas has been measured at its new size (the frame after next).
  const sheetOpen = compact && (sheet !== null || historyOpen);
  useEffect(() => {
    if (!compact || !editor) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => editor.fit());
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [compact, sheetOpen, editor]);
  // The engine snaps to guides only while they are shown and snapping to them is on.
  useEffect(() => {
    editor?.core.setSnapOptions({ objects: view.snapObjects, guides: view.snapGuides && view.guides ? guides : { x: [], y: [] } });
  }, [editor, view, guides]);

  useEffect(() => {
    // Photos load in the background; the canvas redraws as each arrives.
    let e: Editor | null = null;
    const images = createImageLoader(
      () => e?.invalidate(),
      () => setMediaLoaded((n) => n + 1),
      local ? undefined : designPhotoLookup(design.id),
      localPhotoBlob,
    );
    photos.current = images;
    setMedia(images);
    e = createEditor({ container: container.current!, scene: scene.current!, overlay: overlay.current!, doc: current.doc, image: images.image, imagesReady: images.ready });
    setEditor(e);
    // Each page gets its own editor, so undo history is per page: it starts empty when a page opens.
    const { pageId } = current;
    // Set while a conflict loads the server's page into the editor, so that load is not saved back as an edit.
    let reloading = false;
    // The page as this editor last agreed with the server: the base for merging when someone else saved in between.
    let base = current.doc;
    /** Puts a document in the editor without saving it back. Undo history for the page starts over. */
    const show = (doc: Doc) => {
      reloading = true;
      try {
        e!.core.endTextEdit(false);
        e!.core.history.reset(doc);
      } finally {
        reloading = false;
      }
    };
    const fetchLatest = () => (pageId === MAIN_PAGE_ID ? getDesign(design.id) : getPage(design.id, pageId));
    /**
     * Saves; when someone else saved first (409), merges both sets of changes layer by layer and saves the result once.
     * A second conflict is passed on. Edits made while the merge ran are merged on top, then saved as usual.
     */
    const saveMerging = async (doc: Doc, v: number, saveRow: (doc: Doc, v: number, checkpoint: boolean) => Promise<number>): Promise<number> => {
      const checkpoint = checkpointNext.current;
      checkpointNext.current = false;
      try {
        const next = await saveRow(doc, v, checkpoint);
        base = doc;
        return next;
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 409 || local) throw err;
        const latest = await fetchLatest();
        const theirs = parseDoc(latest.doc, { kind: "design" });
        const merged = theirs.ok ? parseDoc(mergeDocs(base, doc, theirs.doc), { kind: "design" }) : null;
        if (!merged?.ok) throw err;
        const next = await saveRow(merged.doc, latest.version, checkpoint);
        base = merged.doc;
        const now = e!.getState().doc;
        if (now === doc) {
          show(merged.doc);
        } else {
          const shown = mergeDocs(doc, now, merged.doc);
          show(shown);
          s.change(shown);
        }
        toastRef.current({ message: "Someone else changed this page too. Both sets of changes are kept.", duration: 4000 });
        return next;
      }
    };
    // The owner's account designs get a fresh preview image for the design lists once editing pauses after a save
    // of the first page. Editors don't: the preview is the owner's.
    const thumbs =
      !local && pageId === MAIN_PAGE_ID && role === "owner"
        ? createThumbnailer<Doc>({
            delayMs: 2000,
            make: async (doc) => {
              const scale = Math.min(1, THUMBNAIL_SIDE / Math.max(doc.artboard.width, doc.artboard.height));
              const { blob, width, height } = await toThumbnail(await e!.exportPng({ scale, transparent: false }));
              await uploadDesignThumbnail(design.id, blob, { width, height });
            },
          })
        : null;
    const saveMain = async (doc: Doc, v: number) => {
      const next = await saveMerging(doc, v, (d, ver, checkpoint) => saveDesign(design.id, d, ver, checkpoint));
      thumbs?.saved(doc);
      return next;
    };
    // Another page saves on its own row. If a merge can't be saved either, load the latest version and say so, never overwrite it.
    const savePageRow = async (doc: Doc, v: number): Promise<number> => {
      try {
        return await saveMerging(doc, v, (d, ver, checkpoint) => savePage(design.id, pageId, d, ver, checkpoint));
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 409) throw err;
        const latest = await getPage(design.id, pageId);
        const parsed = parseDoc(latest.doc, { kind: "design" });
        if (!parsed.ok) throw new Error("The newer version of this page couldn’t be opened.", { cause: err });
        show(parsed.doc);
        base = parsed.doc;
        toastRef.current({ message: "This page changed somewhere else. Your last change to it wasn’t saved; the latest version is loaded.", duration: 6000 });
        return latest.version;
      }
    };
    const s = createAutosaver<Doc>({
      version: current.version,
      delayMs: 1500,
      retryMs: 5000,
      save: local ? saveLocal(design.id) : pageId === MAIN_PAGE_ID ? saveMain : savePageRow,
      onStatus: (st) => {
        statusRef.current = st;
        setStatus(st);
      },
    });
    saver.current = s;
    // Designs made before previews existed, or copied from a template, get one without waiting for an edit.
    if (!hasThumbnail) thumbs?.saved(current.doc);
    let last = e.getState().doc;
    const off = e.subscribe(() => {
      const doc = e.getState().doc;
      if (doc !== last) {
        last = doc;
        if (!reloading) s.change(doc);
      }
    });
    if (typeof window !== "undefined" && e.core.doc.root.length === 0) {
      const sp = new URLSearchParams(window.location.search);
      const occ = sp.get("occasion");
      const thm = sp.get("theme") ?? undefined;
      if (occ) applyOccasionTemplateToDoc(e.core, occ, thm, true);
    }
    const warn = (ev: BeforeUnloadEvent) => {
      if (s.dirty) ev.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    // Back from signing in (or from another tab): try the pending save again.
    const resume = () => {
      if (document.visibilityState === "visible" && s.dirty) void s.flush();
    };
    document.addEventListener("visibilitychange", resume);

    // Co-editing: say which page this person is on, see who else is here, and load the page when someone else saved
    // it and nothing here is waiting to save. Hidden tabs only check in now and then.
    let stopped = false;
    let poll: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      let delay = POLL_IDLE_MS;
      try {
        const live = await pollLive(design.id, pageId);
        if (stopped) return;
        setHere(live.here);
        setPageIds((ids) => {
          const next = [MAIN_PAGE_ID, ...live.pages.map((p) => p.id)];
          return next.length === ids.length && next.every((id, i) => id === ids[i]) ? ids : next;
        });
        if (live.here.length > 0 && document.visibilityState === "visible") delay = POLL_BUSY_MS;
        const onServer = pageId === MAIN_PAGE_ID ? live.main : live.pages.find((p) => p.id === pageId)?.version;
        if (onServer === undefined) return pageGone.current();
        if (onServer > s.version && !s.dirty && statusRef.current === "saved") {
          const latest = await fetchLatest();
          const parsed = parseDoc(latest.doc, { kind: "design" });
          if (!stopped && parsed.ok && latest.version > s.version && !s.dirty) {
            show(parsed.doc);
            base = parsed.doc;
            s.reset(latest.version);
          }
        }
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiError && err.status === 404) {
          toastRef.current({ message: "You no longer have access to this design.", duration: 6000 });
          return router.push("/designs");
        }
        // Offline or busy: try again on the next round.
      }
      if (!stopped) poll = setTimeout(() => void tick(), delay);
    };
    if (!local) poll = setTimeout(() => void tick(), 1000);

    return () => {
      stopped = true;
      clearTimeout(poll);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", resume);
      off();
      thumbs?.dispose();
      // Leaving within the app: send whatever is pending, then stop.
      void s.flush().finally(() => s.dispose());
      e.destroy();
      images.dispose();
    };
  }, [current, design.id, hasThumbnail, local, role, router]);

  // The arrow-key step comes from this browser's editor preferences. Grid, safe area and snapping are the View menu's.
  const nudgeStep = prefs.nudgeStep;
  useEffect(() => {
    editor?.setPrefs({ nudgeStep });
  }, [editor, nudgeStep]);

  const photoDrop = usePhotoDrop(editor, local);

  // "Save to account" kept this browser's copy (it was edited while saving): say so once, then drop the flag from the URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("notice") !== "kept") return;
    url.searchParams.delete("notice");
    window.history.replaceState(window.history.state, "", url);
    toast({ message: "Saved to your account. You kept editing while it saved, so this browser still has your newest edits. Use Save to account to send them.", duration: 8000 });
  }, [toast]);

  // Refusals ("This layer is locked. Unlock it to change it.") and other engine messages show as a toast, then clear.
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

  /**
   * Replaces the design, every page, with an earlier version. The server keeps what it replaces, so the restore can be
   * undone. It can run from any page; the editor then shows Page 1 and the restored page list.
   */
  const restore = async (versionId: string) => {
    const s = saver.current;
    if (!editor || !s) return;
    await s.flush();
    if (s.dirty) throw new Error("Your latest changes are still saving. Try again in a moment.");
    const mainVersion = onMain ? s.version : (mainSaved.current?.version ?? design.version);
    const restored = await restoreVersion(design.id, versionId, mainVersion);
    // The same validation as on first open; never hand the engine a malformed document.
    const parsed = parseDoc(restored.doc, { kind: "design" });
    if (!parsed.ok) throw new Error("This version couldn’t be opened.");
    const pages = await listPages(design.id).catch(() => null);
    if (pages) setPageIds(pages.map((p) => p.id));
    mainSaved.current = { doc: parsed.doc, version: restored.version };
    if (onMain) {
      editor.core.endTextEdit(false);
      editor.core.history.reset(parsed.doc);
      s.reset(restored.version);
    } else {
      showPage(MAIN_PAGE_ID, mainSaved.current);
    }
    setHistoryOpen(false);
    toast({ message: pages ? "Version restored." : "Version restored. Reload to see the restored pages.", duration: 4000 });
  };

  // The page list. Guests have no pages on an account, so there is nothing to load for them.
  useEffect(() => {
    if (local) return;
    let live = true;
    listPages(design.id).then(
      (pages) => {
        if (live) setPageIds(pages.map((p) => p.id));
      },
      () => {
        if (live) toastRef.current({ message: "Your pages couldn’t be loaded. Try again." });
      },
    );
    return () => {
      live = false;
    };
  }, [design.id, local]);

  /** Parses a saved page the same way as the main page, so the engine never gets a malformed document. */
  const readPage = (page: PageItem) => {
    const parsed = parseDoc(page.doc, { kind: "design" });
    if (!parsed.ok) throw new Error("This page couldn’t be opened.");
    return { doc: parsed.doc, version: page.version };
  };

  /** The saved state of a page, ready to open. */
  const loadPage = async (pageId: string) => {
    if (pageId === MAIN_PAGE_ID) return mainSaved.current ?? { doc: design.doc, version: design.version };
    return readPage(await getPage(design.id, pageId));
  };

  /** Saves the page on screen before leaving it. False if it could not be saved, so the switch waits. */
  async function leavePage(): Promise<boolean> {
    const s = saver.current;
    const ed = editor;
    if (!s || !ed) return false;
    await s.flush();
    if (s.dirty) {
      toast({ message: "This page has changes that aren’t saved yet. Check the status at the top, then try again." });
      return false;
    }
    if (onMain) mainSaved.current = { doc: ed.getState().doc, version: s.version };
    return true;
  }

  /** Shows a page. Its editor is new, so the undo history starts empty: history is per page and is not carried across. */
  const showPage = (pageId: string, next: { doc: Doc; version: number }) => {
    setHistoryOpen(false);
    setCurrent({ base: design, pageId, doc: next.doc, version: next.version });
  };

  // Someone else deleted the page on screen: drop what was waiting to save there and show Page 1 as it is now.
  pageGone.current = () => {
    const s = saver.current;
    s?.reset(s.version);
    toast({ message: "Someone else deleted this page. Showing Page 1.", duration: 5000 });
    getDesign(design.id).then(
      (fresh) => {
        const parsed = parseDoc(fresh.doc, { kind: "design" });
        if (!parsed.ok) return;
        mainSaved.current = { doc: parsed.doc, version: fresh.version };
        showPage(MAIN_PAGE_ID, mainSaved.current);
      },
      () => router.push("/designs"),
    );
  };

  const pageError = (err: unknown) => toast({ message: err instanceof Error ? err.message : "That didn’t work. Try again." });

  async function openPage(pageId: string) {
    if (pageBusy || pageId === current.pageId) return;
    setPageBusy(true);
    try {
      const next = await loadPage(pageId);
      if (!(await leavePage())) return;
      showPage(pageId, next);
    } catch (err) {
      pageError(err);
    } finally {
      setPageBusy(false);
    }
  }

  /** Adds a blank page, or a copy of the page on screen. Pages are added at the end. */
  async function addPage(duplicate: boolean) {
    if (pageBusy || !canAddPage(pageIds.length) || !editor) return;
    setPageBusy(true);
    try {
      if (!(await leavePage())) return;
      const created = await createPage(design.id, duplicate ? editor.getState().doc : undefined);
      setPageIds((ids) => [...ids, created.id]);
      showPage(created.id, readPage(created));
    } catch (err) {
      pageError(err);
    } finally {
      setPageBusy(false);
    }
  }

  /** Deletes the page on screen, then shows the page before it. The first page is never deleted. */
  async function deleteCurrentPage() {
    const s = saver.current;
    if (pageBusy || onMain || !s) return;
    setPageBusy(true);
    try {
      const pageId = current.pageId;
      const target = previousPageId(pageIds, pageId);
      // Load the page to show before deleting, so a failed load cannot leave the editor on a deleted page.
      const next = await loadPage(target);
      if (!(await leavePage())) return;
      await deletePage(design.id, pageId);
      // Edits typed while the delete ran are dropped: the page is gone, so nothing may save to it.
      s.reset(s.version);
      setPageIds((ids) => ids.filter((id) => id !== pageId));
      showPage(target, next);
      toast({ message: "Page deleted.", duration: 3000 });
    } catch (err) {
      pageError(err);
    } finally {
      setPageBusy(false);
    }
  }

  /** Photos for the version previews. The loader redraws the canvas as photos arrive, so a preview may need a redraw to show them. */
  const previewImage = (assetId: string) => photos.current?.image(assetId) ?? "missing";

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
    // Only when something is pending: a checkpoint with nothing to save would otherwise ride on the next autosave.
    if (s.dirty && onMain) checkpointNext.current = true;
    await s.flush();
    const message =!s.dirty ? "All changes saved." : saveInProgress() ? "Saving your changes." : "Not saved yet. The status at the top shows why.";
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

  // Shift+R shows or hides the rulers, unless the key is typed into a field, a dialog or a menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "r" || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest(TYPING_OR_MODAL)) return;
      setView((v) => ({ ...v, rulers: !v.rulers }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Dragging out of a ruler makes a guide that follows the pointer while it is over the canvas. Released outside the canvas, over its ruler, it is removed. */
  const startGuide = (axis: GuideAxis, e: ReactPointerEvent) => {
    const el = container.current;
    if (!editor || !el || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pointerId = e.pointerId;
    // Distance from the canvas edge on the guide's side. Negative means outside the canvas.
    const along = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      return axis === "y" ? y - r.top : x - r.left;
    };
    const designAt = (pos: number) => {
      const vp = editor.getState().viewport;
      return toDesign(pos, vp.zoom, axis === "y" ? vp.panY : vp.panX);
    };
    const index = guides[axis].length;
    setGuides((g) => addGuide(g, axis, designAt(along(e.clientX, e.clientY))));
    if (!view.guides) setView((v) => ({ ...v, guides: true }));

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const pos = along(ev.clientX, ev.clientY);
      if (pos >= 0) setGuides((g) => moveGuide(g, axis, index, designAt(pos)));
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (along(ev.clientX, ev.clientY) < 0) setGuides((g) => removeGuide(g, axis, index));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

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

  // The latest host. The actions below are memoised, so their host methods go through this ref and never run a stale closure.
  const toggleView = (key: keyof ViewSettings) => setView((v) => ({ ...v, [key]: !v[key] }));
  const latestHost: Omit<ActionHost, "panelsHidden" | "splitCompare" | "canFullscreen" | "local" | "editor" | "view" | "guideCount"> = {
    copy: () => void clipboard.copy(),
    cut: () => void clipboard.cut(),
    paste: () => void clipboard.paste(),
    newDesign: () => router.push("/home#create"),
    open: () => router.push("/designs"),
    makeCopy: () => void makeCopy(),
    rename: () => setRenaming(true),
    moveToFolder: () => setMoveOpen(true),
    designInfo: () => setInfoOpen(true),
    // The panel lives in the side panel, so opening it shows that panel again.
    versionHistory: () => {
      setPanelsHidden(false);
      setHistoryOpen(true);
    },
    resizeDesign: () => setResizeOpen(true),
    measure: (text, font, px) => (editor ? editor.measure(text, font, px) : measure(text, font, px)),
    stepRepeat: () => setRepeatOpen(true),
    findReplace: () => setFindOpen(true),
    replaceColor: () => setReplaceColorOpen(true),
    replaceFont: () => setReplaceFontOpen(true),
    auditDesign: () => setAuditOpen(true),
    offsetPath: () => setOffsetOpen(true),
    roundCorners: () => setRoundCornersOpen(true),
    insertBlob: () => setBlobOpen(true),
    insertVector: () => setVectorOpen(true),
    insertQr: () => setQrOpen(true),
    insertBarcode: () => setBarcodeOpen(true),
    commandPalette: () => setPaletteOpen(true),
    openStudioHub: () => setStudioHubOpen(true),
    openBeginnerGuide: () => setBeginnerGuideOpen(true),
    share: () => setShareOpen(true),
    save: () => void saveNow(),
    download: () => setExportOpen(true),
    exportJson: () => {
      if (!editor) return;
      const slug = (editor.core.doc.meta.title || "design").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";
      const blob = new Blob([JSON.stringify(editor.core.doc, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: `${slug}.vash.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast({ message: "Downloaded JSON backup." });
    },
    importJson: () => jsonInputRef.current?.click(),
    zoomIn: () => editor?.zoomTo(editor.getState().viewport.zoom * 1.25),
    zoomOut: () => editor?.zoomTo(editor.getState().viewport.zoom / 1.25),
    fit: () => editor?.fit(),
    fitWidth: () => {
      if (editor) editor.core.setChrome({ viewport: fitWidthViewport(size, editor.core.doc.artboard) });
    },
    actualSize: () => editor?.zoomTo(1),
    fullscreen: () => void fullscreen.toggle().catch(() => toast({ message: "Fullscreen isn’t available right now." })),
    togglePanels: () => setPanelsHidden((hidden) => !hidden),
    shortcuts: () => setShortcutsOpen(true),
    preferences: () => setPrefsOpen(true),
    present: () => setPresenting(true),
    toggleRulers: () => toggleView("rulers"),
    toggleGuides: () => toggleView("guides"),
    toggleGrid: () => toggleView("grid"),
    toggleSnapObjects: () => toggleView("snapObjects"),
    toggleSnapGuides: () => toggleView("snapGuides"),
    toggleSafeArea: () => toggleView("safeArea"),
    toggleMargins: () => toggleView("margins"),
    clearGuides: () => setGuides(() => ({ x: [], y: [] })),
    applyGuidePreset: (preset: SafeAreaPreset) => {
      const ab = editor?.core.doc.artboard ?? artboard;
      const g = safeAreaGuides(ab.width, ab.height, preset);
      setGuides(() => g);
      setView((v) => ({ ...v, guides: true }));
      toast({ message: `Applied ${preset} guides.`, duration: 3000 });
    },
    addGuides: (lines: { axis: "x" | "y"; at: number }[]) => {
      const add = (now: number[], axis: "x" | "y") => [...new Set([...now, ...lines.filter((l) => l.axis === axis).map((l) => l.at)])];
      setGuides((g) => ({ ...g, x: add(g.x, "x"), y: add(g.y, "y") }));
      setView((v) => ({ ...v, guides: true }));
    },
    importSvg: () => setSvgImportOpen(true),
    wordCloud: () => setWordMergeMode("wordcloud"),
    dataMerge: () => setWordMergeMode("merge"),
    toggleSplitCompare: () => setSplitCompare((on) => !on),
  };
  const hostRef = useRef(latestHost);
  hostRef.current = latestHost;
  const host = useMemo<ActionHost>(() => {
    const call = (name: Exclude<keyof typeof latestHost, "measure" | "applyGuidePreset" | "addGuides" | "importSvg" | "wordCloud" | "dataMerge" | "toggleSplitCompare" | "openStudioHub" | "openBeginnerGuide">) => () => hostRef.current[name]();
    return {
      panelsHidden,
      splitCompare,
      canFullscreen: fullscreen.supported,
      local,
      editor: role === "editor",
      copy: call("copy"),
      cut: call("cut"),
      paste: call("paste"),
      newDesign: call("newDesign"),
      open: call("open"),
      makeCopy: call("makeCopy"),
      rename: call("rename"),
      moveToFolder: call("moveToFolder"),
      designInfo: call("designInfo"),
      versionHistory: call("versionHistory"),
      share: call("share"),
      resizeDesign: call("resizeDesign"),
      measure: (text, font, px) => hostRef.current.measure(text, font, px),
      stepRepeat: call("stepRepeat"),
      findReplace: call("findReplace"),
      replaceColor: call("replaceColor"),
      replaceFont: call("replaceFont"),
      auditDesign: call("auditDesign"),
      offsetPath: call("offsetPath"),
      roundCorners: call("roundCorners"),
      insertBlob: call("insertBlob"),
      insertVector: call("insertVector"),
      insertQr: call("insertQr"),
      insertBarcode: call("insertBarcode"),
      commandPalette: call("commandPalette"),
      openStudioHub: () => hostRef.current.openStudioHub?.(),
      openBeginnerGuide: () => hostRef.current.openBeginnerGuide?.(),
      save: call("save"),
      download: call("download"),
      exportJson: call("exportJson"),
      importJson: call("importJson"),
      zoomIn: call("zoomIn"),
      zoomOut: call("zoomOut"),
      fit: call("fit"),
      fitWidth: call("fitWidth"),
      actualSize: call("actualSize"),
      fullscreen: call("fullscreen"),
      togglePanels: call("togglePanels"),
      shortcuts: call("shortcuts"),
      preferences: call("preferences"),
      present: call("present"),
      view,
      guideCount,
      toggleRulers: call("toggleRulers"),
      toggleGuides: call("toggleGuides"),
      toggleGrid: call("toggleGrid"),
      toggleSnapObjects: call("toggleSnapObjects"),
      toggleSnapGuides: call("toggleSnapGuides"),
      toggleSafeArea: call("toggleSafeArea"),
      toggleMargins: call("toggleMargins"),
      clearGuides: call("clearGuides"),
      applyGuidePreset: (preset: SafeAreaPreset) => hostRef.current.applyGuidePreset?.(preset),
      addGuides: (lines) => hostRef.current.addGuides?.(lines),
      importSvg: () => hostRef.current.importSvg?.(),
      wordCloud: () => hostRef.current.wordCloud?.(),
      dataMerge: () => hostRef.current.dataMerge?.(),
      toggleSplitCompare: () => hostRef.current.toggleSplitCompare?.(),
    };
  }, [panelsHidden, splitCompare, fullscreen.supported, local, role, view, guideCount]);

  /** Opens Properties and brings the Filters section into view, with focus on its first control. */
  function showFilters() {
    setPanelsHidden(false);
    setPanel("properties");
    if (compact) setSheet("edit");
    // After React has shown the Properties panel (a click's state update renders before timers run).
    setTimeout(() => {
      const section = document.getElementById(FILTERS_SECTION_ID);
      if (!section) return;
      // An instant jump: a smooth scroll is cut short by the focus change and by re-renders.
      section.scrollIntoView({ block: "start" });
      section.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true });
    });
  }


  // Ctrl+K searches the actions and Ctrl+Shift+F finds text, even from a field (but not from inside a dialog).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(mac ? e.metaKey : e.ctrlKey) || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("dialog")) return;
      const key = e.key.toLowerCase();
      if (key === "k" && !e.shiftKey) hostRef.current.commandPalette();
      else if (key === "f" && e.shiftKey) hostRef.current.findReplace();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mac]);

  // Ctrl or Cmd with = + - 0 1 zooms the canvas instead of the page. Keys typed into a field or a dialog are left alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(mac ? e.metaKey : e.ctrlKey) || e.altKey) return;
      if (e.target instanceof Element && e.target.closest(TYPING_OR_MODAL)) return;
      const zoom = hostRef.current;
      switch (e.key) {
        case "=":
        case "+":
          zoom.zoomIn();
          break;
        case "-":
          zoom.zoomOut();
          break;
        case "0":
          zoom.fit();
          break;
        case "1":
          zoom.actualSize();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mac]);

  // Hover, viewport and marquee changes rebuild the state but not these inputs, so they do not rebuild the actions.
  const doc = state?.doc;
  const selection = state?.selection;
  const mode = state?.mode;
  const canUndo = state?.canUndo;
  const canRedo = state?.canRedo;
  const zoomLevel = state?.viewport.zoom;
  const wireframe = state?.wireframe;
  const pixelGrid = state?.pixelGrid;
  const transparencyGrid = state?.transparencyGrid;
  const guideOverlay = state?.guideOverlay;
  const rulerUnit = state?.rulerUnit;
  const colorVision = state?.colorVision;
  const pickedColor = state?.pickedColor;
  useEffect(() => {
    if (pickedColor) pushRecent(pickedColor);
  }, [pickedColor]);
  const copiedStyle = editor ? copiedStyleOf(editor.core) : null;
  const actions = useMemo(
    () =>
      editor && doc && selection && mode && zoomLevel !== undefined
        ? buildActions(
            {
              doc,
              selection,
              mode,
              canUndo: !!canUndo,
              canRedo: !!canRedo,
              viewport: { zoom: zoomLevel },
              wireframe: !!wireframe,
              pixelGrid: !!pixelGrid,
              transparencyGrid: !!transparencyGrid,
              guideOverlay: guideOverlay ?? "none",
              rulerUnit: rulerUnit ?? "px",
              colorVision: colorVision ?? "none",
            },
            editor.core,
            host,
          )
        : null,
    [editor, doc, selection, mode, canUndo, canRedo, zoomLevel, wireframe, pixelGrid, transparencyGrid, guideOverlay, rulerUnit, colorVision, copiedStyle, host],
  );

  const zoom = zoomLevel ?? 1;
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
        onBeginnerGuide={() => setBeginnerGuideOpen(true)}
        saveToAccount={local ? <SaveToAccount id={design.id} saver={saver} compact={compact} /> : null}
        exportControl={
          (state?.doc ?? design.doc).video ? (
            <VideoExportPopover editor={editor} doc={state?.doc ?? design.doc} media={media} player={playerHandle} open={exportOpen} onOpenChange={setExportOpen} />
          ) : undefined
        }
        designId={local ? undefined : design.id}
        pageId={current.pageId}
        presence={<AlsoHere here={here} pageIds={pageIds} />}
        onPresent={() => {
          playerHandle.current?.pause();
          setPresenting(true);
        }}
        compact={compact}
      />

      <div className="flex min-h-0 flex-1 gap-2">
        {!panelsHidden && !compact && <InsertRail editor={editor} local={local} video={!!state?.doc.video} getPlayheadMs={() => playerHandle.current?.timeMs() ?? 0} media={media} player={playerHandle} open={rail} onOpenChange={setRail} onQr={() => setQrOpen(true)} onBlob={() => setBlobOpen(true)} onVector={() => setVectorOpen(true)} onBarcode={() => setBarcodeOpen(true)} />}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {view.rulers && !compact && state && (
            <div className="flex flex-none">
              <button
                type="button"
                title="Cycle ruler units (px, in, cm, mm)"
                aria-label={`Ruler unit ${state.rulerUnit}, click to switch`}
                onClick={() => actions?.cycleRulerUnit.run()}
                className="flex flex-none items-center justify-center bg-bg2 text-[9px] font-semibold text-muted hover:bg-field hover:text-text"
                style={{ width: RULER_THICKNESS, height: RULER_THICKNESS }}
              >
                {state.rulerUnit}
              </button>
              <Ruler axis="x" viewport={state.viewport} length={size.width} page={{ start: 0, end: artboard.width }} unit={state.rulerUnit} onGuideStart={(e) => startGuide("y", e)} />
            </div>
          )}
          <div className="flex min-h-0 flex-1">
            {view.rulers && !compact && state && (
              <Ruler axis="y" viewport={state.viewport} length={size.height} page={{ start: 0, end: artboard.height }} unit={state.rulerUnit} onGuideStart={(e) => startGuide("x", e)} />
            )}
            <div
              ref={container}
              {...photoDrop}
              className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-[20px]"
              style={colorVision && colorVision !== "none" ? { filter: `url(#vash-cvd-${colorVision})` } : undefined}
            >
              <svg aria-hidden width="0" height="0" className="pointer-events-none absolute">
                <defs>
                  <filter id="vash-cvd-protanopia"><feColorMatrix type="matrix" values="0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0" /></filter>
                  <filter id="vash-cvd-deuteranopia"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0" /></filter>
                  <filter id="vash-cvd-tritanopia"><feColorMatrix type="matrix" values="0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0.475 0.525 0 0 0 0 0 1 0" /></filter>
                  <filter id="vash-cvd-achromatopsia"><feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0 0 0 1 0" /></filter>
                </defs>
              </svg>
              {state && <ArtboardGlow scene={scene} viewport={state.viewport} size={artboard} version={state.doc} />}
              <canvas ref={scene} className="absolute inset-0" aria-hidden />
              <canvas ref={overlay} tabIndex={-1} className="absolute inset-0 touch-none outline-none" aria-label="Design canvas. Use the Layers panel to select layers with the keyboard." />
              {/* The video as it plays, with transitions; shown only while playing or scrubbing. */}
              <canvas ref={player} className="pointer-events-none invisible absolute inset-0 size-full" aria-hidden />
              {splitCompare && state && (
                <>
                  <canvas
                    ref={(el) => {
                      beforeCanvas.current = el;
                      if (!el) return;
                      const cx = el.getContext("2d");
                      if (!cx) return;
                      const dpr = window.devicePixelRatio || 1;
                      el.width = Math.max(1, Math.round(size.width * dpr));
                      el.height = Math.max(1, Math.round(size.height * dpr));
                      cx.setTransform(1, 0, 0, 1, 0, 0);
                      cx.clearRect(0, 0, el.width, el.height);
                      const baseline = current.doc;
                      const v = state.viewport;
                      renderDoc(cx, baseline, [v.zoom * dpr, 0, 0, v.zoom * dpr, v.panX * dpr, v.panY * dpr], { measure, image: previewImage, dpr }, { background: true });
                    }}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 size-full"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-text/80 shadow-[0_0_6px_rgba(0,0,0,.35)]"
                    style={{ left: `${splitPct}%` }}
                  />
                  <div className="glass-panel absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px] font-medium">
                    <span className="text-muted">Saved</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={splitPct}
                      onChange={(e) => setSplitPct(Number(e.target.value))}
                      aria-label="Split compare position"
                      className="h-1.5 w-28 accent-text"
                    />
                    <span className="text-text">Current</span>
                    <button type="button" onClick={() => setSplitCompare(false)} className="rounded bg-field px-1.5 py-0.5 text-[11px] hover:bg-line">
                      Close
                    </button>
                  </div>
                </>
              )}
              {state && state.doc.root.length === 0 && !state.dragging && !(compact && sheet) && state.doc.artboard.background.type !== "image" && (
                // A blank page says how to start, with buttons for the two usual first steps. Clicks elsewhere pass through.
                <div
                  className="pointer-events-none absolute flex max-w-[280px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2.5 rounded-xl bg-bg/90 px-4 py-3 text-center text-[13px] text-muted shadow-[0_1px_8px_rgba(0,0,0,.12)] backdrop-blur-sm"
                  style={{ left: state.viewport.panX + (artboard.width * state.viewport.zoom) / 2, top: state.viewport.panY + (artboard.height * state.viewport.zoom) / 2 }}
                >
                  <p>{state.doc.video ? "This scene is empty." : "This page is empty. You can also drop photos here."}</p>
                  <div className="pointer-events-auto flex gap-2">
                    <button type="button" onClick={() => openRail(state.doc.video ? "videos" : "photos")} className="glass-btn glass-primary h-8 rounded-lg px-3 text-[13px]">
                      {state.doc.video ? "Add a clip" : "Add photos"}
                    </button>
                    <button type="button" onClick={() => openRail("text")} className="glass-btn glass-secondary h-8 rounded-lg px-3 text-[13px]">
                      Add text
                    </button>
                  </div>
                </div>
              )}
              {state && (
                <CanvasOverlay
                  viewport={state.viewport}
                  size={size}
                  page={{ width: artboard.width, height: artboard.height }}
                  guides={guides}
                  spacing={state.spacing}
                  showGuides={view.guides}
                  showGrid={view.grid}
                  showSafeArea={view.safeArea}
                  showMargins={view.margins}
                  onMoveGuide={(axis, index, at) => setGuides((g) => moveGuide(g, axis, index, at))}
                  onRemoveGuide={(axis, index) => setGuides((g) => removeGuide(g, axis, index))}
                />
              )}
              {state && editor && <TextEditor editor={editor} state={state} />}
              {state && editor && actions && (
                <FloatingToolbar
                  core={editor.core}
                  state={state}
                  actions={actions}
                  mac={mac}
                  container={container}
                  focusCanvas={() => overlay.current?.focus()}
                  onPhotos={(clip) => openRail(clip ? "videos" : "photos")}
                  onFilters={showFilters}
                />
              )}
              {/* Bottom-left of the canvas, just above the zoom bar. V, H, B and P switch the tool from the keyboard too. */}
              {state && editor && (
                <div className="absolute bottom-3 left-3 z-10 flex flex-col items-start gap-2">
                  {editor.tool() === "draw" && <DrawPanel editor={editor} />}
                  {editor.tool() === "pen" && <PenPanel editor={editor} />}
                  <ToolSwitch tool={editor.tool()} onChange={(tool) => editor.setTool(tool)} />
                </div>
              )}
              {panelsHidden && !compact && (
                <div className="glass-panel absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-xl px-2 py-1 text-[12px]">
                  <button
                    type="button"
                    disabled={Boolean(actions?.undo.disabled)}
                    onClick={() => actions?.undo.run()}
                    className="h-7 rounded-lg px-2 text-muted hover:bg-field hover:text-text disabled:opacity-40"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(actions?.redo.disabled)}
                    onClick={() => actions?.redo.run()}
                    className="h-7 rounded-lg px-2 text-muted hover:bg-field hover:text-text disabled:opacity-40"
                  >
                    Redo
                  </button>
                  <span className="px-1.5 tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
                  <button type="button" onClick={() => setPanelsHidden(false)} className="glass-btn glass-secondary h-7 rounded-lg px-2.5 text-[12px]">
                    <GlassSurface variant="secondary" />
                    <span className="glass-label">Show panels</span>
                  </button>
                </div>
              )}
            </div>
          </div>
          {state?.doc.video && editor && media && <TimelineBar editor={editor} doc={state.doc} media={media} player={player} view={container} handle={playerHandle} loaded={mediaLoaded} />}
          {!panelsHidden && !compact && !state?.doc.video && (
            <PageStrip
              pageIds={pageIds}
              activeId={current.pageId}
              local={local}
              busy={pageBusy}
              onSelect={(pageId) => void openPage(pageId)}
              onAdd={() => void addPage(false)}
              onDuplicate={() => void addPage(true)}
              onDelete={() => void deleteCurrentPage()}
            />
          )}
          {!panelsHidden && !compact && <BottomBar editor={editor} zoom={zoom} size={artboard} actions={actions} />}
        </div>
        {!panelsHidden && !compact && (
          <aside className="glass-panel flex w-[288px] flex-none flex-col overflow-hidden rounded-[20px] text-[13px]" aria-label="Design panel">
            {historyOpen ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <VersionHistoryPanel
                  designId={design.id}
                  local={local}
                  currentVersion={saver.current?.version ?? design.version}
                  measure={measure}
                  image={previewImage}
                  onRestore={restore}
                  currentDoc={state?.doc}
                  onRestoreCheckpoint={(cpDoc) => {
                    if (!editor) return;
                    editor.core.endTextEdit(false);
                    editor.core.history.reset(cpDoc);
                    editor.core.dispatch({ type: "meta", patch: { ...cpDoc.meta } });
                    setHistoryOpen(false);
                    toast({ message: "Checkpoint restored.", duration: 2500 });
                  }}
                  onClose={() => setHistoryOpen(false)}
                />
                {local && (
                  <div className="px-4 pt-3 pb-4">
                    <SaveToAccount id={design.id} saver={saver} />
                  </div>
                )}
              </div>
            ) : (
              <>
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
                {state && editor && actions && panel === "properties" && (
                  <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                    <PropertiesPanel state={state} core={editor.core} actions={actions} mac={mac} image={media?.image} getPlayheadMs={() => playerHandle.current?.timeMs() ?? 0} />
                  </div>
                )}
                {state && editor && panel === "layers" && <LayersPanel state={state} core={editor.core} />}
              </>
            )}
          </aside>
        )}
      </div>
      {compact && sheet === "add" && (
        <MobileSheetPanel onClose={() => setSheet(null)}>
          <InsertRail layout="sheet" editor={editor} local={local} video={!!state?.doc.video} getPlayheadMs={() => playerHandle.current?.timeMs() ?? 0} media={media} player={playerHandle} open={rail} onOpenChange={setRail} onQr={() => setQrOpen(true)} onBlob={() => setBlobOpen(true)} onVector={() => setVectorOpen(true)} onBarcode={() => setBarcodeOpen(true)} />
        </MobileSheetPanel>
      )}
      {compact && sheet === "edit" && !historyOpen && (
        <MobileSheetPanel title="Edit" onClose={() => setSheet(null)}>
          {state && editor && actions && (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
              <PropertiesPanel state={state} core={editor.core} actions={actions} mac={mac} image={media?.image} />
            </div>
          )}
        </MobileSheetPanel>
      )}
      {compact && sheet === "layers" && !historyOpen && (
        <MobileSheetPanel title="Layers" onClose={() => setSheet(null)}>
          {state && editor && <LayersPanel state={state} core={editor.core} />}
        </MobileSheetPanel>
      )}
      {compact && sheet === "pages" && !historyOpen && !state?.doc.video && (
        <MobileSheetPanel title="Pages" tall={false} onClose={() => setSheet(null)}>
          <PageStrip
            pageIds={pageIds}
            activeId={current.pageId}
            local={local}
            busy={pageBusy}
            onSelect={(pageId) => void openPage(pageId)}
            onAdd={() => void addPage(false)}
            onDuplicate={() => void addPage(true)}
            onDelete={() => void deleteCurrentPage()}
          />
        </MobileSheetPanel>
      )}
      {compact && historyOpen && (
        <MobileSheetPanel onClose={() => setHistoryOpen(false)}>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <VersionHistoryPanel
              designId={design.id}
              local={local}
              currentVersion={saver.current?.version ?? design.version}
              measure={measure}
              image={previewImage}
              onRestore={restore}
              currentDoc={state?.doc}
              onRestoreCheckpoint={(cpDoc) => {
                if (!editor) return;
                editor.core.endTextEdit(false);
                editor.core.history.reset(cpDoc);
                editor.core.dispatch({ type: "meta", patch: { ...cpDoc.meta } });
                setHistoryOpen(false);
                toast({ message: "Checkpoint restored.", duration: 2500 });
              }}
              onClose={() => setHistoryOpen(false)}
            />
          </div>
        </MobileSheetPanel>
      )}
      {compact && (
        <MobileDock
          open={historyOpen ? null : sheet}
          onOpenChange={(next) => {
            setHistoryOpen(false);
            setSheet(next);
            if (next === "add" && !rail) setRail("text");
          }}
          pages={!state?.doc.video}
          onFit={() => editor?.fit()}
        />
      )}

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
      <RepeatDialog open={repeatOpen} onClose={() => setRepeatOpen(false)} core={editor?.core ?? null} />
      <FindReplaceDialog open={findOpen} onClose={() => setFindOpen(false)} core={editor?.core ?? null} />
      <ReplaceColorDialog open={replaceColorOpen} onClose={() => setReplaceColorOpen(false)} core={editor?.core ?? null} />
      <ReplaceFontDialog open={replaceFontOpen} onClose={() => setReplaceFontOpen(false)} core={editor?.core ?? null} />
      <AuditDialog open={auditOpen} onClose={() => setAuditOpen(false)} core={editor?.core ?? null} />
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file || !editor) return;
          try {
            const raw = JSON.parse(await file.text()) as unknown;
            const parsed = parseDoc(raw, { kind: design.doc.kind });
            if (!parsed.ok) {
              toast({ message: parsed.issues[0]?.message ?? "That file is not a valid VASH design." });
              return;
            }
            const next = { ...parsed.doc, id: editor.core.doc.id };
            editor.core.endTextEdit(false);
            editor.core.select([]);
            editor.core.history.reset(next);
            saver.current?.change(next);
            editor.fit();
            toast({ message: "Imported design backup." });
          } catch {
            toast({ message: "Couldn't read that JSON file." });
          }
        }}
      />
      <OffsetPathDialog open={offsetOpen} onClose={() => setOffsetOpen(false)} core={editor?.core ?? null} />
      <RoundCornersDialog open={roundCornersOpen} onClose={() => setRoundCornersOpen(false)} core={editor?.core ?? null} />
      <BlobDialog open={blobOpen} onClose={() => setBlobOpen(false)} core={editor?.core ?? null} />
      <VectorGeneratorDialog open={vectorOpen} onClose={() => setVectorOpen(false)} core={editor?.core ?? null} />
      <QrDialog open={qrOpen} onClose={() => setQrOpen(false)} core={editor?.core ?? null} />
      <BarcodeDialog open={barcodeOpen} onClose={() => setBarcodeOpen(false)} core={editor?.core ?? null} />
      <SvgImportDialog open={svgImportOpen} onClose={() => setSvgImportOpen(false)} core={editor?.core ?? null} />
      <WordAndMergeDialog open={wordMergeMode !== null} mode={wordMergeMode ?? "wordcloud"} onClose={() => setWordMergeMode(null)} core={editor?.core ?? null} />
      <StudioHubDialog open={studioHubOpen} onClose={() => setStudioHubOpen(false)} core={editor?.core ?? null} />
      <BeginnerGuideDialog
        open={beginnerGuideOpen}
        onClose={() => setBeginnerGuideOpen(false)}
        onOpenOccasions={() => openRail("occasions")}
      />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={actions} mac={mac} />
      {presenting && <PresentView doc={state?.doc ?? design.doc} designId={local ? undefined : design.id} pageId={current.pageId} editor={editor} onClose={() => setPresenting(false)} />}
      <DesignInfoDialog open={infoOpen} onClose={() => setInfoOpen(false)} doc={state?.doc ?? design.doc} savedAt={savedAt} />
      <ResizeDialog
        open={resizeOpen}
        onClose={() => setResizeOpen(false)}
        doc={state?.doc ?? design.doc}
        mode={state?.mode ?? "design"}
        onResize={(size, scaleContent) => !!editor && resizeDesign(editor.core, size, scaleContent)}
      />
      {!local && <ShareDialog designId={design.id} role={role} open={shareOpen} onClose={() => setShareOpen(false)} onLeft={() => router.push("/designs")} />}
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
