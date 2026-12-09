"use client";

import { Copy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { DocPreview, redrawPreviews } from "@/components/templates/doc-preview";
import { Button, ButtonLink } from "@/components/ui/button";
import { ApiError, copySharedDesign, getSharedDesign, type SharedDesign } from "@/lib/api";
import { createImageLoader } from "@/lib/images";

type Load = { state: "loading" } | { state: "ready"; shared: SharedDesign } | { state: "error"; title: string; body: string };

function loadError(e: unknown): Extract<Load, { state: "error" }> {
  if (e instanceof ApiError && e.status === 404) return { state: "error", title: "This link doesn't work", body: "Check that you copied the whole link, or ask the person who sent it for a new one." };
  if (e instanceof ApiError && e.status === 410) return { state: "error", title: "This link is turned off", body: "The person who shared this design turned the link off. Ask them for a new one." };
  return { state: "error", title: "This design didn't load", body: e instanceof Error ? e.message : "Something went wrong. Try again." };
}

/** A magic-link account may have no name yet; then the handle, or no byline at all. */
function sharedBy(owner: SharedDesign["owner"]): string | null {
  const name = owner.name.trim();
  if (name && owner.handle) return `${name} (@${owner.handle})`;
  return name || (owner.handle ? `@${owner.handle}` : null);
}

const savedOn =(iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export function SharedView({ token }: { token: string }) {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<{ message: string; signIn: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    getSharedDesign(token).then(
      (shared) => live && setLoad({ state: "ready", shared }),
      (e: unknown) => live && setLoad(loadError(e)),
    );
    return () => {
      live = false;
    };
  }, [token]);

  // The share response already carries short-lived URLs for the design's photos.
  const loader = useMemo(() => {
    if (load.state !== "ready") return undefined;
    const given = load.shared.assets;
    return createImageLoader(redrawPreviews, async (ids) => ({ assets: given.filter((a) => ids.includes(a.id)) }));
  }, [load]);

  async function makeCopy() {
    setCopying(true);
    setCopyError(null);
    try {
      const { id } = await copySharedDesign(token);
      router.push(`/edit/${id}`);
    } catch (e) {
      setCopying(false);
      const signIn = e instanceof ApiError && e.status === 401;
      setCopyError({ message: signIn ? "Sign in to make a copy. Then open this link again." : e instanceof Error ? e.message : "The copy wasn't made. Try again.", signIn });
    }
  }

  return (
    <main className="flex min-h-svh flex-col bg-bg text-text">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
      </header>

      <section className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col items-center gap-8 px-4 pb-10 sm:px-8 lg:flex-row lg:items-start">
        {load.state === "loading" && <p className="mx-auto py-24 text-sm text-muted">Loading the design…</p>}

        {load.state === "error" && (
          <div className="mx-auto flex max-w-[420px] flex-col gap-3 py-24 text-center">
            <h1 className="text-xl font-semibold">{load.title}</h1>
            <p className="text-sm text-muted">{load.body}</p>
            <ButtonLink href="/templates" variant="secondary" className="mx-auto mt-2">
              Browse templates
            </ButtonLink>
          </div>
        )}

        {load.state === "ready" && (
          <>
            <div className="flex aspect-square w-full max-w-[640px] items-center justify-center rounded-2xl bg-bg2 p-6">
              <DocPreview doc={load.shared.design.doc} box={{ width: 640, height: 640 }} loader={loader} />
            </div>
            <div className="flex w-full max-w-[640px] flex-col gap-4 lg:max-w-[340px] lg:pt-6">
              <div className="flex flex-col gap-1">
                <h1 className="text-xl font-semibold break-words">{load.shared.design.title}</h1>
                <p className="text-sm text-muted">
                  {sharedBy(load.shared.owner) && `Shared by ${sharedBy(load.shared.owner)}. `}Last saved {savedOn(load.shared.design.updatedAt)}.
                </p>
              </div>
              <p className="text-sm text-muted">
                You can look at this design but not change it. Make a copy to edit your own version: it goes into your account with copies of
                its photos, which count toward your storage.
              </p>
              <Button onClick={() => void makeCopy()} loading={copying} icon={<Copy aria-hidden className="size-4" />}>
                Make a copy
              </Button>
              {copyError && (
                <p role="alert" className="text-[13px] text-danger">
                  {copyError.message}{" "}
                  {copyError.signIn && (
                    <Link href="/signin" className="font-medium text-text underline underline-offset-2">
                      Sign in
                    </Link>
                  )}
                </p>
              )}
            </div>
          </>
        )}
      </section>

      <footer className="flex justify-center gap-4 px-4 pb-6 text-xs text-muted">
        <Link href="/terms" className="hover:text-text">
          Terms
        </Link>
        <Link href="/privacy" className="hover:text-text">
          Privacy
        </Link>
      </footer>
    </main>
  );
}
