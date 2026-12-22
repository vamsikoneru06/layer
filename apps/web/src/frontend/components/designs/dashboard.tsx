"use client";

import { OCCASION_DOMAINS, OCCASION_THEMES } from "@vash/engine";
import { categoryLabel, FORMATS, LIMITS, VIDEO_FORMATS, type Doc, type StaticFormatKey, type VideoFormatKey } from "@vash/schema";
import { Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSession } from "@/frontend/components/app/session";
import { DocPreview } from "@/frontend/components/templates/doc-preview";
import { formatLabel, loadTemplateDoc } from "@/frontend/components/templates/templates-view";
import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { EmptyState } from "@/frontend/components/ui/empty-state";
import { listDesigns, listTemplates, type DesignItem, type TemplateItem } from "@/frontend/lib/api";
import { editedLabel, firstName, greeting } from "@/frontend/lib/designs";
import { cn } from "@/frontend/lib/utils";
import { DesignThumb } from "./design-thumb";
import { LocalDesignsGrid, useLocalDesigns } from "./local-designs-grid";
import { useCreateDesign } from "./use-create-design";

// Outline sizes are the handoff's, drawn to read at a glance rather than to scale.
const SIZES = { ...FORMATS, ...VIDEO_FORMATS };

const PRESETS: { format: StaticFormatKey | VideoFormatKey; name: string; w: number; h: number }[] = [
  { format: "ig-post", name: "Instagram post", w: 40, h: 40 },
  { format: "ig-portrait", name: "Portrait post", w: 40, h: 50 },
  { format: "ig-story", name: "Story", w: 30, h: 52 },
  { format: "yt-thumbnail", name: "YouTube thumbnail", w: 60, h: 34 },
  { format: "poster", name: "Poster", w: 38, h: 52 },
  { format: "invitation", name: "Invitation", w: 38, h: 54 },
  { format: "presentation", name: "Presentation", w: 60, h: 34 },
  { format: "document", name: "A4 document", w: 37, h: 52 },
  { format: "yt-banner", name: "YouTube banner", w: 60, h: 34 },
  { format: "linkedin-banner", name: "LinkedIn banner", w: 64, h: 16 },
  { format: "x-header", name: "X header", w: 60, h: 20 },
  { format: "fb-cover", name: "Facebook cover", w: 62, h: 24 },
  { format: "video-vertical", name: "Vertical video", w: 30, h: 53 },
  { format: "video-landscape", name: "Landscape video", w: 60, h: 34 },
];

function SectionHead({ title, link }: { title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="text-lg font-semibold tracking-[-0.02em]">{title}</h2>
      {link && (
        <Link href={link.href} className="text-sm text-muted hover:text-text">
          {link.label}
        </Link>
      )}
    </div>
  );
}

function PresetCard({ name, size, w, h, dashed, busy, onClick }: { name: string; size: string; w: number; h: number; dashed?: boolean; busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-busy={busy || undefined}
      className="flex h-[140px] flex-col justify-between rounded-2xl bg-bg2 p-3.5 text-left transition-[transform,box-shadow] duration-200 ease-(--ease) hover:-translate-y-[3px] hover:shadow-[0_14px_30px_rgba(0,0,0,.12),inset_0_0_0_.5px_var(--line)] active:translate-y-[-1px] active:scale-[.99]"
    >
      <span className="flex h-[60px] items-center justify-center">
        {busy ? (
          <span className="size-5 rounded-full border-2 border-muted border-r-transparent motion-safe:animate-[lyr-spin_.7s_linear_infinite]" />
        ) : (
          <span className={cn("rounded-[5px] border-[1.5px] border-muted", dashed && "border-dashed")} style={{ width: w, height: h }} />
        )}
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{name}</span>
        <span className="text-xs text-muted">{size}</span>
      </span>
    </button>
  );
}

function PixelField({ label, value, onChange, invalid }: { label: string; value: string; onChange: (v: string) => void; invalid: boolean }) {
  return (
    <label className="flex flex-col gap-2 text-[13px] font-medium">
      {label}
      <input className="field tabular-nums" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.trim())} aria-invalid={invalid || undefined} />
    </label>
  );
}

