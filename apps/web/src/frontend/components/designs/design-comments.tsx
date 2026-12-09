"use client";

import { Flag, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { ApiError } from "@/frontend/lib/api";
import { COMMENT_LIST_MAX, commentTime, deleteOwnerComment, listOwnerComments, type OwnerComment, restoreOwnerComment } from "@/frontend/lib/comments";
import { usePolling } from "@/frontend/lib/use-polling";

/**
 * The owner's moderation list for one design: every comment, reported ones marked. The owner can delete any comment,
 * and restore a reported one, which makes it visible to people with the link again. Refreshes every 15 seconds.
 */
export function DesignComments({ designId }: { designId: string }) {
  const [comments, setComments] = useState<OwnerComment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  usePolling(() => {
    listOwnerComments(designId)
      .then((res) => {
        setComments(res.comments);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(
          err instanceof ApiError && err.status === 404
            ? "This design isn't one of yours, or it has been deleted."
            : "Couldn't load comments. We'll try again shortly.",
        );
      });
  });

  async function change(id: string, run: () => Promise<void>, update: (prev: OwnerComment[]) => OwnerComment[]) {
    setBusy(id);
    setError(null);
    try {
      await run();
      setComments((prev) => (prev ? update(prev) : prev));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const remove = (c: OwnerComment) => {
    if (!window.confirm("Delete this comment? It can't be undone.")) return;
    return change(c.id, () => deleteOwnerComment(designId, c.id), (prev) => prev.filter((x) => x.id !== c.id));
  };

  const restore = (c: OwnerComment) =>
    change(
      c.id,
      () => restoreOwnerComment(designId, c.id),
      (prev) => prev.map((x) => (x.id === c.id ? { ...x, reportedAt: null } : x)),
    );

  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 py-8 text-text sm:px-6">
      <header className="flex flex-col gap-2">
        <Link href="/designs" className="w-fit text-sm text-muted underline-offset-4 hover:text-text hover:underline">
          Back to designs
        </Link>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Comments</h1>
        <p className="text-sm text-muted">
          Comments left on this design by people with its share link. Reported comments are hidden from them until you restore them.
        </p>
      </header>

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
            <li key={c.id} className="flex flex-col gap-2 py-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <p className="break-words text-sm font-semibold">{c.authorName}</p>
                  {c.reportedAt && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-field px-2 py-0.5 text-xs font-medium text-danger">
                      <Flag aria-hidden className="size-3" />
                      Reported
                    </span>
                  )}
                </div>
                <time dateTime={c.createdAt} className="text-xs text-muted">
                  {commentTime(c.createdAt)}
                </time>
              </div>
              <p className="whitespace-pre-line break-words text-sm">{c.body}</p>
              <div className="flex flex-wrap gap-2">
                {c.reportedAt && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<RotateCcw aria-hidden className="size-3.5" />}
                    loading={busy === c.id}
                    onClick={() => restore(c)}
                  >
                    Restore
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 aria-hidden className="size-3.5" />}
                  loading={busy === c.id}
                  onClick={() => remove(c)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {comments !== null && comments.length >= COMMENT_LIST_MAX && (
        <p className="text-xs text-muted">Only the newest {COMMENT_LIST_MAX} comments are shown.</p>
      )}
    </main>
  );
}
