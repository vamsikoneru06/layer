"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { createInvite, listInvites, listPeople, removePerson, revokeInvite, type Invite, type Person, type Role } from "@/frontend/lib/collab";
import { shareLinkLabel } from "@/frontend/lib/share";

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : "Something went wrong. Try again.");

/**
 * Editing together, inside the Share dialog. The owner makes invite links, turns them off and removes editors; an
 * editor sees who is on the design and can leave it.
 */
export function PeopleSection({ designId, role, open, onLeft }: { designId: string; role: Role; open: boolean; onLeft: () => void }) {
  const owner = role === "owner";
  const [people, setPeople] = useState<Person[] | null>(null);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [created, setCreated] = useState<{ id: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const urlRef = useRef<HTMLInputElement>(null);
  const urlId = useId();

  useEffect(() => {
    if (!open) return;
    let live = true;
    setNow(new Date());
    setPeople(null);
    setInvites(null);
    setCreated(null);
    setCopied(false);
    setConfirm(null);
    setError(null);
    Promise.all([listPeople(designId), owner ? listInvites(designId) : Promise.resolve([])]).then(
      ([p, i]) => {
        if (!live) return;
        setPeople(p);
        setInvites(i);
      },
      (err: unknown) => live && setError(messageOf(err)),
    );
    return () => {
      live = false;
    };
  }, [open, designId, owner]);

  /** Runs one action at a time, showing its error in the dialog. */
  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }

  const invite = () =>
    run("invite", async () => {
      const made = await createInvite(designId);
      setCreated({ id: made.id, url: made.url });
      setCopied(false);
      setInvites(await listInvites(designId));
    });

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
    } catch {
      urlRef.current?.select();
    }
  }

  const turnOff = (id: string) =>
    run(`invite:${id}`, async () => {
      await revokeInvite(designId, id);
      if (created?.id === id) setCreated(null);
      setConfirm(null);
      setInvites(await listInvites(designId));
    });

  const remove = (person: Person, leaving: boolean) =>
    run(`person:${person.userId}`, async () => {
      await removePerson(designId, person.userId);
      setConfirm(null);
      if (leaving) return onLeft();
      setPeople(await listPeople(designId));
    });

  const editors = people?.filter((p) => p.role === "editor") ?? [];
  const self = owner ? null : editors.find((p) => p.you);

  return (
    <section className="flex flex-col gap-3 border-t-[.5px] border-line pt-4" aria-labelledby={`${urlId}-title`}>
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${urlId}-title`} className="text-sm font-medium">
          Editing together
        </h3>
        {owner && (
          <Button size="sm" onClick={() => void invite()} loading={busy === "invite"}>
            Create invite link
          </Button>
        )}
      </div>
      <p className="text-sm text-muted">
        {owner
          ? "Anyone signed in who opens an invite link can edit every page of this design and see who else is editing it. They can't delete it, move it or share it."
          : "You can edit every page of this design. Only its owner can delete it, move it, share it or change who can edit."}
      </p>

      {created && (
        <div className="flex flex-col gap-2">
          <label htmlFor={urlId} className="text-sm font-medium">
            New invite link
          </label>
          <div className="flex gap-2">
            <input
              id={urlId}
              ref={urlRef}
              readOnly
              value={created.url}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-xl bg-field px-3 text-[13px] font-medium outline-none focus-visible:outline-2 focus-visible:outline-text"
            />
            <Button variant="secondary" onClick={() => void copy()}>
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
          <p className="text-xs text-muted">Send it only to people you want editing. The address is only shown here.</p>
        </div>
      )}

      {owner && invites && invites.length > 0 && (
        <ul className="flex flex-col divide-y divide-line" aria-label="Invite links">
          {invites.map((i) => (
            <li key={i.id} className="flex flex-col gap-2 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm">Invite link. {shareLinkLabel(i.createdAt, now)}</span>
                {confirm !== `invite:${i.id}` && (
                  <Button size="sm" variant="secondary" onClick={() => setConfirm(`invite:${i.id}`)} disabled={busy !== null}>
                    Turn off
                  </Button>
                )}
              </div>
              {confirm === `invite:${i.id}` && (
                <Confirm
                  text="Turn off this invite link? Nobody new can join with it. People who already joined stay."
                  keepLabel="Keep link"
                  goLabel="Turn off link"
                  busy={busy === `invite:${i.id}`}
                  onKeep={() => setConfirm(null)}
                  onGo={() => void turnOff(i.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {people === null && !error && <p className="text-sm text-muted">Loading…</p>}
      {people && (
        <ul className="flex flex-col divide-y divide-line" aria-label="People on this design">
          {people.map((p) => (
            <li key={p.userId} className="flex flex-col gap-2 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-sm">
                  {p.name || "Unnamed"} <span className="text-muted">{p.role === "owner" ? "Owner" : "Editor"}</span>
                </span>
                {owner && p.role === "editor" && confirm !== `person:${p.userId}` && (
                  <Button size="sm" variant="secondary" onClick={() => setConfirm(`person:${p.userId}`)} disabled={busy !== null}>
                    Remove
                  </Button>
                )}
              </div>
              {confirm === `person:${p.userId}` && (
                <Confirm
                  text={`Remove ${p.name || "this editor"}? They lose access at once, and photos they added stop showing in this design.`}
                  keepLabel="Keep"
                  goLabel="Remove"
                  busy={busy === `person:${p.userId}`}
                  onKeep={() => setConfirm(null)}
                  onGo={() => void remove(p, false)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {owner && people && editors.length === 0 && <p className="text-sm text-muted">Nobody else edits this design yet.</p>}

      {!owner && people && (
        <div className="flex flex-col gap-2">
          {confirm !== "leave" ? (
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => setConfirm("leave")} disabled={busy !== null || !self}>
                Leave this design
              </Button>
            </div>
          ) : (
            self && (
              <Confirm
                text="Leave this design? You can't open it again unless the owner sends you a new invite. Photos you added stop showing in it."
                keepLabel="Stay"
                goLabel="Leave"
                busy={busy === `person:${self.userId}`}
                onKeep={() => setConfirm(null)}
                onGo={() => void remove(self, true)}
              />
            )
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function Confirm(props: { text: string; keepLabel: string; goLabel: string; busy: boolean; onKeep: () => void; onGo: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-danger">{props.text}</p>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={props.onKeep} disabled={props.busy}>
          {props.keepLabel}
        </Button>
        <Button size="sm" variant="danger" onClick={props.onGo} loading={props.busy}>
          {props.goLabel}
        </Button>
      </div>
    </div>
  );
}
