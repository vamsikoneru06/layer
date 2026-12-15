/**
 * Reads what the server needs to know about an uploaded clip straight from its bytes: whether it is
 * really an MP4 or WebM file, and how long it plays. Nothing is decoded, and the declared MIME or a
 * length the browser reports is never trusted. Most files state their length in a header, which is all
 * that is read. Files recorded in a browser (WebM, fragmented MP4) often don't: for those the probe
 * walks the fragments or blocks to find where the last one starts, reading the file in large windows.
 */

export type VideoMime = "video/mp4" | "video/webm";

/** Reads `length` bytes at `offset` (fewer at the end of the file). */
export type RangeReader = (offset: number, length: number) => Promise<Uint8Array>;

/** How many leading bytes `sniffVideoMime` needs. */
export const VIDEO_SNIFF_BYTES = 64;

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const u32 = (b: Uint8Array, at: number) => ((b[at]! << 24) >>> 0) + (b[at + 1]! << 16) + (b[at + 2]! << 8) + b[at + 3]!;
const u64 = (b: Uint8Array, at: number) => u32(b, at) * 2 ** 32 + u32(b, at + 4);

/** ISO media brands browsers play. QuickTime ("qt  ") and 3GPP files are left out. */
const MP4_BRANDS = new Set(["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "M4VP", "dash", "mmp4", "MSNV"]);

const EBML = 0x1a45dfa3;
const DOC_TYPE = 0x4282;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const CLUSTER = 0x1f43b675;
const TIMECODE_SCALE = 0x2ad7b1;
const DURATION = 0x4489;
const TIMECODE = 0xe7;
const SIMPLE_BLOCK = 0xa3;
const BLOCK_GROUP = 0xa0;
const BLOCK = 0xa1;

interface Vint {
  value: number;
  length: number;
  /** All value bits set: the element's size is unknown (a live stream). */
  unknown: boolean;
}

/** An EBML variable-length integer. IDs keep their length marker; sizes don't. */
function vint(b: Uint8Array, at: number, keepMarker: boolean): Vint | null {
  const first = b[at];
  if (first === undefined || first === 0) return null;
  const length = Math.clz32(first) - 23;
  if (length > 8 || at + length > b.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  let ones = value === 0xff >> length;
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[at + i]!;
    ones &&= b[at + i] === 0xff;
  }
  return { value, length, unknown: !keepMarker && ones };
}

interface Element {
  id: number;
  /** Where the element's data starts, relative to the buffer. */
  data: number;
  size: number;
  unknown: boolean;
}

function element(b: Uint8Array, at: number): Element | null {
  const id = vint(b, at, true);
  if (!id) return null;
  const size = vint(b, at + id.length, false);
  if (!size) return null;
  return { id: id.value, data: at + id.length + size.length, size: size.value, unknown: size.unknown };
}

function sniffWebm(head: Uint8Array): boolean {
  const header = element(head, 0);
  if (!header || header.id !== EBML || header.unknown) return false;
  const end = Math.min(head.length, header.data + header.size);
  for (let at = header.data; at < end; ) {
    const child = element(head, at);
    if (!child) return false;
    if (child.id === DOC_TYPE) return ascii(head, child.data, child.size).replace(/\0+$/, "") === "webm";
    at = child.data + child.size;
  }
  return false;
}

/** The video type a file's leading bytes prove, or null. */
export function sniffVideoMime(head: Uint8Array): VideoMime | null {
  if (head.length >= 12 && ascii(head, 4, 4) === "ftyp" && MP4_BRANDS.has(ascii(head, 8, 4))) return "video/mp4";
  if (sniffWebm(head)) return "video/webm";
  return null;
}

/** Boxes and elements the probes will step over before giving up; real files need a handful. */
const MAX_STEPS = 256;
/** Top-level MP4 boxes walked: a fragmented file has a `moof` and an `mdat` per fragment. */
const MAX_TOP_BOXES = 20_000;
/** WebM elements walked when the blocks have to be read to find the length (a frame each, at most a minute). */
const MAX_BLOCKS = 200_000;
/** The most of a `moov` or `moof` box read (the parts that matter come first in practice). */
const MOOV_READ = 1 << 20;
/** How much is read at a time, so walking many small boxes or blocks costs few range reads. */
const WINDOW = 1 << 20;

/** A reader that keeps the last window read, so small reads close together hit the same range read. */
export function windowed(read: RangeReader, fileSize: number): RangeReader {
  let from = 0;
  let buf: Uint8Array = new Uint8Array(0);
  return async (offset, length) => {
    // Inside the window, or running past the end of a window that already reaches the end of the file.
    const inside = offset >= from && (offset + length <= from + buf.length || (from + buf.length >= fileSize && offset <= fileSize));
    if (inside && buf.length > 0) return buf.subarray(offset - from, offset - from + length);
    if (length > WINDOW) return read(offset, length);
    from = offset;
    buf = await read(offset, Math.min(WINDOW, Math.max(0, fileSize - offset)));
    return buf.subarray(0, Math.min(length, buf.length));
  };
}

interface Box {
  type: string;
  /** Where the box's payload starts, and where the box ends, relative to the buffer. */
  body: number;
  end: number;
}

/** The boxes laid end to end between `from` and `to` in `b`. Stops at the first one that doesn't fit. */
function childBoxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  for (let at = from, steps = 0; at + 8 <= to && steps < MAX_STEPS; steps++) {
    let size = u32(b, at);
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = u64(b, at + 8);
      body = at + 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < body - at) break;
    out.push({ type: ascii(b, at + 4, 4), body, end: Math.min(at + size, to) });
    at += size;
  }
  return out;
}

