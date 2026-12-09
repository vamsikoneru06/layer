"use client";

import { Check, Copy, Link2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { createShareLink, listShareLinks, turnOffShareLink, type ShareLink } from "@/lib/api";

const madeOn = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function SharePopover({ designId }: { designId: string }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [fresh, setFresh] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    listShareLinks(designId).then(
      (r) => live && setLinks(r.items),
      (e: unknown) => live && setError(e instanceof Error ? e.message : "Your links didn't load."),
    );
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    // Capture phase, like Export, so the editor never sees this Escape and deselects the layer.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      root.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      live = false;
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, designId]);

  async function create() {
    setBusy("create");
    setError(null);
    try {
      const link = await createShareLink(designId);
      setFresh({ id: link.id, url: link.url });
      setLinks((l) => [{ id: link.id, createdAt: link.createdAt }, ...(l ?? [])]);
      setCopied(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The link wasn't made. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Your browser blocked copying. Select the link and copy it yourself.");
    }
  }

  async function turnOff(linkId: string) {
    setBusy(linkId);
    setError(null);
    try {
      await turnOffShareLink(designId, linkId);
      setLinks((l) => l?.filter((x) => x.id !== linkId) ?? null);
      if (fresh?.id === linkId) setFresh(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The link is still on. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div ref={root} className="relative">
      <button type="button" className={buttonClass("secondary", "sm")} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Link2 aria-hidden className="size-3.5" />
        <span className="glass-label">Share</span>
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Share"
          className="absolute top-full right-0 z-40 mt-1.5 flex w-[320px] flex-col gap-4 rounded-2xl bg-bg p-4 shadow-[0_0_0_.5px_var(--line),0_12px_32px_rgba(0,0,0,.16)]"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold">Share a view-only link</h2>
            <p className="text-[13px] text-muted">
              Anyone with the link sees the latest saved version and your name, and can make their own copy. Turn a link off to stop it working.
            </p>
          </div>

          {fresh ? (
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  readOnly
                  aria-label="Share link"
                  value={fresh.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-9 min-w-0 flex-1 rounded-lg bg-field px-2.5 text-[13px] text-text outline-none focus:outline-2 focus:outline-offset-1 focus:outline-text"
                />
                <Button size="sm" onClick={() => void copy(fresh.url)} icon={copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}>
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <p className="text-[12px] text-muted">Copy it now. VASH keeps only a fingerprint of each link, so it can&apos;t show this one again.</p>
            </div>
          ) : (
            <Button onClick={() => void create()} loading={busy === "create"} icon={<Link2 aria-hidden className="size-4" />}>
              Create link
            </Button>
          )}

          {links && links.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-medium">Links that work now</span>
              <ul className="flex flex-col gap-1">
                {links.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="text-muted">Made {madeOn(l.createdAt)}</span>
                    <Button size="sm" variant="secondary" onClick={() => void turnOff(l.id)} loading={busy === l.id}>
                      Turn off
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
