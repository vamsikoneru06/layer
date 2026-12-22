"use client";

import { Trash2, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { EmptyState } from "@/frontend/components/ui/empty-state";
import { useToast } from "@/frontend/components/ui/toast";
import * as api from "@/frontend/lib/api";
import type { TrashedDesign } from "@/frontend/lib/api";
import { formatLabel, trashDaysLeft } from "@/frontend/lib/designs";
import { DesignThumb } from "./design-thumb";

const daysLabel = (d: TrashedDesign) => {
  const days = trashDaysLeft(d.deletedAt);
  return days === 0 ? "Deleted for good today" : days === 1 ? "1 day left" : `${days} days left`;
};

/** Deleted designs, kept 30 days (the server's cleanup deletes them after that). */
export function TrashView() {
  const toast = useToast();
  const [items, setItems] = useState<TrashedDesign[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** What the dialog asks about: one design, or everything. */
  const [asking, setAsking] = useState<TrashedDesign | "all" | null>(null);

  const load = (from?: string) =>
    api.listTrash(from).then(
      (page) => {
        setItems((prev) => (from ? [...(prev ?? []), ...page.items] : page.items));
        setCursor(page.nextCursor);
      },
      (err: Error) => setError(err.message),
    );
  useEffect(() => void load(), []);

  async function run(id: string, work: () => Promise<void>) {
    setBusy(id);
    try {
      await work();
    } catch (err) {
      toast({ message: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }
  const drop = (id: string) => setItems((prev) => (prev ?? []).filter((d) => d.id !== id));

  const restore = (d: TrashedDesign) =>
    run(d.id, async () => {
      await api.restoreDesign(d.id);
      drop(d.id);
      toast({ message: `“${d.title}” is back in Designs.` });
    });

  const deleteAsked = () => {
    const what = asking;
    setAsking(null);
    if (!what) return;
    void run(what === "all" ? "all" : what.id, async () => {
      if (what !== "all") {
        await api.deleteDesignForGood(what.id);
        drop(what.id);
        return;
      }
      try {
        while ((await api.emptyTrash()).more);
      } finally {
        await load();
      }
    });
  };

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!items) return <div className="h-40 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-[14px] bg-bg2" />;
  if (items.length === 0) {
    return <EmptyState icon={<Trash2 />} title="Trash is empty" body="Designs you delete stay here for 30 days, so you can get them back." />;
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[60ch] text-sm text-muted">
          Designs here are deleted for good after 30 days. Their share links and invited editors can&apos;t open them until you restore them.
        </p>
        <Button variant="secondary" size="sm" className="self-start" disabled={busy !== null} loading={busy === "all"} onClick={() => setAsking("all")}>
          {busy === "all" ? "Emptying…" : "Empty Trash"}
        </Button>
      </div>
      <ul className="flex flex-col divide-y divide-line rounded-[14px] border border-line">
        {items.map((d) => (
          <li key={d.id} className="flex items-center gap-3 p-3 sm:gap-4">
            <DesignThumb width={d.width} height={d.height} box={{ width: 52, height: 52 }} assetId={d.thumbnailAssetId} className="size-16 flex-none" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-medium">{d.title}</span>
              <span className="truncate text-xs text-muted">
                {daysLabel(d)} · {formatLabel(d.format)}
              </span>
            </div>
            <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => restore(d)} aria-label={`Restore ${d.title}`} icon={<Undo2 aria-hidden className="size-3.5" />}>
              Restore
            </Button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setAsking(d)}
              aria-label={`Delete ${d.title} for good`}
              title="Delete for good"
              className="flex size-9 flex-none items-center justify-center rounded-lg text-muted hover:bg-field hover:text-danger disabled:opacity-50"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {cursor && (
        <Button variant="secondary" className="self-center" onClick={() => load(cursor)}>
          Load more
        </Button>
      )}
      <Dialog open={asking !== null} onClose={() => setAsking(null)} title={asking === "all" ? "Empty Trash?" : `Delete “${asking?.title ?? ""}” for good?`}>
        <p className="text-sm text-muted">
          {asking === "all" ? "Every design in Trash, with its earlier versions and comments, is deleted." : "The design, its earlier versions and its comments are deleted."} This can&apos;t be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAsking(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={deleteAsked}>
            {asking === "all" ? "Empty Trash" : "Delete for good"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
