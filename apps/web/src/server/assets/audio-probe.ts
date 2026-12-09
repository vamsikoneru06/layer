/**
 * Reads what the server needs to know about an uploaded sound file straight from its bytes: whether it
 * is really the MP3, M4A, WAV or Ogg file it claimed to be, and how long it plays. Nothing is decoded,
 * and neither the declared MIME nor a length the browser reports is trusted.
 */
import { probeMp4Duration, windowed, type RangeReader } from "./video-probe";

export type AudioMime = "audio/mpeg" | "audio/mp4" | "audio/wav" | "audio/ogg";

/** How many leading bytes `sniffAudioMime` needs. */
export const AUDIO_SNIFF_BYTES = 64;

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const u32be = (b: Uint8Array, at: number) => ((b[at]! << 24) >>> 0) + (b[at + 1]! << 16) + (b[at + 2]! << 8) + b[at + 3]!;
const u16le = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8);
const u32le = (b: Uint8Array, at: number) => (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16)) + b[at + 3]! * 2 ** 24;

/* ----- MP3 ----- */

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

interface Mp3Frame {
  /** Bytes in the frame, header included. */
  length: number;
  sampleRate: number;
  samples: number;
  /** Where a Xing or Info header would start, from the frame's first byte. */
  xingAt: number;
}

/** An MPEG Layer III frame header at `at`, or null. Free-format and reserved values are refused. */
function mp3Frame(b: Uint8Array, at: number): Mp3Frame | null {
  if (at + 4 > b.length || b[at] !== 0xff || (b[at + 1]! & 0xe0) !== 0xe0) return null;
  const version = (b[at + 1]! >> 3) & 3; // 3 = MPEG 1, 2 = MPEG 2, 0 = MPEG 2.5
  const layer = (b[at + 1]! >> 1) & 3; // 1 = Layer III
  const bitrateIndex = b[at + 2]! >> 4;
  const rateIndex = (b[at + 2]! >> 2) & 3;
  if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null;
  const v1 = version === 3;
  const bitrate = (v1 ? BITRATES_V1 : BITRATES_V2)[bitrateIndex]! * 1000;
  const sampleRate = SAMPLE_RATES[version]![rateIndex]!;
  const padding = (b[at + 2]! >> 1) & 1;
  const mono = b[at + 3]! >> 6 === 3;
  return {
    length: Math.floor(((v1 ? 144 : 72) * bitrate) / sampleRate) + padding,
    sampleRate,
    samples: v1 ? 1152 : 576,
    xingAt: 4 + (v1 ? (mono ? 17 : 32) : mono ? 9 : 17),
  };
}

/** The size of an ID3v2 tag at `at` (header and footer included), or 0. */
function id3Size(b: Uint8Array, at: number): number {
  if (at + 10 > b.length || ascii(b, at, 3) !== "ID3" || b[at + 3]! > 4 || b[at + 3]! < 2) return 0;
  const size = b.subarray(at + 6, at + 10);
  if (size.some((x) => x >= 0x80)) return 0;
  return 10 + ((size[0]! << 21) | (size[1]! << 14) | (size[2]! << 7) | size[3]!) + (b[at + 5]! & 0x10 ? 10 : 0);
}

/** Frames walked when the file has no Xing or VBRI header (about 25 minutes at 44.1 kHz). */
const MAX_MP3_FRAMES = 40_000;
/** How far past the tags the first frame is looked for. */
const MP3_SEARCH = 64 * 1024;

async function mp3Duration(read: RangeReader, fileSize: number): Promise<number | null> {
  let at = 0;
  for (let tags = 0; tags < 4; tags++) {
    const size = id3Size(await read(at, 10), 0);
    if (!size) break;
    at += size;
  }
  // The first frame is the first header that a second valid header follows.
  const search = await read(at, Math.min(MP3_SEARCH, Math.max(0, fileSize - at)));
  let first = -1;
  for (let i = 0; i + 4 <= search.length; i++) {
    const f = mp3Frame(search, i);
    if (!f) continue;
    const end = i + f.length;
    const next = end + 4 <= search.length ? search.subarray(end, end + 4) : await read(at + end, 4);
    // A file of a single frame has nothing after it.
    if (next.length < 4 || mp3Frame(next, 0)) {
      first = at + i;
      break;
    }
  }
  if (first < 0) return null;
  const head = await read(first, 192);
  const frame = mp3Frame(head, 0)!;
  // A Xing or Info header (written by most encoders) or a VBRI header counts the frames.
  let frames = 0;
  const xing = ascii(head, frame.xingAt, 4);
  if ((xing === "Xing" || xing === "Info") && u32be(head, frame.xingAt + 4) & 1) frames = u32be(head, frame.xingAt + 8);
  else if (ascii(head, 36, 4) === "VBRI") frames = u32be(head, 36 + 14);
  if (frames > 0) return (frames * frame.samples * 1000) / frame.sampleRate;
  // Otherwise every frame is walked and counted.
  let ms = 0;
  let count = 0;
  for (let pos = first; pos + 4 <= fileSize && count < MAX_MP3_FRAMES; count++) {
    const f = mp3Frame(await read(pos, 4), 0);
    if (!f) break;
    ms += (f.samples * 1000) / f.sampleRate;
    pos += f.length;
  }
  return count > 0 ? ms : null;
}

