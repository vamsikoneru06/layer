import { describe, expect, it } from "vitest";
import { probeVideoDuration, sniffVideoMime, type RangeReader } from "./video-probe";

const bytes = (...parts: (number[] | Uint8Array | string)[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : [...p])));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type: string, body: Uint8Array) => bytes(be32(body.length + 8), type, body);
const reader =
  (file: Uint8Array): RangeReader =>
  async (offset, length) =>
    file.slice(offset, offset + length);

/** ftyp, a media box, then moov holding mvhd (version 0): the layout of a camera file that isn't "fast start". */
function mp4(o: { brand?: string; timescale: number; duration: number; moovFirst?: boolean }) {
  const ftyp = box("ftyp", bytes(o.brand ?? "isom", be32(512), "isommp41"));
  const mvhd = box("mvhd", bytes([0, 0, 0, 0], be32(0), be32(0), be32(o.timescale), be32(o.duration), new Uint8Array(80)));
  const moov = box("moov", mvhd);
  const mdat = box("mdat", new Uint8Array(5000));
  return o.moovFirst ? bytes(ftyp, moov, mdat) : bytes(ftyp, mdat, moov);
}

/**
 * A fragmented MP4 as browsers record it: moov with an empty mvhd, the track's timescale in mdhd and a
 * default sample duration in trex, then a moof + mdat per fragment.
 */
function fragmentedMp4(o: { timescale: number; fragments: { base?: number; durations?: number[]; count?: number }[] }) {
  const full = (type: string, flags: number, body: Uint8Array) => box(type, bytes([0, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], body));
  const ftyp = box("ftyp", bytes("iso5", be32(512), "iso5iso6mp41"));
  const mvhd = full("mvhd", 0, bytes(be32(0), be32(0), be32(1000), be32(0), new Uint8Array(80)));
  const tkhd = full("tkhd", 0, bytes(be32(0), be32(0), be32(1), new Uint8Array(68)));
  const mdhd = full("mdhd", 0, bytes(be32(0), be32(0), be32(o.timescale), be32(0), new Uint8Array(4)));
  const trak = box("trak", bytes(tkhd, box("mdia", mdhd)));
  const trex = full("trex", 0, bytes(be32(1), be32(1), be32(o.timescale / 25), be32(0), be32(0)));
  const moov = box("moov", bytes(mvhd, trak, box("mvex", trex)));
  const frags = o.fragments.map((f) => {
    const tfhd = full("tfhd", 0x020000, bytes(be32(1)));
    const tfdt = f.base === undefined ? new Uint8Array(0) : full("tfdt", 0, bytes(be32(f.base)));
    const trun = f.durations
      ? full("trun", 0x000101, bytes(be32(f.durations.length), be32(0), ...f.durations.map((d) => be32(d))))
      : full("trun", 0x000001, bytes(be32(f.count ?? 0), be32(0)));
    return bytes(box("moof", box("traf", bytes(tfhd, tfdt, trun))), box("mdat", new Uint8Array(100)));
  });
  return bytes(ftyp, moov, ...frags);
}

const ebml = (id: number[], body: Uint8Array) => bytes(id, [0x80 | body.length], body);
const ebmlLong = (id: number[], body: Uint8Array) => bytes(id, [0x08, ...be32(body.length)], body); // a 5-byte size
const f64 = (n: number) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, n);
  return b;
};

const unknownSize = (id: number[], body: Uint8Array) => bytes(id, [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], body);
/** A SimpleBlock on track 1 at `relative` units after its cluster's timecode, with a little frame data. */
const block = (relative: number) => ebml([0xa3], bytes([0x81, (relative >> 8) & 255, relative & 255, 0x80], new Uint8Array(12)));

/** A WebM as MediaRecorder writes it: no duration in Info, and a Segment and clusters of unknown size. */
function recordedWebm(clusters: { timecode: number; blocks: number[] }[]) {
  const header = ebml([0x1a, 0x45, 0xdf, 0xa3], bytes(ebml([0x42, 0x82], bytes("webm"))));
  const info = ebml([0x15, 0x49, 0xa9, 0x66], ebml([0x2a, 0xd7, 0xb1], bytes([0x0f, 0x42, 0x40])));
  const body = clusters.map((c) => unknownSize([0x1f, 0x43, 0xb6, 0x75], bytes(ebml([0xe7], bytes([(c.timecode >> 8) & 255, c.timecode & 255])), ...c.blocks.map(block))));
  return bytes(header, unknownSize([0x18, 0x53, 0x80, 0x67], bytes(info, ...body)));
}

