"use client";

import type { Doc } from "@vash/schema";
import { Link2Off, SearchX, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DocPreview } from "@/frontend/components/templates/doc-preview";
import { Button } from "@/frontend/components/ui/button";
import { StatusScreen } from "@/frontend/components/ui/status-screen";
import { ApiError, request } from "@/frontend/lib/api";
import { createImageLoader } from "@/frontend/lib/images";
import { ShareComments } from "./share-comments";

type SharedView = {
  design: { title: string; width: number; height: number; doc: Doc };
  /** Every page in order, the first (the design itself) included. */
  pages: { id: string; position: number; doc: Doc }[];
  owner: { name: string; handle: string | null };
  /** The design's photos, resolved by the server for this link. */
  assets: { id: string; url: string }[];
};

type Gone = "revoked" | "missing" | "error";

/** A shared design, read-only, with its comments under it. Visitors need no account. */
export function SharedDesignView({ token }: { token: string }) {
  const [view, setView] = useState<SharedView | null>(null);
  const [gone, setGone] = useState<Gone | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Visitors have no account, so the photos come from this link's own list. A photo arriving bumps `tick`, which redraws the preview.
  const [tick, setTick] = useState(0);
  const photos = useMemo(() => (view ? createImageLoader(() => setTick((t) => t + 1), undefined, async () => ({ assets: view.assets })) : undefined), [view]);

  useEffect(() => {
    let live = true;
    request<SharedView>(`/api/shared/${token}`)
      .then((res) => live && setView(res))
      .catch((err: unknown) => {
        if (!live) return;
        const status = err instanceof ApiError ? err.status : 0;
        setGone(status === 410 ? "revoked" : status === 404 ? "missing" : "error");
      });
    return () => {
      live = false;
    };
  }, [token, attempt]);

  if (gone === "revoked") {
    return (
      <StatusScreen icon={<Link2Off aria-hidden />} title="This link is off" body="The owner has turned off this link, so the design can't be seen here.">
        {null}
      </StatusScreen>
    );
  }
  if (gone === "missing") {
    return (
      <StatusScreen icon={<SearchX aria-hidden />} title="Link not found" body="Check the address, or ask the owner for a new link.">
        {null}
      </StatusScreen>
    );
  }
  if (gone === "error") {
    return (
      <StatusScreen icon={<TriangleAlert aria-hidden />} title="Couldn't open this design" body="Check your connection and try again.">
        <Button
          onClick={() => {
            setGone(null);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </StatusScreen>
    );
  }
  if (!view) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-bg text-sm text-muted">
        <p>Loading design…</p>
      </main>
    );
  }

  const { design, owner, pages } = view;
  const byline = owner.name ? `${owner.name}${owner.handle ? ` (@${owner.handle})` : ""}` : owner.handle ? `@${owner.handle}` : null;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[640px] flex-col gap-8 bg-bg px-4 py-8 text-text sm:px-6 sm:py-12">
      <header className="flex flex-col gap-1">
        <h1 className="break-words text-2xl font-semibold tracking-[-0.02em]">{design.title}</h1>
        {byline && <p className="text-sm text-muted">Shared by {byline}</p>}
      </header>
      {pages.map((page, i) => (
        <figure key={page.id} className="flex flex-col gap-2">
          <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-bg2">
            <DocPreview key={tick} doc={page.doc} photos={photos} box={{ width: 640, height: 640 }} className="max-h-full max-w-full" />
          </div>
          {pages.length > 1 && (
            <figcaption className="text-sm text-muted">
              Page {i + 1} of {pages.length}
            </figcaption>
          )}
        </figure>
      ))}
      <ShareComments token={token} onGone={() => setGone("revoked")} />
    </main>
  );
}
