"use client";

import { useEffect, useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { getMe } from "@/frontend/lib/api";

/** The request an AI assistant sends the user to, after it registered with VASH. Values come from the URL. */
type Request = { client_id: string; redirect_uri: string; code_challenge: string; state?: string };
type Client = { client_id: string; client_name: string; redirect_uris: string[] };
type View = { kind: "loading" } | { kind: "invalid"; message: string } | { kind: "ready"; request: Request; client: Client };

const invalid = (message: string): View => ({ kind: "invalid", message });

/** Asks the signed-in user whether an assistant may connect to their VASH account, and at what level of access. */
export function ConsentView() {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [access, setAccess] = useState<"read" | "write">("read");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const request = {
      client_id: q.get("client_id") ?? "",
      redirect_uri: q.get("redirect_uri") ?? "",
      code_challenge: q.get("code_challenge") ?? "",
      state: q.get("state") ?? undefined,
    };
    if (q.get("response_type") !== "code" || q.get("code_challenge_method") !== "S256" || !request.client_id || !request.redirect_uri || !request.code_challenge) {
      setView(invalid("This connection request is incomplete. Start again from your assistant."));
      return;
    }
    let cancelled = false;
    (async () => {
      // Signed out: sign in first, then come back to this exact request.
      if (!(await getMe())) {
        window.location.replace(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      const res = await fetch(`/api/oauth/client?client_id=${encodeURIComponent(request.client_id)}`);
      if (!res.ok) return !cancelled && setView(invalid("This assistant isn't registered with VASH. Start again from the assistant."));
      const client = (await res.json()) as Client;
      if (!client.redirect_uris.includes(request.redirect_uri)) {
        return !cancelled && setView(invalid("The return address doesn't match the one this assistant registered."));
      }
      if (cancelled) return;
      // Read by default even when the assistant asks for write: changing designs is a choice the person makes here.
      setAccess("read");
      setView({ kind: "ready", request, client });
    })().catch(() => !cancelled && setView(invalid("Couldn't load this request. Try again.")));
    return () => {
      cancelled = true;
    };
  }, []);

  async function decide(decision: "allow" | "deny") {
    if (view.kind !== "ready" || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { request } = view;
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client_id: request.client_id,
          redirect_uri: request.redirect_uri,
          code_challenge: request.code_challenge,
          code_challenge_method: "S256",
          state: request.state,
          access,
          decision,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(problem?.detail ?? "Something went wrong. Try again.");
      }
      const { redirect } = (await res.json()) as { redirect: string };
      window.location.assign(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  if (view.kind === "loading") return <p className="text-sm text-muted">Loading the request…</p>;
  if (view.kind === "invalid") return <p className="text-sm">{view.message}</p>;

  const { client, request } = view;
  const host = new URL(request.redirect_uri).host;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[clamp(26px,4vw,34px)] leading-[1.05] font-bold tracking-[-0.03em]">Connect {client.client_name} to VASH?</h1>
        <p className="text-sm text-muted">
          {client.client_name} will be able to read your designs
          {access === "write" ? ", add and change text, shapes and photos, and make new designs." : "."} It works with your account; you can disconnect it at any
          time in Settings.
        </p>
        <p className="text-sm text-muted">
          After you allow it, you&apos;ll be sent back to {host}. The assistant chose its own name; only allow it if you started this from an
          assistant you trust at that address.
        </p>
      </div>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-2 font-medium">Access</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="access" value="read" checked={access === "read"} onChange={() => setAccess("read")} />
          Read only
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="access" value="write" checked={access === "write"} onChange={() => setAccess("write")} />
          Read and edit
        </label>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button onClick={() => decide("allow")} loading={busy}>
          Allow
        </Button>
        <Button variant="secondary" onClick={() => decide("deny")} disabled={busy}>
          Deny
        </Button>
      </div>
    </div>
  );
}