/* ----- WAV ----- */

/** PCM, IEEE float and "extensible" (which wraps them): what browsers play. */
const WAV_FORMATS = new Set([1, 3, 0xfffe]);

async function wavDuration(read: RangeReader, fileSize: number): Promise<number | null> {
  let byteRate = 0;
  for (let at = 12, steps = 0; at + 8 <= fileSize && steps < 64; steps++) {
    const head = await read(at, 24);
    if (head.length < 8) break;
    const id = ascii(head, 0, 4);
    const size = u32le(head, 4);
    if (id === "fmt ") {
      if (head.length < 24 || !WAV_FORMATS.has(u16le(head, 8))) return null;
      byteRate = u32le(head, 16);
    } else if (id === "data") {
      if (!byteRate) return null;
      // Streamed recordings can leave the size unset: the data then runs to the end of the file.
      const bytes = Math.min(size, fileSize - at - 8);
      return bytes > 0 ? (bytes / byteRate) * 1000 : null;
    }
    at += 8 + size + (size & 1);
  }
  return null;
}

/* ----- Ogg (Vorbis or Opus) ----- */

/** Where the first packet of an Ogg page at `at` starts, or -1. */
function oggPacket(b: Uint8Array, at: number): number {
  if (at + 27 > b.length || ascii(b, at, 4) !== "OggS" || b[at + 4] !== 0) return -1;
  return at + 27 + b[at + 26]!;
}

type OggCodec = { kind: "vorbis"; rate: number } | { kind: "opus"; preSkip: number };

function oggCodec(head: Uint8Array): OggCodec | null {
  const p = oggPacket(head, 0);
  if (p < 0) return null;
  if (ascii(head, p, 7) === "\x01vorbis" && p + 16 <= head.length) {
    const rate = u32le(head, p + 12);
    return rate > 0 ? { kind: "vorbis", rate } : null;
  }
  if (ascii(head, p, 8) === "OpusHead" && p + 12 <= head.length) return { kind: "opus", preSkip: u16le(head, p + 10) };
  return null;
}

/** An Ogg page is at most 65,307 bytes, so the last one starts within this much of the end. */
const OGG_TAIL = 65_536 + 27;

async function oggDuration(read: RangeReader, fileSize: number): Promise<number | null> {
  const head = await read(0, 64);
  const codec = oggCodec(head);
  if (!codec) return null;
  const serial = u32le(head, 14);
  const from = Math.max(0, fileSize - OGG_TAIL);
  const tail = await read(from, fileSize - from);
  // The last page of this stream with a granule position says how many samples came before its end.
  for (let at = tail.length - 27; at >= 0; at--) {
    if (tail[at] !== 0x4f || ascii(tail, at, 4) !== "OggS" || u32le(tail, at + 14) !== serial) continue;
    const low = u32le(tail, at + 6);
    const high = u32le(tail, at + 10);
    if (low === 0xffffffff && high === 0xffffffff) continue; // no packet ends on this page
    const granule = high * 2 ** 32 + low;
    const samples = codec.kind === "opus" ? granule - codec.preSkip : granule;
    const ms = (samples / (codec.kind === "opus" ? 48_000 : codec.rate)) * 1000;
    return ms > 0 ? ms : null;
  }
  return null;
}

/* ----- Both ----- */

/** M4A files are MP4 containers; these brands are what audio encoders and phones write. */
const M4A_BRANDS = new Set(["M4A ", "M4B ", "mp42", "mp41", "isom", "iso2", "iso5", "iso6", "dash"]);

/** The sound type a file's leading bytes prove, or null. An MP3 is confirmed when its length is read. */
export function sniffAudioMime(head: Uint8Array): AudioMime | null {
  if (head.length >= 12 && ascii(head, 4, 4) === "ftyp" && M4A_BRANDS.has(ascii(head, 8, 4))) return "audio/mp4";
  if (head.length >= 12 && ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WAVE") return "audio/wav";
  if (oggCodec(head)) return "audio/ogg";
  if (id3Size(head, 0) || mp3Frame(head, 0)) return "audio/mpeg";
  return null;
}

/** How long the file plays, in whole milliseconds, or null when it can't be read. */
export async function probeAudioDuration(mime: AudioMime, read: RangeReader, fileSize: number): Promise<number | null> {
  if (mime === "audio/mp4") return round(await probeMp4Duration(read, fileSize));
  const windowRead = windowed(read, fileSize);
  if (mime === "audio/wav") return round(await wavDuration(windowRead, fileSize));
  if (mime === "audio/ogg") return round(await oggDuration(windowRead, fileSize));
  return round(await mp3Duration(windowRead, fileSize));
}

const round = (ms: number | null) => (ms === null || !Number.isFinite(ms) ? null : Math.max(1, Math.round(ms)));
