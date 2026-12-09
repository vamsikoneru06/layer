"use client";

import { Flag } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/frontend/components/ui/button";
import { ApiError } from "@/frontend/lib/api";
import {
  COMMENT_BODY_MAX,
  COMMENT_LIST_MAX,
  COMMENT_NAME_MAX,
  commentTime,
  listShareComments,
  postShareComment,
  reportShareComment,
  type ShareComment,
} from "@/frontend/lib/comments";
import { usePolling } from "@/frontend/lib/use-polling";

/** Comments under a shared design: anyone with the link can read, post and report. Refreshes every 15 seconds. */
export function ShareComments({ token, onGone }: { token: string; onGone: () => void }) {
  const [comments, setComments] = useState<ShareComment[] | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = useId();

  // A link turned off while the page is open ends the section, as it does on first load.
  const fail = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 410) return onGone();
    setError(err instanceof ApiError ? err.message : fallback);
  };

  usePolling(() => {
    listShareComments(token)
      .then((res) => setComments(res.comments))
      .catch((err: unknown) => fail(err, "Couldn't load comments. We'll try again shortly."));
  });

  async function post(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await postShareComment(token, { name: name.trim(), body: body.trim() });
      setComments((prev) => [created, ...(prev ?? [])]);
      setBody("");
    } catch (err) {
      fail(err, "Your comment wasn't posted. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function report(id: string) {
    setError(null);
    try {
      await reportShareComment(token, id);
      // Gone from view at once; the owner still sees it under Reported.
      setComments((prev) => prev?.filter((c) => c.id !== id) ?? null);
    } catch (err) {
      fail(err, "We couldn't send your report. Try again.");
    }
  }

  const canPost = name.trim().length > 0 && body.trim().length > 0 && !busy;

  return (
    <section aria-labelledby={`${ids}-title`} className="flex w-full flex-col gap-5">
      <h2 id={`${ids}-title`} className="text-lg font-semibold tracking-[-0.02em]">
        Comments
      </h2>

      <form onSubmit={post} className="flex flex-col gap-3">
        <label htmlFor={`${ids}-name`} className="flex flex-col gap-2 text-[13px] font-medium">
          Your name
          <input
            id={`${ids}-name`}
            type="text"
            className="field"
            value={name}
            maxLength={COMMENT_NAME_MAX}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
          />
          <span className="text-xs font-normal text-muted">
            {name.length} of {COMMENT_NAME_MAX}
          </span>
        </label>
        <label htmlFor={`${ids}-body`} className="flex flex-col gap-2 text-[13px] font-medium">
          Comment
          <textarea
            id={`${ids}-body`}
            className="field min-h-24 resize-y py-2"
            value={body}
            maxLength={COMMENT_BODY_MAX}
            onChange={(e) => setBody(e.target.value)}
          />
          <span className="text-xs font-normal text-muted">
            {body.length} of {COMMENT_BODY_MAX}
          </span>
        </label>
        <div className="flex justify-end">
          <Button type="submit" loading={busy} disabled={!canPost}>
            {busy ? "Posting…" : "Post comment"}
          </Button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {comments === null ? (
        <p className="text-sm text-muted">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted">No comments yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {comments.map((c) => (
            <li key={c.id} className="flex flex-col gap-1.5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 break-words text-sm font-semibold">{c.authorName}</p>
                <time dateTime={c.createdAt} className="text-xs text-muted">
                  {commentTime(c.createdAt)}
                </time>
              </div>
              <p className="whitespace-pre-line break-words text-sm">{c.body}</p>
              <div>
                <Button variant="secondary" size="sm" icon={<Flag aria-hidden className="size-3.5" />} onClick={() => report(c.id)}>
                  Report
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {comments !== null && comments.length >= COMMENT_LIST_MAX && (
        <p className="text-xs text-muted">Only the newest {COMMENT_LIST_MAX} comments are shown.</p>
      )}
    </section>
  );
}