/** A full box's 24-bit flags. */
const flagsOf = (b: Uint8Array, box: Box) => ((b[box.body + 1] ?? 0) << 16) | ((b[box.body + 2] ?? 0) << 8) | (b[box.body + 3] ?? 0);

interface FragmentTrack {
  timescale: number;
  /** `trex` default sample duration, for fragments that don't give one. */
  defaultDuration: number;
}

/** Each track's timescale (from `mdhd`) and default sample duration (from `trex`), by track id. */
function fragmentTracks(moov: Uint8Array): Map<number, FragmentTrack> {
  const tracks = new Map<number, FragmentTrack>();
  const defaults = new Map<number, number>();
  for (const box of childBoxes(moov, 0, moov.length)) {
    if (box.type === "trak") {
      let id = 0;
      let timescale = 0;
      for (const c of childBoxes(moov, box.body, box.end)) {
        const v1 = moov[c.body] === 1;
        if (c.type === "tkhd" && c.body + 24 <= c.end) id = u32(moov, c.body + (v1 ? 20 : 12));
        if (c.type === "mdia") {
          for (const m of childBoxes(moov, c.body, c.end)) {
            if (m.type === "mdhd" && m.body + 24 <= m.end) timescale = u32(moov, m.body + (moov[m.body] === 1 ? 20 : 12));
          }
        }
      }
      if (id && timescale) tracks.set(id, { timescale, defaultDuration: 0 });
    } else if (box.type === "mvex") {
      for (const c of childBoxes(moov, box.body, box.end)) if (c.type === "trex" && c.body + 16 <= c.end) defaults.set(u32(moov, c.body + 4), u32(moov, c.body + 12));
    }
  }
  for (const [id, d] of defaults) {
    const t = tracks.get(id);
    if (t) t.defaultDuration = d;
  }
  return tracks;
}

