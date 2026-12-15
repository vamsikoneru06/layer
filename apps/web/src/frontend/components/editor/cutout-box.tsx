"use client";

import { removeBackgroundFromImageData, type ImageState } from "@vash/engine";
import type { VisualAssetRef } from "@vash/schema";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { ApiError, getMe, uploadPhoto } from "@/frontend/lib/api";
import { Slider } from "./fields";
import { PHOTOS_UPLOADED, toAssetRef } from "./photo-actions";

const CHECKER = { backgroundImage: "repeating-conic-gradient(#d4d4d8 0 25%, #ffffff 0 50%)", backgroundSize: "12px 12px" };

/** The photo with its background made transparent, as RGBA pixels at `w`×`h`. */
function cutout(source: CanvasImageSource, w: number, h: number, tolerance: number, softness: number): ImageData | null {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  return new ImageData(new Uint8ClampedArray(removeBackgroundFromImageData(pixels.data, w, h, { tolerance, softness })), w, h);
}

/**
 * Removes a plain background from the frame's photo, in the browser: whatever colour touches the
 * photo's edges is made transparent, with a soft edge. The result is saved to the account as a new
 * PNG photo, so the original stays in Media.
 */
export function CutoutBox({ image, onApply, onClose }: { image: ImageState | undefined; onApply: (asset: VisualAssetRef) => void; onClose: () => void }) {
  const [tolerance, setTolerance] = useState(34);
  const [softness, setSoftness] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const loaded = image && typeof image === "object" ? image : null;

  useEffect(() => {
    getMe()
      .then((me) => setSignedIn(me !== null))
      .catch(() => setSignedIn(false));
  }, []);

  useEffect(() => {
    const canvas = preview.current;
    if (!canvas || !loaded) return;
    const k = Math.min(1, 280 / Math.max(loaded.width, loaded.height));
    const w = Math.max(2, Math.round(loaded.width * k));
    const h = Math.max(2, Math.round(loaded.height * k));
    try {
      const out = cutout(loaded.source, w, h, tolerance, softness);
      if (!out) return;
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")?.putImageData(out, 0, 0);
      setError(null);
    } catch {
      setError("This photo's pixels can't be read.");
    }
  }, [loaded, tolerance, softness]);

  async function apply() {
    if (!loaded || busy) return;
    setBusy(true);
    setError(null);
    try {
      const out = cutout(loaded.source, loaded.width, loaded.height, tolerance, softness);
      if (!out) throw new Error("The cutout couldn't be made in this browser.");
      const canvas = Object.assign(document.createElement("canvas"), { width: out.width, height: out.height });
      canvas.getContext("2d")!.putImageData(out, 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The cutout couldn't be saved."))), "image/png"));
      const ref = toAssetRef(await uploadPhoto(new File([blob], "cutout.png", { type: "image/png" })));
      if (!ref) throw new Error("The cutout couldn't be saved.");
      window.dispatchEvent(new Event(PHOTOS_UPLOADED));
      onApply(ref);
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : "The cutout couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-field p-3 text-[12px] text-muted">
        The photo is still loading. Try again in a moment.
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-field p-3">
      <div className="flex max-h-[160px] items-center justify-center overflow-hidden rounded-lg p-2" style={CHECKER}>
        <canvas ref={preview} aria-label="Preview of the photo without its background" className="max-h-[140px] max-w-full object-contain" />
      </div>
      <Slider label="Tolerance" value={tolerance / 100} min={0.05} max={0.85} step={0.01} onChange={(v) => setTolerance(Math.round(v * 100))} />
      <Slider label="Edge softness" value={softness / 100} min={0} max={1} step={0.01} onChange={(v) => setSoftness(Math.round(v * 100))} />
      <p className="text-[12px] text-muted">
        Works best on a plain background. It runs in your browser; the cutout is saved to your photos as a new PNG.
      </p>
      {signedIn === false && (
        <p className="text-[12px] text-muted">
          <Link href="/signin" className="font-medium text-text underline">
            Sign in
          </Link>{" "}
          to save cutouts.
        </p>
      )}
      {error && (
        <p role="alert" className="text-[12px] text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" loading={busy} disabled={signedIn !== true} onClick={() => void apply()}>
          Use cutout
        </Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
