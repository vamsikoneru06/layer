"use client";

import { Copy, Trash2 } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/frontend/components/ui/button";
import { Select } from "@/frontend/components/ui/select";
import { useToast } from "@/frontend/components/ui/toast";
import { ApiError, createToken, listTokens, revokeToken, type ApiToken } from "@/frontend/lib/api";

const NAME_MAX = 60;
const errorText = (err: unknown) => (err instanceof ApiError || err instanceof Error ? err.message : "Something went wrong. Try again.");
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Lets an AI assistant the user runs (such as Claude Code) read and, if allowed, edit their designs through MCP. */
export function AssistantSection() {
  const id = useId();
  const toast = useToast();
  const [tokens, setTokens] = useState<ApiToken[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [name, setName] = useState("");
  const [access, setAccess] = useState<"read" | "write">("write");
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    listTokens()
      .then(setTokens)
      .catch(() => setLoadFailed(true));
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    const label = name.trim();
    if (!label || creating) return;
    setCreating(true);
    try {
      const made = await createToken(label, access);
      setFresh(made.token);
      setName("");
      setTokens((list) => [made, ...(list ?? [])]);
    } catch (err) {
      toast({ message: errorText(err) });
    } finally {
      setCreating(false);
    }
  }

  async function disconnect(token: ApiToken) {
    try {
      await revokeToken(token.id);
      setTokens((list) => (list ?? []).filter((t) => t.id !== token.id));
      toast({ message: `${token.name} is disconnected.` });
    } catch (err) {
      toast({ message: errorText(err) });
    }
  }

  const endpoint = `${origin}/api/mcp`;
  const command = `claude mcp add --transport http vash ${endpoint} --header "Authorization: Bearer ${fresh ?? "<your connection token>"}"`;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">AI assistants</h2>
        <p className="text-sm text-muted">
          Let an assistant you already use, such as Claude Code, list and edit your designs. It uses its own provider and account; VASH runs no AI model.
          Your photo files are never sent to it.
        </p>
      </div>

      <form onSubmit={create} className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <label htmlFor={`${id}-name`} className="flex flex-1 flex-col gap-2 text-[13px] font-medium">
          Connection name
          <input
            id={`${id}-name`}
            type="text"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            placeholder="For example, Claude Code on my laptop"
          />
        </label>
        <div className="flex flex-col gap-2 text-[13px] font-medium">
          Access
          <div className="field flex items-center !px-0 focus-within:shadow-[inset_0_0_0_1.5px_var(--text)]">
            <Select
              label="Access"
              value={access}
              onChange={(v) => setAccess(v as "read" | "write")}
              className="!px-[18px] !text-[16px] !font-normal"
              options={[
                { value: "write", label: "Read and edit" },
                { value: "read", label: "Read only" },
              ]}
            />
          </div>
        </div>
        <Button type="submit" loading={creating} disabled={!name.trim()}>
          {creating ? "Creating…" : "Create connection"}
        </Button>
      </form>

      {fresh && (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <p className="text-sm">
            Copy this connection token now. VASH keeps only a hash of it, so it can't show the token again.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="field flex-1 overflow-x-auto font-mono text-[12px]">{fresh}</code>
            <CopyText text={fresh} what="Token" />
          </div>
          <p className="text-sm text-muted">Add it to Claude Code with this command, then ask the assistant to list your designs.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="field flex-1 overflow-x-auto font-mono text-[12px]">{command}</code>
            <CopyText text={command} what="Command" />
          </div>
        </div>
      )}

      {loadFailed ? (
        <p className="text-sm text-muted">Couldn't load your connections. Refresh the page to try again.</p>
      ) : tokens === null ? (
        <div className="h-10 w-64 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-xl bg-field" />
      ) : tokens.length === 0 ? (
        <p className="text-sm text-muted">No assistants are connected.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {tokens.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1 text-sm">
                <span className="font-medium">{t.name}</span>
                <span className="text-muted">
                  {t.access === "write" ? "Read and edit" : "Read only"} · Connected {shortDate(t.createdAt)} · Expires {shortDate(t.expiresAt)}
                  {t.lastUsedAt ? ` · Last used ${shortDate(t.lastUsedAt)}` : " · Not used yet"}
                </span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => disconnect(t)} icon={<Trash2 aria-hidden className="size-3.5" />}>
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-muted">
        The connection uses a token in the Authorization header. Assistants that only accept an OAuth connector, such as the claude.ai connector page, can't connect yet.
      </p>
    </section>
  );
}

function CopyText({ text, what }: { text: string; what: string }) {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast({ message: `${what} copied.` });
    } catch {
      toast({ message: "Couldn't copy. Select the text and copy it instead." });
    }
  }
  return (
    <Button variant="secondary" size="sm" onClick={copy} icon={<Copy aria-hidden className="size-3.5" />}>
      Copy
    </Button>
  );
}
