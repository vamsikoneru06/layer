"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/frontend/components/brand/logo";
import { Button, ButtonLink } from "@/frontend/components/ui/button";
import { ApiError, getMe } from "@/frontend/lib/api";
import { acceptInvite, previewInvite } from "@/frontend/lib/collab";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "ready"; designId: string; title: string; ownerName: string; joined: boolean }
  | { kind: "error"; message: string };

const messageOf = (err: unknown) => {
  if (err instanceof ApiError && err.status === 410) return "This invite link was turned off by the design's owner. Ask them for a new one.";
  if (err instanceof ApiError && err.status === 404) return "This invite link doesn't work. Check that you copied all of it, or ask the design's owner for a new one.";
  return err instanceof Error && err.message ? err.message : "Something went wrong. Try again.";
};

/** Where an invite link lands: sign in if needed, see whose design it is, then join it as an editor. */
export function InviteView({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (!(await getMe())) return live && setState({ kind: "signed-out" });
        const found = await previewInvite(token);
        if (live) setState({ kind: "ready", ...found });
      } catch (err) {
        if (live) setState({ kind: "error", message: messageOf(err) });
      }
    })();
    return () => {
      live = false;
    };
  }, [token]);

  async function join(designId: string) {
    setJoining(true);
    setJoinError(null);
    try {
      await acceptInvite(token);
      router.push(`/edit/${designId}`);
    } catch (err) {
      setJoinError(messageOf(err));
      setJoining(false);
    }
  }

  return (
    <main className="flex min-h-svh flex-col bg-bg px-6 py-8 text-text sm:px-14">
      <Logo />
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-4 py-12">
        {state.kind === "loading" && <p className="text-sm text-muted">Opening the invite…</p>}

        {state.kind === "signed-out" && (
          <>
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">Sign in to edit this design</h1>
            <p className="text-sm text-muted">Someone invited you to edit one of their designs on VASH. Sign in or create an account, and you come back here.</p>
            <ButtonLink href={`/signin?next=${encodeURIComponent(`/invite/${token}`)}`} size="lg" className="w-full">
              Sign in
            </ButtonLink>
          </>
        )}

        {state.kind === "ready" && (
          <>
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">
              {state.joined ? "You can already edit this design" : `${state.ownerName || "Someone"} invited you to edit a design`}
            </h1>
            <p className="text-base font-medium">{state.title}</p>
            {!state.joined && (
              <p className="text-sm text-muted">
                You can edit every page and use your own photos in it. The owner and the other editors see your name, and which page you are on, while
                you have it open. The design stays the owner&apos;s: they can remove you at any time.
              </p>
            )}
            {joinError && (
              <p role="alert" className="text-sm text-danger">
                {joinError}
              </p>
            )}
            {state.joined ? (
              <ButtonLink href={`/edit/${state.designId}`} size="lg" className="w-full">
                Open the design
              </ButtonLink>
            ) : (
              <Button size="lg" className="w-full" onClick={() => void join(state.designId)} loading={joining}>
                Join and open
              </Button>
            )}
          </>
        )}

        {state.kind === "error" && (
          <>
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">This invite can&apos;t be used</h1>
            <p role="alert" className="text-sm text-muted">
              {state.message}
            </p>
            <ButtonLink href="/designs" variant="secondary" size="lg" className="w-full">
              Go to your designs
            </ButtonLink>
          </>
        )}
      </div>
    </main>
  );
}