function CustomSizeDialog({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (size: { width: number; height: number }) => void }) {
  const [width, setWidth] = useState("1080");
  const [height, setHeight] = useState("1350");
  const valid = (v: string) => /^\d+$/.test(v) && +v >= LIMITS.artboardMin && +v <= LIMITS.artboardMax;
  const ok = valid(width) && valid(height);

  return (
    <Dialog open={open} onClose={onClose} title="Custom size">
      <form
        className="flex flex-col gap-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (ok) onCreate({ width: +width, height: +height });
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <PixelField label="Width" value={width} onChange={setWidth} invalid={!valid(width)} />
          <PixelField label="Height" value={height} onChange={setHeight} invalid={!valid(height)} />
        </div>
        <p className={cn("text-[13px]", ok ? "text-muted" : "text-danger")}>
          Pixels, from {LIMITS.artboardMin} to {LIMITS.artboardMax.toLocaleString("en-US")} on each side.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ok}>
            Create design
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function HomeTemplateCard({ t }: { t: TemplateItem }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  useEffect(() => {
    let live = true;
    void loadTemplateDoc(t.id).then((d) => live && setDoc(d), () => {});
    return () => {
      live = false;
    };
  }, [t.id]);
  return (
    <Link href={`/templates/${t.id}`} className="group flex flex-col gap-2.5 rounded-[14px]">
      <div className="flex h-[180px] items-center justify-center rounded-[14px] bg-bg2 p-4 transition-[transform,box-shadow] duration-200 ease-(--ease) group-hover:-translate-y-[3px] group-hover:shadow-[0_14px_30px_rgba(0,0,0,.12),inset_0_0_0_.5px_var(--line)]">
        {doc ? (
          <DocPreview doc={doc} box={{ width: 190, height: 150 }} />
        ) : (
          <div aria-hidden className="h-full max-w-full rounded-[3px] bg-field" style={{ aspectRatio: `${t.width} / ${t.height}` }} />
        )}
      </div>
      <span className="flex flex-col gap-0.5 px-0.5">
        <span className="truncate text-sm font-medium">{t.title}</span>
        <span className="text-xs text-muted">
          {formatLabel(t.format)} · {categoryLabel(t.category)}
        </span>
      </span>
    </Link>
  );
}

function FeaturedTemplates() {
  const [items, setItems] = useState<TemplateItem[] | null>(null);
  useEffect(() => {
    let live = true;
    listTemplates({ limit: 4 })
      .then((page) => live && setItems(page.items))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, []);
  if (items !== null && items.length === 0) return null;
  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">Start from a template</h2>
        <div className="flex items-center gap-4 text-sm text-muted">
          <Link href="/templates?format=video-vertical" className="hover:text-text">
            Video reels
          </Link>
          <Link href="/templates" className="hover:text-text">
            All templates
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(items ?? Array.from({ length: 4 }, () => null)).map((t, i) =>
          t ? (
            <HomeTemplateCard key={t.id} t={t} />
          ) : (
            <div key={i} className="flex flex-col gap-2.5">
              <div className="h-[180px] animate-[shimmer_1.4s_ease-in-out_infinite] rounded-[14px] bg-bg2" />
              <div className="h-4 w-2/3 rounded bg-field" />
            </div>
          ),
        )}
      </div>
    </section>
  );
}

function GuestRecentDesigns() {
  const { designs, error, remove } = useLocalDesigns(5);
  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (designs?.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles />}
        title="No designs yet"
        body="Pick a size above or a template. No account needed: designs are saved in this browser until you sign in."
      />
    );
  }
  return designs ? <LocalDesignsGrid designs={designs} onDelete={(id) => void remove(id)} /> : null;
}

function RecentDesigns() {
  const session = useSession();
  const [designs, setDesigns] = useState<DesignItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session.status !== "user") return;
    listDesigns({ limit: 5 })
      .then((page) => setDesigns(page.items))
      .catch((err: Error) => setError(err.message));
  }, [session.status]);

  if (session.status === "guest") return <GuestRecentDesigns />;
  const failure = session.status === "error" ? session.message : error;
  if (failure) return <p className="text-sm text-danger">{failure}</p>;
  if (designs?.length === 0) {
    return <EmptyState icon={<Sparkles />} title="No designs yet" body="Pick a size above to start." />;
  }
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {(designs ?? Array.from({ length: 5 }, () => null)).map((d, i) =>
        d ? (
          <Link key={d.id} href={`/edit/${d.id}`} className="group flex flex-col gap-2.5 rounded-[14px]">
            <DesignThumb
              width={d.width}
              height={d.height}
              box={{ width: 190, height: 150 }}
              assetId={d.thumbnailAssetId}
              className="h-[180px] transition-[transform,box-shadow] duration-200 ease-(--ease) group-hover:-translate-y-[3px] group-hover:shadow-[0_14px_30px_rgba(0,0,0,.12),inset_0_0_0_.5px_var(--line)]"
            />
            <span className="flex flex-col gap-0.5 px-0.5">
              <span className="truncate text-sm font-medium">{d.title}</span>
              <span className="text-xs text-muted">{editedLabel(d.updatedAt)}</span>
            </span>
          </Link>
        ) : (
          <div key={i} className="flex flex-col gap-2.5">
            <div className="h-[180px] animate-[shimmer_1.4s_ease-in-out_infinite] rounded-[14px] bg-bg2" />
            <div className="h-4 w-2/3 rounded bg-field" />
          </div>
        ),
      )}
    </div>
  );
}