/** Moves each track's end (in its timescale units) past the samples of one `moof`. */
function addFragment(moof: Uint8Array, tracks: Map<number, FragmentTrack>, ends: Map<number, number>): void {
  for (const traf of childBoxes(moof, 0, moof.length)) {
    if (traf.type !== "traf") continue;
    let id = 0;
    let defaultDuration = 0;
    let base: number | null = null;
    let total = 0;
    for (const c of childBoxes(moof, traf.body, traf.end)) {
      const flags = flagsOf(moof, c);
      if (c.type === "tfhd" && c.body + 8 <= c.end) {
        id = u32(moof, c.body + 4);
        let p = c.body + 8;
        if (flags & 0x1) p += 8; // base data offset
        if (flags & 0x2) p += 4; // sample description index
        defaultDuration = flags & 0x8 && p + 4 <= c.end ? u32(moof, p) : (tracks.get(id)?.defaultDuration ?? 0);
      } else if (c.type === "tfdt" && c.body + 8 <= c.end) {
        base = moof[c.body] === 1 && c.body + 12 <= c.end ? u64(moof, c.body + 4) : u32(moof, c.body + 4);
      } else if (c.type === "trun" && c.body + 8 <= c.end) {
        const count = u32(moof, c.body + 4);
        let p = c.body + 8;
        if (flags & 0x1) p += 4; // data offset
        if (flags & 0x4) p += 4; // first sample flags
        if (!(flags & 0x100)) {
          total += count * defaultDuration;
          continue;
        }
        // Per sample: duration, then size, flags and composition offset when present.
        const stride = 4 * [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length;
        for (let i = 0; i < count && p + 4 <= c.end; i++, p += stride) total += u32(moof, p);
      }
    }
    if (!id || !tracks.has(id)) continue;
    const start = base ?? ends.get(id) ?? 0;
    ends.set(id, Math.max(ends.get(id) ?? 0, start + total));
  }
}

/** `mvhd` (or `mehd` for fragmented files) inside a `moov` payload, as milliseconds. */
function mp4MovieDuration(moov: Uint8Array): number | null {
  let timescale = 0;
  let duration = 0;
  let fragment = 0;
  const walk = (b: Uint8Array, from: number, to: number) => {
    for (let at = from, steps = 0; at + 8 <= to && steps < MAX_STEPS; steps++) {
      const size = u32(b, at);
      const type = ascii(b, at + 4, 4);
      const end = size === 0 ? to : at + size;
      if (size !== 0 && size < 8) return;
      const body = at + 8;
      const v1 = b[body] === 1;
      if (type === "mvhd" && body + (v1 ? 32 : 20) <= b.length) {
        timescale = u32(b, body + (v1 ? 20 : 12));
        duration = v1 ? u64(b, body + 24) : u32(b, body + 16);
        if (!v1 && duration === 0xffffffff) duration = 0;
      } else if (type === "mehd" && body + (v1 ? 12 : 8) <= b.length) {
        fragment = v1 ? u64(b, body + 4) : u32(b, body + 4);
      } else if (type === "mvex") {
        walk(b, body, Math.min(end, to));
      }
      at = end;
    }
  };
  walk(moov, 0, moov.length);
  const units = duration || fragment;
  return timescale > 0 && units > 0 ? (units / timescale) * 1000 : null;
}

async function mp4Duration(read: RangeReader, fileSize: number): Promise<number | null> {
  // Set once a moov without a length is found: the file is fragmented, so its moofs are added up.
  let tracks: Map<number, FragmentTrack> | null = null;
  const ends = new Map<number, number>();
  for (let at = 0, steps = 0; at + 8 <= fileSize && steps < MAX_TOP_BOXES; steps++) {
    const head = await read(at, 16);
    if (head.length < 8) break;
    let size = u32(head, 0);
    const type = ascii(head, 4, 4);
    let header = 8;
    if (size === 1) {
      if (head.length < 16) break;
      size = u64(head, 8);
      header = 16;
    } else if (size === 0) {
      size = fileSize - at;
    }
    if (size < header) break;
    if (type === "moov") {
      const moov = await read(at + header, Math.min(size - header, MOOV_READ));
      const ms = mp4MovieDuration(moov);
      if (ms !== null) return ms;
      tracks = fragmentTracks(moov);
      if (tracks.size === 0) return null;
    } else if (type === "moof" && tracks) {
      addFragment(await read(at + header, Math.min(size - header, MOOV_READ)), tracks, ends);
    }
    at += size;
  }
  if (!tracks) return null;
  let longest = 0;
  for (const [id, end] of ends) longest = Math.max(longest, (end / tracks.get(id)!.timescale) * 1000);
  return longest > 0 ? longest : null;
}

/**
 * The latest block time after `at`, in TimecodeScale units, found by walking clusters and their
 * blocks. Browsers record clusters with an unknown size, so clusters are stepped into rather than
 * over, and their children walked as if they followed on.
 */
async function lastBlockTime(read: RangeReader, at: number, end: number): Promise<number | null> {
  let cluster: number | null = null;
  let last: number | null = null;
  for (let steps = 0; at < end && steps < MAX_BLOCKS; steps++) {
    const head = await read(at, 32);
    const e = element(head, 0);
    if (!e) break;
    if (e.id === CLUSTER || e.id === BLOCK_GROUP) {
      if (e.id === CLUSTER) cluster = null;
      at += e.data;
      continue;
    }
    if (e.unknown) break;
    if (e.id === TIMECODE && e.size >= 1 && e.size <= 8 && e.data + e.size <= head.length) {
      cluster = 0;
      for (let k = 0; k < e.size; k++) cluster = cluster * 256 + head[e.data + k]!;
    } else if ((e.id === SIMPLE_BLOCK || e.id === BLOCK) && cluster !== null) {
      const track = vint(head, e.data, false);
      const t = track ? e.data + track.length : -1;
      if (track && t + 2 <= head.length) {
        const relative = ((head[t]! << 24) >> 16) | head[t + 1]!; // signed 16-bit
        last = Math.max(last ?? 0, cluster + relative);
      }
    }
    at += e.data + e.size;
  }
  return last;
}

async function webmDuration(read: RangeReader, fileSize: number): Promise<number | null> {
  // EBML header, then the Segment; Info is one of the Segment's first children.
  const start = await read(0, 64);
  const header = element(start, 0);
  if (!header || header.unknown) return null;
  const segmentAt = header.data + header.size;
  const segment = element(await read(segmentAt, 16), 0);
  if (!segment || segment.id !== SEGMENT) return null;
  let at = segmentAt + segment.data;
  const end = segment.unknown ? fileSize : Math.min(fileSize, at + segment.size);
  for (let steps = 0; at < end && steps < MAX_STEPS; steps++) {
    const child = element(await read(at, 16), 0);
    if (!child || child.unknown || child.id === CLUSTER) return null;
    if (child.id === INFO) {
      const info = await read(at + child.data, Math.min(child.size, 4096));
      let scale = 1_000_000;
      let duration: number | null = null;
      for (let i = 0, n = 0; i < info.length && n < MAX_STEPS; n++) {
        const e = element(info, i);
        if (!e || e.data + e.size > info.length) break;
        const view = new DataView(info.buffer, info.byteOffset + e.data, e.size);
        if (e.id === TIMECODE_SCALE && e.size >= 1 && e.size <= 6) {
          scale = 0;
          for (let k = 0; k < e.size; k++) scale = scale * 256 + info[e.data + k]!;
        } else if (e.id === DURATION && (e.size === 4 || e.size === 8) && view.byteLength === e.size) {
          duration = e.size === 4 ? view.getFloat32(0) : view.getFloat64(0);
        }
        i = e.data + e.size;
      }
      if (scale <= 0) return null;
      // Duration counts TimecodeScale units, which are nanoseconds.
      if (duration !== null) return Number.isFinite(duration) && duration > 0 ? (duration * scale) / 1_000_000 : null;
      // No duration (a browser recording): the last block's time is as long as it plays, to a frame.
      const last = await lastBlockTime(read, at + child.data + child.size, end);
      return last !== null && last > 0 ? (last * scale) / 1_000_000 : null;
    }
    at += child.data + child.size;
  }
  return null;
}

/** How long an MP4 (or M4A) file plays, in milliseconds, or null when it doesn't say. */
export const probeMp4Duration = (read: RangeReader, fileSize: number): Promise<number | null> => mp4Duration(windowed(read, fileSize), fileSize);

/** How long the clip plays, in whole milliseconds, or null when the file doesn't say. */
export async function probeVideoDuration(mime: VideoMime, read: RangeReader, fileSize: number): Promise<number | null> {
  const windowRead = windowed(read, fileSize);
  const ms = mime === "video/mp4" ? await mp4Duration(windowRead, fileSize) : await webmDuration(windowRead, fileSize);
  return ms === null ? null : Math.max(1, Math.round(ms));
}
