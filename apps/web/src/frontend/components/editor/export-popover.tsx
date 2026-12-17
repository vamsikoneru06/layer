"use client";

import {
  APP_ICON_SIZES,
  buildDevJsonManifest,
  buildTailwindTokensSnippet,
  buildZip,
  checkExport,
  computePrintDimensions,
  createFilterRenderer,
  exportCssDesignTokens,
  exportDocHtmlCss,
  exportPng,
  optimizeSvgMarkup,
  reduceAspectRatio,
  resizeDoc,
  type Editor,
  type FilterFn,
} from "@vash/engine";
import { designColors } from "@/frontend/lib/design-colors";
import type { Doc } from "@vash/schema";
import { Check, ChevronDown, Code2, Download, LockKeyhole } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button, ButtonLink, buttonClass } from "@/frontend/components/ui/button";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { getMe, listPages, type PageItem } from "@/frontend/lib/api";
import { designPhotoLookup } from "@/frontend/lib/collab";
import { editorJpegRenderer, renderPagesForPdf } from "@/frontend/lib/export-pages";
import { exportFileName, type ExportFormat } from "@/frontend/lib/export-name";
import { formatFileSize } from "@/frontend/lib/file-size";
import { jpegsToPdf, jpegToPdf, pointsFromPixels } from "@/frontend/lib/pdf";
import { cn } from "@/frontend/lib/utils";
import { NumberField, Segmented, Slider, Switch } from "./fields";

const SCALES = [1, 2, 3] as const;
const FILE_TYPES: { value: ExportFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "jpg", label: "JPG" },
  { value: "webp", label: "WebP" },
  { value: "pdf", label: "PDF" },
  { value: "svg", label: "SVG" },
  { value: "zip", label: "ZIP" },
];
const SOCIAL_PACK_TARGETS = [
  { name: "square-1080x1080", format: "ig-post" as const, width: 1080, height: 1080 },
  { name: "portrait-1080x1350", format: "ig-portrait" as const, width: 1080, height: 1350 },
  { name: "story-1080x1920", format: "ig-story" as const, width: 1080, height: 1920 },
  { name: "landscape-1280x720", format: "yt-thumbnail" as const, width: 1280, height: 720 },
];
/** The id the API gives a design's first page (its own document). */
const MAIN_PAGE = "main";

