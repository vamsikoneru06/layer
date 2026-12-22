import { eq } from "drizzle-orm";
import { user } from "@/database/schema";
import type { Db } from "@/database/types";
import type { Deps } from "@/backend/deps";
import { silentLogger } from "@/backend/logging";
import { testConfig } from "./config";

/**
 * Real dependencies except auth: the `x-test-user-id` header names the (real, stored) user. A user with two-factor on
 * counts as having passed a code just now, unless `x-test-two-factor-at` gives another time ("never" for none).
 */
export function testDeps(db: Db, overrides: Partial<Deps> = {}): Deps {
  const now = overrides.now ?? (() => new Date());
  return {
    db,
    config: testConfig,
    logger: silentLogger,
    now,
    async authenticate(req) {
      const id = req.headers.get("x-test-user-id");
      if (!id) return null;
      const [row] = await db
        .select({ id: user.id, email: user.email, role: user.role, handle: user.handle, twoFactorEnabled: user.twoFactorEnabled })
        .from(user)
        .where(eq(user.id, id));
      if (!row) return null;
      const { twoFactorEnabled, ...rest } = row;
      const at = req.headers.get("x-test-two-factor-at");
      const verifiedAt = !twoFactorEnabled || at === "never" ? null : at ? new Date(at) : now();
      return { ...rest, sessionId: req.headers.get("x-test-session-id"), twoFactor: { enabled: twoFactorEnabled, verifiedAt } };
    },
    ...overrides,
  };
}

/** A clock that advances one second per call, so rows created in sequence get distinct, ordered timestamps. */
export function tickingClock(start = Date.parse("2026-09-25T09:00:00.000Z")): () => Date {
  let tick = 0;
  return () => new Date(start + tick++ * 1000);
}
