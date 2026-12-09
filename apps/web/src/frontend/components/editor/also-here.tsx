"use client";

import { Users } from "lucide-react";
import type { Here } from "@/frontend/lib/collab";
import { MAIN_PAGE_ID } from "./page-strip-helpers";

/** "Page 2", from the page strip's order; a page the strip doesn't list yet has no number. */
const pageLabel = (pageIds: string[], pageId: string) => {
  const index = pageId === MAIN_PAGE_ID ? 0 : pageIds.indexOf(pageId);
  return index < 0 ? "another page" : `Page ${index + 1}`;
};

/** Who else has the design open right now, and on which page. Nothing shows when it's only you. */
export function AlsoHere({ here, pageIds }: { here: Here[]; pageIds: string[] }) {
  if (here.length === 0) return null;
  const names = here.map((h) => h.name || "Someone");
  const details = here.map((h, i) => `${names[i]} is on ${pageLabel(pageIds, h.pageId)}`).join(". ");
  const shown = names.length <= 2 ? names.join(" and ") : `${names[0]} and ${names.length - 1} others`;
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted" title={`${details}.`}>
      <Users aria-hidden className="size-4 flex-none" />
      <span className="truncate">
        <span className="sr-only">Also here: {details}.</span>
        <span aria-hidden>Also here: {shown}</span>
      </span>
    </p>
  );
}
