import { useEffect, useState } from "react";
import { resolveAssets } from "@/frontend/lib/api";

const BAR_COUNT = 48;
const cache = new Map<string, number[]>();

/** Extracts `BAR_COUNT` normalised RMS peaks (0.08..1) for an audio asset, cached per `assetId`. */
export async function loadWaveformPeaks(assetId: string): Promise<number[]> {
  const hit = cache.get(assetId);
  if (hit) return hit;
  if (typeof window === "undefined" || typeof AudioContext === "undefined") return [];
  try {
    const resolved = await resolveAssets([assetId]);
    const url = resolved.assets[0]?.url;
    if (!url) return [];
    const res = await fetch(url);
    if (!res.ok) return [];
    const buf = await res.arrayBuffer();
    const ctx = new AudioContext();
    try {
      const audio = await ctx.decodeAudioData(buf);
      const data = audio.getChannelData(0);
      const step = Math.max(1, Math.floor(data.length / BAR_COUNT));
      const raw: number[] = [];
      for (let i = 0; i < BAR_COUNT; i++) {
        const start = i * step;
        const end = Math.min(data.length, start + step);
        let sum = 0;
        for (let j = start; j < end; j++) {
          const s = data[j] ?? 0;
          sum += s * s;
        }
        raw.push(Math.sqrt(sum / Math.max(1, end - start)));
      }
      const peak = Math.max(1e-4, ...raw);
      const norm = raw.map((v) => Math.max(0.08, Math.min(1, v / peak)));
      cache.set(assetId, norm);
      return norm;
    } finally {
      void ctx.close().catch(() => {});
    }
  } catch {
    return [];
  }
}

/** Deterministic placeholder bars shown while decoding or when audio bytes aren't decoded yet. */
export function fallbackWaveform(seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: BAR_COUNT }, (_, i) => {
    h = Math.imul(h ^ (i + 1), 16777619);
    const t = ((h >>> 0) % 1000) / 1000;
    return 0.18 + t * 0.72;
  });
}

export function useWaveformPeaks(assetId: string): number[] {
  const [peaks, setPeaks] = useState<number[]>(() => cache.get(assetId) ?? fallbackWaveform(assetId));
  useEffect(() => {
    let alive = true;
    void loadWaveformPeaks(assetId).then((p) => {
      if (alive && p.length > 0) setPeaks(p);
    });
    return () => {
      alive = false;
    };
  }, [assetId]);
  return peaks;
}