type Phase = "idle" | "rendering" | "done";
type PageScope = "page" | "all";
type PagesLoad = { designId: string; pages: PageItem[] } | { designId: string; failed: true };
/** Downloading needs an account; this is whether the visitor is signed in. */
type Account = "checking" | "guest" | "user" | "failed";

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  // Give the browser a moment to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ExportPopover({
  editor,
  doc,
  designId,
  pageId = MAIN_PAGE,
  open,
  onOpenChange,
}: {
  editor: Editor | null;
  doc: Doc;
  /** A saved design's id. Its pages are listed for "All pages" PDF export; omit for a design that is only in this browser. */
  designId?: string;
  /** The page the editor is on. Its live document is used in place of the saved copy. */
  pageId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [fileType, setFileType] = useState<ExportFormat>("png");
  const [scale, setScale] = useState<number>(2);
  const [transparent, setTransparent] = useState(false);
  const [bleed, setBleed] = useState(0);
  const [cropMarks, setCropMarks] = useState(false);
  const [quality, setQuality] = useState(0.9);
  const [savedBytes, setSavedBytes] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [pagesLoad, setPagesLoad] = useState<PagesLoad | null>(null);
  const [scopeChoice, setScopeChoice] = useState<PageScope | null>(null);
  const [zipMode, setZipMode] = useState<"pages" | "social" | "icons">("pages");
  const [optimizeSvg, setOptimizeSvg] = useState(true);
  const [htmlCopied, setHtmlCopied] = useState(false);
  const [tokensCopied, setTokensCopied] = useState(false);
  const [tailwindCopied, setTailwindCopied] = useState(false);
  const [manifestCopied, setManifestCopied] = useState(false);
  const [account, setAccount] = useState<Account>("checking");
  const id = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) onOpenChange(false);
    };
    // Escape works wherever focus is (opening from the File menu leaves it on the page), and in the
    // capture phase so the editor's own key handler never sees it and deselects the layer.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onOpenChange(false);
      root.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    if (phase !== "done") return;
    const t = setTimeout(() => setPhase("idle"), 2000);
    return () => clearTimeout(t);
  }, [phase]);

  // The design's pages, fetched each time the popover opens so a page added since then is included.
  useEffect(() => {
    if (!open || !designId) return;
    let current = true;
    listPages(designId).then(
      (pages) => {
        if (current) setPagesLoad({ designId, pages });
      },
      () => {
        if (current) setPagesLoad({ designId, failed: true });
      },
    );
    return () => {
      current = false;
    };
  }, [open, designId]);

  // Checked each time the popover opens until the visitor is signed in, so signing in from another tab counts.
  useEffect(() => {
    if (!open || account === "user") return;
    let current = true;
    getMe().then(
      (me) => current && setAccount(me ? "user" : "guest"),
      () => current && setAccount("failed"),
    );
    return () => {
      current = false;
    };
  }, [open, account]);

  const print = { bleed, cropMarks };
  const sized = checkExport(doc, scale, print);
  // An SVG has no pixel size, so the size limit doesn't apply to it.
  const check = fileType === "svg" ? ({ ok: true, width: doc.artboard.width, height: doc.artboard.height } as const) : sized;

  // A result for another design is ignored.
  const loaded = pagesLoad && pagesLoad.designId === designId ? pagesLoad : null;
  const pages = loaded && "pages" in loaded ? loaded.pages : null;
  const pagesFailed = loaded !== null && "failed" in loaded;
  const pageCount = pages?.length ?? 0;
  // "All pages" is the default when the design has more than one page.
  const scope: PageScope = scopeChoice ?? (pageCount > 1 ? "all" : "page");
  const allPages = fileType === "pdf" && pageCount > 1 && scope === "all";
  // Until the pages arrive, Download waits rather than exporting one page when the reader wanted all of them.
  const pagesPending = fileType === "pdf" && designId !== undefined && pages === null && !pagesFailed;

  async function download() {
    if (!editor || !check.ok || account !== "user") return;
    setPhase("rendering");
    setError(null);
    try {
      let file: Blob;
      if (fileType === "svg") {
        const rawSvg = await editor.exportSvg();
        file = optimizeSvg ? new Blob([optimizeSvgMarkup(await rawSvg.text())], { type: "image/svg+xml" }) : rawSvg;
      } else if (fileType === "zip") {
        const docsToZip: Array<{ name: string; d: Doc }> =
          zipMode === "social"
            ? SOCIAL_PACK_TARGETS.map((t) => ({ name: `${t.name}.png`, d: resizeDoc(doc, t).doc }))
            : zipMode === "icons"
              ? APP_ICON_SIZES.map((sz) => ({ name: `icon-${sz}x${sz}.png`, d: resizeDoc(doc, { format: "custom", width: sz, height: sz }).doc }))
              : (pageCount > 1 && pages ? pages.map((p) => (p.id === pageId ? doc : p.doc)) : [doc]).map((d, i) => ({
                  name: `page-${i + 1}.png`,
                  d,
                }));
        const loader = (await import("@/frontend/lib/images")).createImageLoader(() => {}, undefined, designId ? designPhotoLookup(designId) : undefined);
        const measureCtx = document.createElement("canvas").getContext("2d")!;
        const measure = (text: string, font: { family: string; weight: number; style: "normal" | "italic" }, sz: number) => {
          measureCtx.font = `${font.style === "italic" ? "italic " : ""}${font.weight} ${sz}px "${font.family}", system-ui, sans-serif`;
          return measureCtx.measureText(text).width;
        };
        let filters: ReturnType<typeof createFilterRenderer> | null = null;
        const filter: FilterFn = (src, w, h, f, vis) => {
          filters ??= createFilterRenderer();
          return filters.apply(src, w, h, f, vis);
        };
        const entries = [];
        for (let i = 0; i < docsToZip.length; i++) {
          const item = docsToZip[i]!;
          const blob =
            zipMode === "pages" && i === 0 && docsToZip.length === 1
              ? await editor.exportPng({ scale, transparent, ...print })
              : await exportPng(item.d, {
                  scale: zipMode === "pages" ? scale : 1,
                  transparent,
                  ...print,
                  measure,
                  image: loader.image,
                  imagesReady: loader.ready,
                  filter,
                });
          entries.push({ name: item.name, data: new Uint8Array(await blob.arrayBuffer()) });
        }
        (filters as ReturnType<typeof createFilterRenderer> | null)?.destroy();
        loader.dispose();
        file = new Blob([buildZip(entries).buffer as ArrayBuffer], { type: "application/zip" });
      } else if (fileType === "png") {
        file = await editor.exportPng({ scale, transparent, ...print });
      } else if (fileType === "jpg") {
        file = await editor.exportImage({ scale, transparent: false, format: "jpeg", quality, ...print });
      } else if (fileType === "webp") {
        file = await editor.exportImage({ scale, transparent, format: "webp", quality, ...print });
      } else if (allPages) {
        // One PDF page per design page, in order, each at its own size. The open page uses the live document.
        const pageDocs = (pages ?? []).map((p) => (p.id === pageId ? doc : p.doc));
        const pdf = await renderPagesForPdf(pageDocs, { scale, quality, ...print }, designId ? editorJpegRenderer(designPhotoLookup(designId)) : undefined);
        file = new Blob([new Uint8Array(jpegsToPdf(pdf))], { type: "application/pdf" });
      } else {
        // JPEG pixels go into a one-page PDF sized to the export (bleed and marks included) in points.
        const jpeg = await editor.exportImage({ scale, transparent: false, format: "jpeg", quality, ...print });
        const bytes = jpegToPdf(
          new Uint8Array(await jpeg.arrayBuffer()),
          { width: check.width, height: check.height },
          { width: pointsFromPixels(check.width / scale), height: pointsFromPixels(check.height / scale) },
        );
        file = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
      }
      save(file, exportFileName(doc.meta.title, scale, fileType));
      setSavedBytes(file.size);
      setPhase("done");
    } catch (e) {
      setPhase("idle");
      setError(e instanceof Error ? e.message : "Export failed. Try again.");
    }
  }

  return (
    <div ref={root} className="relative">
      <button type="button" className={buttonClass("primary", "sm")} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => onOpenChange(!open)}>
        <GlassSurface variant="primary" />
        <span className="glass-label">Export</span>
        <ChevronDown aria-hidden className="size-3.5" />
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Export"
          className="absolute top-full right-0 z-40 mt-1.5 flex w-[300px] flex-col gap-4 rounded-2xl bg-bg p-4 shadow-[0_0_0_.5px_var(--line),0_12px_32px_rgba(0,0,0,.16)]"
        >
          {account !== "user" ? (
            <SignInToDownload account={account} />
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold">Export</h2>
                <span className="text-[13px] text-muted">{fileType.toUpperCase()}</span>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-medium">File type</span>
                <Segmented name="File type" value={fileType} options={FILE_TYPES} onChange={setFileType} />
              </div>

              {fileType === "pdf" && designId !== undefined && (
                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-medium">Pages</span>
                  {pageCount > 1 ? (
                    <Segmented
                      name="Pages to export"
                      value={scope}
                      options={[
                        { value: "all", label: `All ${pageCount} pages` },
                        { value: "page", label: "This page" },
                      ]}
                      onChange={setScopeChoice}
                    />
                  ) : pagesFailed ? (
                    <p className="text-[13px] text-muted">Could not load the pages. Only this page can be exported.</p>
                  ) : pages === null ? (
                    <p className="text-[13px] text-muted">Loading pages…</p>
                  ) : null}
                </div>
              )}

              {fileType === "svg" && (
                <>
                  <p className="text-[13px] text-muted">
                    Shapes and text stay sharp at any size. Charts, stickers, curved text and filtered photos are included as pictures.
                  </p>
                  <div className="flex items-center justify-between text-[13px] font-medium">
                    Optimize SVG decimals
                    <Switch label="Optimize SVG" checked={optimizeSvg} onChange={setOptimizeSvg} />
                  </div>
                </>
              )}

              {fileType !== "svg" && (
              <div className="flex flex-col gap-2">
                <span id={`${id}-size`} className="text-[13px] font-medium">
                  Size
                </span>
                <div role="radiogroup" aria-labelledby={`${id}-size`} className="flex rounded-[10px] bg-field p-[3px]">
                  {SCALES.map((s) => {
                    const c = checkExport(doc, s, print);
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={scale === s}
                        onClick={() => setScale(s)}
                        className={cn(
                          "flex h-[44px] flex-1 flex-col items-center justify-center rounded-[7px] text-muted hover:text-text",
                          scale === s && "bg-(--seg) text-text shadow-(--segsh)",
                        )}
                      >
                        <span className="text-[13px] font-medium">{s}×</span>
                        <span className="text-[11px] tabular-nums">{c.ok ? `${c.width} × ${c.height}` : "Too large"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              )}

              {(fileType === "png" || fileType === "webp" || fileType === "zip") && (
                <div className="flex items-center justify-between text-[13px] font-medium">
                  Transparent background
                  <Switch label="Transparent background" checked={transparent} onChange={setTransparent} />
                </div>
              )}

              {fileType === "zip" && (
                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-medium">ZIP contents</span>
                  <Segmented
                    name="ZIP contents"
                    value={zipMode}
                    options={[
                      { value: "pages", label: "Pages" },
                      { value: "social", label: "Social (4)" },
                      { value: "icons", label: "Icons (6)" },
                    ]}
                    onChange={setZipMode}
                  />
                </div>
              )}

              {fileType === "jpg" && <p className="text-[13px] text-muted">JPG has no transparency, so the background is always included.</p>}

              {fileType !== "svg" && (
                <>
                  <div className="flex flex-col gap-2">
                    <span className="text-[13px] font-medium">Bleed</span>
                    <NumberField label="±" name="Bleed in design pixels" value={bleed} min={0} max={30} suffix="px" onCommit={setBleed} />
                  </div>

                  <div className="flex items-center justify-between text-[13px] font-medium">
                    Crop marks
                    <Switch label="Crop marks" checked={cropMarks} onChange={setCropMarks} />
                  </div>
                </>
              )}

              {(fileType === "jpg" || fileType === "webp" || fileType === "pdf") && <Slider label="Quality" value={quality} min={0.5} max={1} onChange={(v) => setQuality(v)} />}

              {(error ?? (!check.ok && check.reason)) && (
                <p role="alert" className="text-[13px] text-danger">
                  {error ?? (!check.ok && check.reason)}
                </p>
              )}

              <Button
                onClick={() => void download()}
                loading={phase === "rendering"}
                disabled={!editor || !check.ok || pagesPending}
                icon={phase === "done" ? <Check aria-hidden className="size-4" /> : phase === "idle" ? <Download aria-hidden className="size-4" /> : undefined}
              >
                {phase === "rendering" ? "Rendering…" : phase === "done" ? `Downloaded${savedBytes === null ? "" : `, ${formatFileSize(savedBytes)}`}` : "Download"}
              </Button>
              <div className="rounded-lg bg-field px-2.5 py-1.5 text-[11px] text-muted">
                {(() => {
                  const p = computePrintDimensions(doc.artboard.width, doc.artboard.height, 300);
                  return `${reduceAspectRatio(doc.artboard.width, doc.artboard.height)} ratio | ${p.widthIn} x ${p.heightIn} in at 300 DPI`;
                })()}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={htmlCopied ? <Check aria-hidden className="size-3.5" /> : <Code2 aria-hidden className="size-3.5" />}
                  onClick={() => {
                    const html = exportDocHtmlCss(doc);
                    void navigator.clipboard?.writeText(html).catch(() => {});
                    setHtmlCopied(true);
                    setTimeout(() => setHtmlCopied(false), 1800);
                  }}
                >
                  {htmlCopied ? "Copied HTML" : "Copy HTML"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={tokensCopied ? <Check aria-hidden className="size-3.5" /> : <Code2 aria-hidden className="size-3.5" />}
                  onClick={() => {
                    const colors = designColors(doc, 10);
                    const fonts = [...new Set(Object.values(doc.nodes).map((n) => ("font" in n && n.font?.family ? n.font.family : "")).filter(Boolean))];
                    const css = exportCssDesignTokens(colors, fonts);
                    void navigator.clipboard?.writeText(css).catch(() => {});
                    setTokensCopied(true);
                    setTimeout(() => setTokensCopied(false), 1800);
                  }}
                >
                  {tokensCopied ? "Copied CSS" : "CSS tokens"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={tailwindCopied ? <Check aria-hidden className="size-3.5" /> : <Code2 aria-hidden className="size-3.5" />}
                  onClick={() => {
                    void navigator.clipboard?.writeText(buildTailwindTokensSnippet(doc)).catch(() => {});
                    setTailwindCopied(true);
                    setTimeout(() => setTailwindCopied(false), 1800);
                  }}
                >
                  {tailwindCopied ? "Copied @theme" : "Tailwind v4"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={manifestCopied ? <Check aria-hidden className="size-3.5" /> : <Code2 aria-hidden className="size-3.5" />}
                  onClick={() => {
                    void navigator.clipboard?.writeText(buildDevJsonManifest(doc)).catch(() => {});
                    setManifestCopied(true);
                    setTimeout(() => setManifestCopied(false), 1800);
                  }}
                >
                  {manifestCopied ? "Copied JSON" : "Dev manifest"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** What a visitor who isn't signed in sees in place of the export settings. */
function SignInToDownload({ account }: { account: Exclude<Account, "user"> }) {
  if (account === "checking") {
    return (
      <p role="status" className="text-[13px] text-muted">
        Checking your account…
      </p>
    );
  }
  if (account === "failed") {
    return (
      <p role="alert" className="text-[13px] text-danger">
        Couldn’t check whether you’re signed in. Close this and try again.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <LockKeyhole aria-hidden className="size-4 text-muted" />
        <h2 className="text-sm font-semibold">Sign in to download</h2>
      </div>
      <p className="text-[13px] leading-[1.45] text-muted">
        Downloading a design as PNG, JPG, PDF or SVG needs a free account. Your design stays in this browser, and it moves to your account
        when you sign in.
      </p>
      <ButtonLink href="/signin">Sign in</ButtonLink>
    </div>
  );
}
