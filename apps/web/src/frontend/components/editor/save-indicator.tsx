import { CloudAlert, CloudCheck, CloudOff, CloudUpload } from "lucide-react";
import type { ReactNode } from "react";
import type { SaveStatus } from "@/frontend/lib/autosave";
import { cn } from "@/frontend/lib/utils";

const STATUS: Record<SaveStatus, { icon: ReactNode; label: string }> = {
  saved: { icon: <CloudCheck aria-hidden />, label: "Saved" },
  unsaved: { icon: <CloudUpload aria-hidden />, label: "Unsaved changes" },
  saving: { icon: <CloudUpload aria-hidden />, label: "Saving…" },
  offline: { icon: <CloudOff aria-hidden />, label: "Offline, retrying" },
  retrying: { icon: <CloudAlert aria-hidden />, label: "Couldn’t save, retrying" },
  "signed-out": { icon: <CloudAlert aria-hidden />, label: "Signed out, changes not saved" },
  error: { icon: <CloudAlert aria-hidden />, label: "Couldn’t save" },
  conflict: { icon: <CloudAlert aria-hidden />, label: "Changed elsewhere" },
};

const LINK = "font-medium text-text underline-offset-4 hover:underline";

/** `compact` (phones) shows only the icon while all is well; problems still show their words. */
export function SaveIndicator({ status, local, onRetry, onResolve, compact = false }: { status: SaveStatus; local: boolean; onRetry: () => void; onResolve: () => void; compact?: boolean }) {
  const s = local && status === "saved" ? { ...STATUS.saved, label: "Saved in this browser" } : STATUS[status];
  const alarming = status === "error" || status === "conflict" || status === "signed-out";
  return (
    <span role="status" className={cn("flex flex-none items-center gap-1.5 whitespace-nowrap text-[13px] text-muted [&_svg]:size-4 [&_svg]:flex-none", alarming && "text-danger")}>
      {s.icon}
      {compact && !alarming ? <span className="sr-only">{s.label}</span> : s.label}
      {status === "signed-out" && (
        // A new tab, so this editor and its unsaved changes stay open; saving resumes on return.
        <a href="/signin" target="_blank" rel="noopener" className={LINK}>
          Sign in
        </a>
      )}
      {(status === "error" || status === "signed-out" || status === "retrying") && (
        <button type="button" onClick={onRetry} className={LINK}>
          Retry
        </button>
      )}
      {status === "conflict" && (
        <button type="button" onClick={onResolve} className={LINK}>
          Resolve
        </button>
      )}
    </span>
  );
}
