"use client";

import { createOccasionDoc } from "@vash/engine";
import type { FormatKey } from "@vash/schema";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRetrySession, useSession } from "@/frontend/components/app/session";
import { useToast } from "@/frontend/components/ui/toast";
import { createDesign } from "@/frontend/lib/api";
import { blankDoc, localDesigns, newLocalDesign } from "@/frontend/lib/local-designs";

export type SessionStatus = ReturnType<typeof useSession>["status"];

/** Decides where a new design goes, keeping failed `/api/me` checks separate from guest mode. */
export function createDesignTarget(status: SessionStatus): "wait" | "account" | "local" | "error" {
  if (status === "loading") return "wait";
  if (status === "user") return "account";
  if (status === "guest") return "local";
  return "error";
}

/** Creates an empty design and opens it: in the account when signed in, otherwise on this device. */
export function useCreateDesign() {
  const router = useRouter();
  const session = useSession();
  const retry = useRetrySession();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function create(key: string, format: FormatKey, size?: { width: number; height: number }, occasion?: { occasionId: string; themeId?: string }) {
    if (busy) return;
    const target = createDesignTarget(session.status);
    if (target === "wait") return;
    if (target === "error") {
      const msg = session.status === "error" ? session.message : "";
      toast({
        message: msg || "Couldn’t check your account. Try again.",
        action: { label: "Retry", onClick: retry },
      });
      return;
    }
    setBusy(key);
    try {
      let id: string;
      let needsQuery = Boolean(occasion);
      if (target === "account") ({ id } = await createDesign(format, size));
      else {
        const initialDoc = occasion ? createOccasionDoc(occasion.occasionId, occasion.themeId, format) : blankDoc(format, size);
        const design = newLocalDesign(initialDoc);
        await localDesigns.put(design);
        id = design.id;
        needsQuery = false;
      }
      const params = needsQuery && occasion ? `?occasion=${encodeURIComponent(occasion.occasionId)}${occasion.themeId ? `&theme=${encodeURIComponent(occasion.themeId)}` : ""}` : "";
      router.push(`/edit/${id}${params}`);
    } catch (err) {
      toast({ message: (err as Error).message });
      setBusy(null);
    }
  }

  return { create, busy };
}
