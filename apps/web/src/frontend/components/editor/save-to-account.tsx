"use client";

import type { Doc } from "@vash/schema";
import { useRouter } from "next/navigation";
import { useState, type RefObject } from "react";
import { CloudUpload } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { cn } from "@/frontend/lib/utils";
import { createDesignFromDoc, getMe, saveDesign, uploadPhoto } from "@/frontend/lib/api";
import type { Autosaver } from "@/frontend/lib/autosave";
import { localDesigns, moveDesign } from "@/frontend/lib/local-designs";
import { forgetUnusedPhotos, localPhotos, saveWithUploadedPhotos, withUploadedPhotos } from "@/frontend/lib/local-photos";

/** Device photos upload under their own id, so a retry after a lost response finds the same photo. */
const uploadDevicePhoto = (file: File, id?: string) => uploadPhoto(file, "photo", id);

/**
 * For a design kept in this browser: signed in, it moves the design to the account and reopens it there;
 * signed out, it goes to sign-in, after which Home moves every design on this device.
 */
export function SaveToAccount({ id, saver, compact = false }: { id: string; saver: RefObject<Autosaver<Doc> | null>; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      // Local saves take milliseconds; wait for the last edit to land before copying the design.
      const s = saver.current;
      for (let i = 0; s?.dirty && i < 20; i++) {
        await s.flush();
        if (s.dirty) await new Promise((r) => setTimeout(r, 50));
      }
      if (!(await getMe())) return router.push("/signin");
      const design = await localDesigns.get(id);
      if (!design) throw new Error("This design is no longer in this browser.");
      const { id: to, kept } = await moveDesign(localDesigns, design, withUploadedPhotos(createDesignFromDoc, uploadDevicePhoto), saveWithUploadedPhotos(saveDesign, uploadDevicePhoto));
      await forgetUnusedPhotos(localPhotos, (await localDesigns.list()).map((d) => d.doc)).catch(() => {});
      // Nothing left to write locally; a full load reopens the design.
      s?.reset(s.version);
      // A kept device copy is still here, so the page that opens says so once (workspace.tsx).
      window.location.replace(`/edit/${to}${kept ? "?notice=kept" : ""}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t save to your account. Try again.");
      setBusy(false);
    }
  }

  return (
    <span className="relative flex items-center gap-2">
      {error && (
        <span role="alert" className={cn("text-[13px] text-danger", compact ? "absolute top-full right-0 mt-2 w-[220px] rounded-lg bg-bg p-2 shadow-[0_0_0_.5px_var(--line)]" : "max-w-[260px] truncate")} title={error}>
          {error}
        </span>
      )}
      {/* A phone has room for the cloud icon only; the name stays for screen readers and as a tooltip. */}
      <Button variant="secondary" size="sm" loading={busy} onClick={() => void save()} icon={compact ? <CloudUpload aria-hidden /> : undefined} aria-label={compact ? "Save to account" : undefined} title={compact ? "Save to account" : undefined} className={compact ? "px-2.5" : undefined}>
        {compact ? null : "Save to account"}
      </Button>
    </span>
  );
}
