import type { Doc } from "@vash/schema";
import type { Command } from "./commands";

/** People can lock any layer themselves, so this does not blame the template. */
export const LOCKED = "This layer is locked. Unlock it to change it.";
/** Only templates set content-only locks. */
export const LAYOUT_LOCKED = "Layout locked by the template. You can still change the text or photo.";

/** "design": a user's copy, where template locks apply. "template": Author Mode, where the author sets them. */
export type EditMode = "design" | "template";

export type PolicyResult = { ok: true } | { ok: false; reason: string };

const LAYOUT_KEYS = new Set(["transform", "width", "height"]);
const OK: PolicyResult = { ok: true };

/**
 * Locks are guardrails, not security (the server stores whatever the user saves), but the engine
 * enforces them so no UI path can move a locked layer by accident. Unlocking is always allowed.
 */
export function checkPolicy(doc: Doc, cmd: Command, mode: EditMode): PolicyResult {
  if (mode === "template") return OK;
  switch (cmd.type) {
    case "insert":
    case "meta":
    case "asset":
      return OK;
    case "timeline": {
      // Keyframes set position, scale and rotation, so they are layout: a template's locks apply.
      const before = doc.video?.layers ?? {};
      for (const [id, layer] of Object.entries(cmd.video?.layers ?? {})) {
        const lock = doc.nodes[id]?.lock ?? "free";
        if (lock !== "free" && layer.keyframes !== before[id]?.keyframes) return { ok: false, reason: lock === "locked" ? LOCKED : LAYOUT_LOCKED };
      }
      return OK;
    }
    case "artboard": {
      // Resizing would pull locked layers (a template's, or ones the person locked) apart; the background is always the user's.
      const resizing = "width" in cmd.patch || "height" in cmd.patch;
      const anyLocked = Object.values(doc.nodes).some((n) => n.lock !== "free");
      return resizing && anyLocked ? { ok: false, reason: "Locked layers keep this design's size. Unlock them to resize it." } : OK;
    }
    case "batch": {
      for (const c of cmd.commands) {
        const r = checkPolicy(doc, c, mode);
        if (!r.ok) return r;
      }
      return OK;
    }
    case "update": {
      const lock = doc.nodes[cmd.id]?.lock ?? "free";
      const keys = Object.keys(cmd.patch);
      if (lock === "free" || (keys.length === 1 && keys[0] === "lock")) return OK;
      if (lock === "locked") return { ok: false, reason: LOCKED };
      return keys.some((k) => LAYOUT_KEYS.has(k)) ? { ok: false, reason: LAYOUT_LOCKED } : OK;
    }
    case "delete":
    case "reorder": {
      const lock = doc.nodes[cmd.id]?.lock ?? "free";
      return lock === "free" ? OK : { ok: false, reason: lock === "locked" ? LOCKED : LAYOUT_LOCKED };
    }
  }
}
