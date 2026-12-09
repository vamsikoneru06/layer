import { describe, expect, it } from "vitest";
import { FAVOURITE_MAX, parseIds, pushId, RECENT_MAX, toggleId } from "./sticker-lists";

const id = (n: number) => `a571c4e0-0000-4000-8001-${String(n).padStart(12, "0")}`;

describe("sticker lists", () => {
  it("drops anything that isn't a list of sticker ids", () => {
    expect(parseIds(null, RECENT_MAX)).toEqual([]);
    expect(parseIds("x", RECENT_MAX)).toEqual([]);
    expect(parseIds([id(1), 7, "../x", id(1), id(2)], RECENT_MAX)).toEqual([id(1), id(2)]);
  });

  it("moves a recent sticker to the front without repeating it", () => {
    expect(pushId([id(1), id(2), id(3)], id(3), RECENT_MAX)).toEqual([id(3), id(1), id(2)]);
    expect(pushId([], id(4), RECENT_MAX)).toEqual([id(4)]);
  });

  it("keeps only the newest recent stickers", () => {
    const full = Array.from({ length: RECENT_MAX }, (_, i) => id(i));
    const next = pushId(full, id(99), RECENT_MAX);
    expect(next).toHaveLength(RECENT_MAX);
    expect(next[0]).toBe(id(99));
    expect(next).not.toContain(id(RECENT_MAX - 1));
  });

  it("stars and un-stars a favourite", () => {
    const starred = toggleId([id(1)], id(2), FAVOURITE_MAX);
    expect(starred).toEqual([id(2), id(1)]);
    expect(toggleId(starred, id(1), FAVOURITE_MAX)).toEqual([id(2)]);
  });
});
