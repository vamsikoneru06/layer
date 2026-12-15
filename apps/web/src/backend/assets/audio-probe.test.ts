import { describe, expect, it } from "vitest";
import { probeAudioDuration, sniffAudioMime } from "./audio-probe";
import type { RangeReader } from "./video-probe";

const bytes = (...parts: (number[] | Uint8Array | string)[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : [...p])));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, (n >>> 8) & 255];
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const box = (type: string, body: Uint8Array) => bytes(be32(body.length + 8), type, body);
const reader =
  (file: Uint8Array): RangeReader =>
  async (offset, length) =>
    file.slice(offset, offset + length);
const probe = (mime: Parameters<typeof probeAudioDuration>[0], file: Uint8Array) => probeAudioDuration(mime, reader(file), file.length);

/** MPEG 1 Layer III, 128 kbps, 44.1 kHz, stereo: 417 bytes and 1152 samples a frame. */
const FRAME_HEADER = [0xff, 0xfb, 0x90, 0x00];
const frame = (body: Uint8Array = new Uint8Array(413)) => bytes(FRAME_HEADER, body);
const id3 = (size: number) => bytes("ID3", [3, 0, 0], [0, 0, (size >> 7) & 127, size & 127], new Uint8Array(size));

function mp3(frames: number, o: { tag?: boolean; xingFrames?: number } = {}) {
  const parts: Uint8Array[] = [];
  if (o.tag) parts.push(id3(300));
  if (o.xingFrames !== undefined) {
    // The Xing header sits after the side information: 32 bytes for MPEG 1 stereo.
    const body = new Uint8Array(413);
    body.set(bytes(new Uint8Array(32), "Xing", be32(1), be32(o.xingFrames)));
    parts.push(frame(body));
  }
  for (let i = 0; i < frames; i++) parts.push(frame());
  return bytes(...parts);
}

function wav(o: { format?: number; byteRate: number; dataBytes: number; dataSize?: number }) {
  const fmt = bytes("fmt ", le32(16), le16(o.format ?? 1), le16(1), le32(o.byteRate), le32(o.byteRate), le16(1), le16(8));
  const data = bytes("data", le32(o.dataSize ?? o.dataBytes), new Uint8Array(o.dataBytes));
  return bytes("RIFF", le32(4 + fmt.length + data.length), "WAVE", bytes("LIST", le32(5), "abcde", [0]), fmt, data);
}

const oggPage = (o: { granule: number; serial?: number; packet: Uint8Array; bos?: boolean }) =>
  bytes("OggS", [0, o.bos ? 2 : 0], le32(o.granule), le32(0), le32(o.serial ?? 7), le32(0), le32(0), [1, o.packet.length], o.packet);

function opus(samples: number, preSkip = 312) {
  const head = oggPage({ granule: 0, bos: true, packet: bytes("OpusHead", [1, 2], le16(preSkip), le32(48_000), le16(0), [0]) });
  const audio = oggPage({ granule: samples + preSkip, packet: new Uint8Array(200) });
  return bytes(head, oggPage({ granule: 0, packet: bytes("OpusTags", new Uint8Array(20)) }), audio);
}

function vorbis(samples: number, rate: number) {
  const head = oggPage({ granule: 0, bos: true, packet: bytes("\x01vorbis", le32(0), [1], le32(rate), new Uint8Array(15)) });
  return bytes(head, oggPage({ granule: samples, packet: new Uint8Array(200) }), oggPage({ granule: 0, serial: 9, packet: new Uint8Array(10) }));
}

function m4a(timescale: number, duration: number) {
  const ftyp = box("ftyp", bytes("M4A ", be32(512), "M4A isommp42"));
  const mvhd = box("mvhd", bytes([0, 0, 0, 0], be32(0), be32(0), be32(timescale), be32(duration), new Uint8Array(80)));
  return bytes(ftyp, box("moov", mvhd), box("mdat", new Uint8Array(1000)));
}

describe("sniffAudioMime", () => {
  it("recognises MP3 (with or without a tag), M4A, WAV and Ogg", () => {
    expect(sniffAudioMime(mp3(2).subarray(0, 64))).toBe("audio/mpeg");
    expect(sniffAudioMime(mp3(2, { tag: true }).subarray(0, 64))).toBe("audio/mpeg");
    expect(sniffAudioMime(m4a(1000, 5000).subarray(0, 64))).toBe("audio/mp4");
    expect(sniffAudioMime(wav({ byteRate: 8000, dataBytes: 100 }).subarray(0, 64))).toBe("audio/wav");
    expect(sniffAudioMime(opus(48_000).subarray(0, 64))).toBe("audio/ogg");
    expect(sniffAudioMime(vorbis(44_100, 44_100).subarray(0, 64))).toBe("audio/ogg");
  });

  it.each([
    ["text", bytes("hello, this is not a sound file at all")],
    ["a JPEG", bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])],
    ["a WebP", bytes("RIFF", le32(36), "WEBPVP8 ")],
    ["a QuickTime movie", box("ftyp", bytes("qt  ", be32(0)))],
    ["an Ogg file that is neither Vorbis nor Opus", oggPage({ granule: 0, bos: true, packet: bytes("\x7fFLAC", new Uint8Array(20)) })],
    ["nothing", new Uint8Array()],
  ])("rejects %s", (_name, input) => {
    expect(sniffAudioMime(input)).toBeNull();
  });
});

describe("probeAudioDuration", () => {
  it("counts the frames of an MP3 without a header, after its ID3 tag", async () => {
    expect(await probe("audio/mpeg", mp3(100, { tag: true }))).toBe(Math.round((100 * 1152 * 1000) / 44_100));
  });

  it("reads the frame count from a Xing header", async () => {
    expect(await probe("audio/mpeg", mp3(3, { xingFrames: 1000 }))).toBe(Math.round((1000 * 1152 * 1000) / 44_100));
  });

  it("refuses an MP3 with no frames", async () => {
    expect(await probe("audio/mpeg", id3(300))).toBeNull();
  });

  it("divides a WAV's data by its byte rate, skipping other chunks", async () => {
    expect(await probe("audio/wav", wav({ byteRate: 8000, dataBytes: 12_000 }))).toBe(1500);
    // A size left unset by a streaming recorder: the data runs to the end of the file.
    expect(await probe("audio/wav", wav({ byteRate: 8000, dataBytes: 4000, dataSize: 0xffffffff }))).toBe(500);
    expect(await probe("audio/wav", wav({ format: 2, byteRate: 8000, dataBytes: 4000 }))).toBeNull();
  });

  it("reads an Ogg file's last granule position", async () => {
    expect(await probe("audio/ogg", opus(3 * 48_000))).toBe(3000);
    expect(await probe("audio/ogg", vorbis(88_200, 44_100))).toBe(2000);
  });

  it("reads an M4A's length from its movie header", async () => {
    expect(await probe("audio/mp4", m4a(44_100, 44_100 * 7))).toBe(7000);
  });
});
