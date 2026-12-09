import { DEFAULT_EDITOR_PREFS } from "@vash/engine";
import { describe, expect, it } from "vitest";
import { EDITOR_PREFS_KEY, clampGridSize, mergeEditorPrefs, parseEditorPrefs, readEditorPrefs } from "./editor-prefs";

const storageWith = (value: string | null): Pick<Storage, "getItem"> => ({ getItem: (key) => (key === EDITOR_PREFS_KEY ? value : null) });

describe("parseEditorPrefs", () => {
  it("gives the defaults for anything that is not a preference object", () => {
    for (const raw of [null, undefined, "grid", 42, [1, 2], true]) expect(parseEditorPrefs(raw)).toEqual(DEFAULT_EDITOR_PREFS);
  });

  it("keeps valid values", () => {
    const saved = { snapping: false, nudgeStep: 10, showGrid: true, gridSize: 24, showSafeArea: true };
    expect(parseEditorPrefs(saved)).toEqual(saved);
  });

  it("falls back to the default for each field that is the wrong type", () => {
    expect(parseEditorPrefs({ snapping: "no", showGrid: 1, showSafeArea: null, gridSize: "40", nudgeStep: "5" })).toEqual(DEFAULT_EDITOR_PREFS);
  });

  it("accepts only the nudge steps 1, 2, 5 and 10", () => {
    for (const step of [1, 2, 5, 10]) expect(parseEditorPrefs({ nudgeStep: step }).nudgeStep).toBe(step);
    for (const step of [0, 3, 4, 20, -1, 1.5, NaN]) expect(parseEditorPrefs({ nudgeStep: step }).nudgeStep).toBe(1);
  });

  it("clamps the grid size to 8 to 200 and rounds it", () => {
    expect(parseEditorPrefs({ gridSize: 2 }).gridSize).toBe(8);
    expect(parseEditorPrefs({ gridSize: 500 }).gridSize).toBe(200);
    expect(parseEditorPrefs({ gridSize: 33.7 }).gridSize).toBe(34);
    expect(parseEditorPrefs({ gridSize: Infinity }).gridSize).toBe(40);
  });

  it("drops fields it does not know", () => {
    expect(parseEditorPrefs({ snapping: false, confirmDelete: true })).not.toHaveProperty("confirmDelete");
  });
});

describe("clampGridSize", () => {
  it("keeps the grid within 8 to 200 artboard units", () => {
    expect(clampGridSize(8)).toBe(8);
    expect(clampGridSize(200)).toBe(200);
    expect(clampGridSize(-5)).toBe(8);
    expect(clampGridSize(999)).toBe(200);
  });
});

describe("readEditorPrefs", () => {
  it("reads what was saved", () => {
    expect(readEditorPrefs(storageWith(JSON.stringify({ showGrid: true, gridSize: 16 })))).toMatchObject({ showGrid: true, gridSize: 16 });
  });

  it("gives the defaults when nothing is saved, storage is missing, or the saved text is not JSON", () => {
    expect(readEditorPrefs(storageWith(null))).toEqual(DEFAULT_EDITOR_PREFS);
    expect(readEditorPrefs(null)).toEqual(DEFAULT_EDITOR_PREFS);
    expect(readEditorPrefs(storageWith("{not json"))).toEqual(DEFAULT_EDITOR_PREFS);
  });

  it("gives the defaults when reading storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readEditorPrefs(broken)).toEqual(DEFAULT_EDITOR_PREFS);
  });
});

describe("mergeEditorPrefs", () => {
  it("applies only the keys given and keeps the rest", () => {
    const merged = mergeEditorPrefs(DEFAULT_EDITOR_PREFS, { showSafeArea: true });
    expect(merged).toEqual({ ...DEFAULT_EDITOR_PREFS, showSafeArea: true });
  });

  it("validates the patch too, so a bad value never reaches storage", () => {
    expect(mergeEditorPrefs(DEFAULT_EDITOR_PREFS, { gridSize: 1000, nudgeStep: 7 as 1 })).toMatchObject({ gridSize: 200, nudgeStep: 1 });
  });
});
