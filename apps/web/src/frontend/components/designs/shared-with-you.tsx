"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listSharedWithMe, type SharedDesign } from "@/frontend/lib/collab";
import { editedLabel, formatLabel } from "@/frontend/lib/designs";
import { DesignThumb } from "./design-thumb";

/** Other people's designs this user was invited to edit. Nothing shows until there is one. */
export function SharedWithYou() {
  const [designs, setDesigns] = useState<SharedDesign[] | null>(null);

  useEffect(() => {
    let live = true;
    listSharedWithMe().then(
      (items) => live && setDesigns(items),
      () => live && setDesigns([]),
    );
    return () => {
      live = false;
    };
  }, []);

  if (!designs || designs.length === 0) return null;
  return (
    <section aria-labelledby="shared-with-you" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="shared-with-you" className="text-lg font-semibold tracking-[-0.01em]">
          Shared with you
        </h2>
        <p className="text-sm text-muted">Designs other people invited you to edit. They stay in their owner&apos;s account.</p>
      </div>
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-4">
        {designs.map((d) => (
          <Link key={d.id} href={`/edit/${d.id}`} className="group flex min-w-0 flex-col gap-2.5 rounded-[14px]" aria-label={`Open ${d.title}, owned by ${d.ownerName || "someone else"}`}>
            <DesignThumb
              width={d.width}
              height={d.height}
              box={{ width: 190, height: 160 }}
              className="h-[200px] transition-[transform,box-shadow] duration-200 ease-(--ease) group-hover:-translate-y-[3px] group-hover:shadow-[0_14px_30px_rgba(0,0,0,.12),inset_0_0_0_.5px_var(--line)]"
            />
            <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
              <span className="truncate text-sm font-medium">{d.title}</span>
              <span className="truncate text-xs text-muted">
                {d.ownerName || "Someone"} · {formatLabel(d.format)} · {editedLabel(d.updatedAt)}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
