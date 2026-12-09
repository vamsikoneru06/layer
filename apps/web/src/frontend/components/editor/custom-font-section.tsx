"use client";

import { type EditorCore } from "@vash/engine";
import { type TextNode } from "@vash/schema";
import { Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ApiError, FONT_ACCEPT, getMe, listFonts, uploadFont, type Photo } from "@/frontend/lib/api";
import { SelectField } from "./fields";

const fontName = (file: string | null | undefined) => (file ?? "Font").replace(/\.(ttf|otf|woff2)$/i, "").slice(0, 80);

/**
 * Upload a font file for a text layer, or choose one of your uploaded fonts. The font is an asset of the design, so
 * it is saved with it. Built-in families stay in the Font menu above.
 */
export function CustomFontControls({
  core,
  node,
  disabled,
  update,
}: {
  core: EditorCore;
  node: TextNode;
  disabled: boolean;
  update: (patch: Record<string, unknown>, final?: boolean) => void;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [fonts, setFonts] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getMe()
      .then((me) => {
        setSignedIn(me !== null);
        if (me) void listFonts().then((page) => setFonts(page.items)).catch(() => setError("Your fonts couldn't be loaded."));
      })
      .catch(() => setSignedIn(false));
  }, []);

  /** Makes a font the layer's font: the file joins the design, then the layer uses it. */
  function use(font: Photo) {
    if (!core.doc.assets[font.id]) {
      core.dispatch({ type: "asset", id: font.id, ref: { id: font.id, kind: "font", mime: font.mime as "font/ttf" | "font/otf" | "font/woff2" } });
    }
    update({ font: { family: fontName(font.name), weight: 400, style: "normal", assetId: font.id } });
  }

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const font = await uploadFont(file);
      setFonts((list) => [font, ...list]);
      use(font);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `${file.name} couldn't be uploaded.`);
    } finally {
      setBusy(false);
    }
  }

  if (signedIn === false) {
    return (
      <p className="text-[12px] text-muted">
        Uploading a font needs an account.{" "}
        <Link href="/signin" className="font-medium text-text underline">
          Sign in
        </Link>{" "}
        to add one. Built-in fonts work without an account.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        hidden
        accept={FONT_ACCEPT}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || busy || signedIn !== true}
          onClick={() => input.current?.click()}
          className="glass-btn glass-secondary flex h-8 flex-none items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium disabled:opacity-60"
        >
          <Upload aria-hidden className="size-3.5" />
          <span className="glass-label">{busy ? "Uploading…" : "Upload font"}</span>
        </button>
        {fonts.length > 0 && (
          <div className="min-w-0 flex-1">
            <SelectField name="Your fonts" value={node.font.assetId ?? ""} disabled={disabled} onChange={(id) => {
              const font = fonts.find((f) => f.id === id);
              if (font) use(font);
            }}>
              <option value="" disabled>
                Choose one of yours
              </option>
              {fonts.map((f) => (
                <option key={f.id} value={f.id}>
                  {fontName(f.name)}
                </option>
              ))}
            </SelectField>
          </div>
        )}
      </div>
      <p className="text-[12px] text-muted">TTF, OTF or WOFF2, up to 2 MB. Only use a font your licence lets you embed in designs.</p>
      {error && (
        <p role="alert" className="text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