/** EBML header, then a Segment with a SeekHead to skip and an Info with the duration. */
function webm(o: { docType?: string; durationMs?: number; scale?: number[]; clusterFirst?: boolean }) {
  const header = ebml([0x1a, 0x45, 0xdf, 0xa3], bytes(ebml([0x42, 0x86], bytes([1])), ebml([0x42, 0x82], bytes(o.docType ?? "webm"))));
  const seekHead = ebml([0x11, 0x4d, 0x9b, 0x74], new Uint8Array(20));
  const info = ebml(
    [0x15, 0x49, 0xa9, 0x66],
    bytes(ebml([0x2a, 0xd7, 0xb1], bytes(o.scale ?? [0x0f, 0x42, 0x40])), ...(o.durationMs === undefined ? [] : [ebml([0x44, 0x89], f64(o.durationMs))])),
  );
  const cluster = ebml([0x1f, 0x43, 0xb6, 0x75], new Uint8Array(30));
  const segment = ebmlLong([0x18, 0x53, 0x80, 0x67], o.clusterFirst ? bytes(seekHead, cluster, info) : bytes(seekHead, info, cluster));
  return bytes(header, segment);
}

describe("sniffVideoMime", () => {
  it("recognises MP4 and WebM by their bytes", () => {
    expect(sniffVideoMime(mp4({ timescale: 1000, duration: 1 }))).toBe("video/mp4");
    expect(sniffVideoMime(webm({ durationMs: 1 }))).toBe("video/webm");
  });

  it("rejects QuickTime, Matroska that isn't WebM, images and junk", () => {
    expect(sniffVideoMime(mp4({ brand: "qt  ", timescale: 1000, duration: 1 }))).toBeNull();
    expect(sniffVideoMime(webm({ docType: "matroska" }))).toBeNull();
    expect(sniffVideoMime(bytes([0xff, 0xd8, 0xff, 0xe0], new Uint8Array(20)))).toBeNull();
    expect(sniffVideoMime(new Uint8Array(0))).toBeNull();
  });
});

describe("probeVideoDuration", () => {
  it("reads an MP4's length wherever its moov box is", async () => {
    for (const moovFirst of [true, false]) {
      const file = mp4({ timescale: 90_000, duration: 90_000 * 12.5, moovFirst });
      expect(await probeVideoDuration("video/mp4", reader(file), file.length)).toBe(12_500);
    }
  });

  it("gives null for an MP4 without a usable length", async () => {
    const file = mp4({ timescale: 0, duration: 100 });
    expect(await probeVideoDuration("video/mp4", reader(file), file.length)).toBeNull();
    const truncated = mp4({ timescale: 1000, duration: 1000 }).slice(0, 40);
    expect(await probeVideoDuration("video/mp4", reader(truncated), truncated.length)).toBeNull();
  });

  it("reads a WebM's length from its Info, in TimecodeScale units", async () => {
    const file = webm({ durationMs: 4321.4 });
    expect(await probeVideoDuration("video/webm", reader(file), file.length)).toBe(4321);
    const coarse = webm({ durationMs: 30, scale: [0x05, 0xf5, 0xe1, 0x00] }); // 100 ms units
    expect(await probeVideoDuration("video/webm", reader(coarse), coarse.length)).toBe(3000);
  });

  it("adds up a fragmented MP4 whose moov gives no length", async () => {
    // 90 kHz: two fragments of 25 frames at 3600 units each = 2 s, then a third placed by tfdt.
    const counted = fragmentedMp4({ timescale: 90_000, fragments: [{ count: 25 }, { count: 25 }] });
    expect(await probeVideoDuration("video/mp4", reader(counted), counted.length)).toBe(2000);
    const timed = fragmentedMp4({ timescale: 1000, fragments: [{ base: 0, durations: [500, 500] }, { base: 1000, durations: [250, 250] }, { base: 3000, durations: [200] }] });
    expect(await probeVideoDuration("video/mp4", reader(timed), timed.length)).toBe(3200);
    const empty = fragmentedMp4({ timescale: 1000, fragments: [] });
    expect(await probeVideoDuration("video/mp4", reader(empty), empty.length)).toBeNull();
  });

  it("reads a recorded WebM's length from its last block when Info has none", async () => {
    const file = recordedWebm([
      { timecode: 0, blocks: [0, 33, 66] },
      { timecode: 1000, blocks: [0, 500, 1250] },
    ]);
    expect(await probeVideoDuration("video/webm", reader(file), file.length)).toBe(2250);
    // Few range reads, however many blocks: the probe reads in large windows.
    let reads = 0;
    const counting: RangeReader = async (o, l) => (reads++, file.slice(o, o + l));
    await probeVideoDuration("video/webm", counting, file.length);
    expect(reads).toBe(1);
  });

  it("gives null for a WebM with no duration and no blocks, or one that starts its clusters first", async () => {
    const none = webm({});
    expect(await probeVideoDuration("video/webm", reader(none), none.length)).toBeNull();
    const live = webm({ durationMs: 1000, clusterFirst: true });
    expect(await probeVideoDuration("video/webm", reader(live), live.length)).toBeNull();
  });
});