export function Dashboard() {
  const router = useRouter();
  const session = useSession();
  const { create, busy } = useCreateDesign();
  const [customOpen, setCustomOpen] = useState(false);
  const [hello, setHello] = useState<string | null>(null);
  const [shortcut, setShortcut] = useState<string | null>(null);
  const [selectedTheme, setSelectedTheme] = useState<string>(OCCASION_THEMES[0]!.id);
  const [domainKind, setDomainKind] = useState<"all" | "Occasion" | "Domain">("all");
  const search = useRef<HTMLInputElement>(null);

  // Local time decides the greeting, and the platform the shortcut, so both are only known in the browser.
  useEffect(() => {
    setHello(greeting());
    setShortcut(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const name = session.status === "user" ? firstName(session.me.name) : null;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="min-h-[41px] text-[clamp(30px,5vw,40px)] leading-[1.02] font-bold tracking-[-0.035em]">
          {hello && session.status !== "loading" ? `${hello}${name ? `, ${name}` : ""}` : ""}
        </h1>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = search.current?.value.trim();
            router.push(q ? `/designs?q=${encodeURIComponent(q)}` : "/designs");
          }}
          className="glass-secondary flex h-[42px] w-full items-center gap-2.5 rounded-xl px-4 text-sm text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-text lg:w-[320px]"
        >
          <Search aria-hidden className="size-[17px] flex-none" />
          <input ref={search} name="q" aria-label="Search designs" placeholder="Search designs" className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-muted" />
          {shortcut && (
            <kbd className="hidden h-5 min-w-5 items-center justify-center rounded-[5px] bg-field px-[5px] font-sans text-[11px] font-medium text-muted shadow-[inset_0_-1px_0_var(--line)] sm:inline-flex">
              {shortcut}
            </kbd>
          )}
        </form>
      </div>

      <section id="create" className="flex scroll-mt-10 flex-col gap-3.5">
        <SectionHead title="Create a design" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {PRESETS.map((p) => (
            <PresetCard
              key={p.format}
              name={p.name}
              size={`${SIZES[p.format].width} × ${SIZES[p.format].height}`}
              w={p.w}
              h={p.h}
              busy={busy === p.format}
              onClick={() => create(p.format, p.format)}
            />
          ))}
          <PresetCard
            name="Custom size…"
            size="Any size"
            w={46}
            h={38}
            dashed
            busy={busy === "custom"}
            onClick={() => setCustomOpen(true)}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3.5">
        <SectionHead title="Continue editing" link={session.status === "user" ? { href: "/designs", label: "All designs" } : undefined} />
        <RecentDesigns />
      </section>

      <section className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">Templates by occasion & domain</h2>
            <p className="text-xs text-muted">Pick a mood theme, then open any occasion or domain ready to customize.</p>
          </div>
          <div role="group" aria-label="Filter occasions and domains" className="flex gap-1">
            {(
              [
                ["all", "All (15)"],
                ["Occasion", "Occasions"],
                ["Domain", "Domains"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setDomainKind(k)}
                className={cn("h-7 rounded-lg px-2.5 text-xs font-medium", domainKind === k ? "bg-text text-bg" : "bg-bg2 text-muted hover:text-text")}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-label="Choose a theme" className="flex flex-wrap gap-2">
          {OCCASION_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTheme(t.id)}
              aria-pressed={selectedTheme === t.id}
              className={cn(
                "flex h-8 items-center gap-2 rounded-lg px-3 text-xs font-medium transition",
                selectedTheme === t.id ? "bg-text text-bg" : "bg-bg2 text-text hover:bg-field",
              )}
            >
              <span className="flex items-center gap-1">
                <span className="size-3 rounded-sm border border-black/15" style={{ backgroundColor: t.background }} />
                <span className="size-3 rounded-sm border border-black/15" style={{ backgroundColor: t.accent }} />
              </span>
              {t.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {OCCASION_DOMAINS.filter((d) => domainKind === "all" || d.kind === domainKind).map((d) => {
            const th = OCCASION_THEMES.find((x) => x.id === selectedTheme) ?? OCCASION_THEMES[0]!;
            return (
              <button
                key={d.id}
                type="button"
                disabled={busy === `occ-${d.id}`}
                onClick={() => create(`occ-${d.id}`, "ig-post", undefined, { occasionId: d.id, themeId: th.id })}
                className="flex flex-col justify-between gap-2 rounded-2xl bg-bg2 p-3.5 text-left transition-[transform,box-shadow] duration-200 ease-(--ease) hover:-translate-y-[2px] hover:shadow-[0_12px_24px_rgba(0,0,0,.1),inset_0_0_0_.5px_var(--line)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: th.accent, color: th.id === "botanical-ivory" ? "#18181B" : "#111216" }}>
                    {d.kind}
                  </span>
                  <span className="size-3.5 rounded border border-black/15" style={{ backgroundColor: th.background }} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-text">{d.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-muted">{d.shortNote}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <FeaturedTemplates />

      <CustomSizeDialog
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onCreate={(size) => {
          setCustomOpen(false);
          create("custom", "custom", size);
        }}
      />
    </div>
  );
}
