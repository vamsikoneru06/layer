import { describe, expect, it } from "vitest";
import { createDesignTarget } from "./use-create-design";

describe("createDesignTarget", () => {
  it("creates in the account for signed-in users and locally only for guests", () => {
    expect(createDesignTarget("user")).toBe("account");
    expect(createDesignTarget("guest")).toBe("local");
  });

  it("never falls back to guest storage while loading or when /api/me fails", () => {
    expect(createDesignTarget("loading")).toBe("wait");
    expect(createDesignTarget("error")).toBe("error");
  });
});
