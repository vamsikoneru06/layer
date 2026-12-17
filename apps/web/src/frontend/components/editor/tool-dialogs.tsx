"use client";

import {
  analyzeTimelinePacing,
  applyOccasionTemplateToDoc,
  auditDesign,
  auditPhotoAspectDistortion,
  auditPrintBleedAndInk,
  BARCODE_MAX_CHARS,
  barcodePath,
  BEGINNER_GUIDE_TOPICS,
  buildDevJsonManifest,
  buildSvgSpriteSheet,
  buildTailwindTokensSnippet,
  collectDocColors,
  collectDocFonts,
  computeBookSpineMm,
  computeEan13CheckDigit,
  computePrintDimensions,
  computeVisualBalance,
  estimateAudioLoudnessHealth,
  extractMergeFields,
  findLayerHealthIssues,
  findText,
  findUnusedAssets,
  formatQrPayload,
  generate603010Palette,
  generateBlobPath,
  insertBarcode,
  insertBlob,
  insertQr,
  insertStarterKit,
  insertSvgPath,
  insertVectorShape,
  insertWordCloud,
  OCCASION_DOMAINS,
  OCCASION_THEMES,
  offsetPathBlocker,
  parseSvgSnippet,
  planAutoNameLayers,
  planConsolidateSimilarColors,
  planDataMerge,
  planEnforceMinFontSize,
  planFixAllContrastIssues,
  planFlipLightDarkTheme,
  planOffsetPath,
  planPruneEmptyAndHidden,
  planPruneMicroSlivers,
  planPurgeUnusedAssets,
  planRepeat,
  planReplaceColor,
  planReplaceFont,
  planRoundCorners,
  planShiftDocTemperature,
  planSuggestMissingAltText,
  printPreflightSummary,
  QR_MAX_BYTES,
  reduceAspectRatio,
  REPEAT_MAX,
  repeatSelection,
  replaceDocColor,
  replaceDocFont,
  replaceText,
  runPlan,
  spiralPath,
  STARTER_KITS_300,
  starPath,
  wavePath,
  type EditorCore,
  type RepeatSpec,
  type VectorGeneratorSpec,
} from "@vash/engine";
import { FONT_FAMILIES } from "@vash/schema";
import { useState } from "react";
import { setBeginnerHints, useBeginnerHints } from "@/frontend/lib/beginner-hints";
import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { ColorField, NumberField, Row, Segmented, SelectField, Slider, Switch } from "./fields";

const INPUT =
  "h-9 w-full min-w-0 rounded-lg bg-field px-3 text-[14px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text disabled:cursor-not-allowed";

/** Copies of the selected layer in a line (each a step further) or spaced round a circle. One undo step. */
export function RepeatDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <RepeatForm onClose={onClose} core={core} /> : null;
}

function RepeatForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [kind, setKind] = useState<RepeatSpec["kind"]>("line");
  const [count, setCount] = useState(4);
  const [dx, setDx] = useState(() => {
    const id = core.getState().selection[0];
    return Math.round((id ? core.doc.nodes[id]?.width ?? 100 : 100) * 1.2);
  });
  const [dy, setDy] = useState(0);
  const [rotate, setRotate] = useState(0);
  const [scale, setScale] = useState(100);
  const [radius, setRadius] = useState(() => Math.round(Math.min(core.doc.artboard.width, core.doc.artboard.height) * 0.25));
  const spec: RepeatSpec = kind === "line" ? { kind, count, dx, dy, rotate, scale: scale / 100 } : { kind, count, radius };
  const plan = planRepeat(core.doc, core.getState().selection, core.mode, spec);
  return (
    <Dialog open onClose={onClose} title="Step and repeat">
      <Segmented
        name="Repeat along"
        value={kind}
        options={[
          { value: "line", label: "In a line" },
          { value: "circle", label: "Round a circle" },
        ]}
        onChange={setKind}
      />
      <Row label="Copies">
        <div className="w-[110px]">
          <NumberField label="#" name="Number of copies" value={count} min={1} max={REPEAT_MAX} onCommit={(v) => setCount(Math.round(v))} />
        </div>
      </Row>
      {kind === "line" ? (
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" name="Move each copy across" value={dx} suffix="px" onCommit={setDx} />
          <NumberField label="Y" name="Move each copy down" value={dy} suffix="px" onCommit={setDy} />
          <NumberField label="↻" name="Turn each copy" value={rotate} min={-360} max={360} suffix="°" onCommit={setRotate} />
          <NumberField label="%" name="Scale each copy" value={scale} min={10} max={400} onCommit={setScale} />
        </div>
      ) : (
        <Row label="Radius">
          <div className="w-[110px]">
            <NumberField label="R" name="Circle radius" value={radius} min={1} suffix="px" onCommit={setRadius} />
          </div>
        </Row>
      )}
      <p className="text-[12px] text-muted">
        {kind === "line" ? "Each copy moves, turns and scales one step more than the one before." : "The copies sit evenly round a circle below the layer, each turned to face out."}
      </p>
      {!plan.ok && (
        <p role="alert" className="text-[13px] text-danger">
          {plan.reason}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!plan.ok} onClick={() => repeatSelection(core, spec) && onClose()}>
          Make copies
        </Button>
      </div>
    </Dialog>
  );
}

/** Finds text in every text layer of this page (every scene of a video) and replaces it as one undo step. */
export function FindReplaceDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <FindReplaceForm onClose={onClose} core={core} /> : null;
}

function FindReplaceForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const hits = query ? findText(core.doc, query, matchCase) : [];
  const total = hits.reduce((n, h) => n + h.count, 0);
  const replace = () => {
    const ok = replaceText(core, query, replacement, matchCase);
    setMessage(core.getState().notice ?? (ok ? "Replaced." : null));
  };
  return (
    <Dialog open onClose={onClose} title="Find and replace">
      <label className="flex flex-col gap-1.5 text-[13px] text-muted">
        Find
        <input autoFocus className={INPUT} value={query} onChange={(e) => (setQuery(e.target.value), setMessage(null))} />
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] text-muted">
        Replace with
        <input className={INPUT} value={replacement} onChange={(e) => setReplacement(e.target.value)} onKeyDown={(e) => e.key === "Enter" && total > 0 && replace()} />
      </label>
      <Row label="Match case">
        <Switch label="Match case" checked={matchCase} onChange={setMatchCase} />
      </Row>
      <p role="status" className="text-[13px] text-muted">
        {message ??
          (query
            ? total === 0
              ? "No matches on this page."
              : `${total} ${total === 1 ? "match" : "matches"} in ${hits.length} text ${hits.length === 1 ? "layer" : "layers"}.`
            : "Searches every text layer on this page. In a video, every scene.")}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={hits.length === 0} onClick={() => core.select(hits.map((h) => h.id))}>
          Select matches
        </Button>
        <Button disabled={total === 0} onClick={replace}>
          Replace all
        </Button>
      </div>
    </Dialog>
  );
}

/** Asks for a link or short text and adds a QR code for it. */
export function QrDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <QrForm onClose={onClose} core={core} /> : null;
}

function QrForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [kind, setKind] = useState<"url" | "wifi" | "vcard" | "email">("url");
  const [text, setText] = useState("https://");
  const [ssid, setSsid] = useState("");
  const [wifiPass, setWifiPass] = useState("");
  const [vcName, setVcName] = useState("");
  const [vcEmail, setVcEmail] = useState("");
  const [vcPhone, setVcPhone] = useState("");
  const [mailTo, setMailTo] = useState("");

  const payload =
    kind === "url"
      ? text
      : kind === "wifi"
        ? formatQrPayload({ kind: "wifi", ssid, password: wifiPass, security: wifiPass ? "WPA" : "nopass" })
        : kind === "vcard"
          ? formatQrPayload({ kind: "vcard", name: vcName, email: vcEmail, phone: vcPhone })
          : formatQrPayload({ kind: "email", to: mailTo });

  const bytes = new TextEncoder().encode(payload.trim()).length;
  const tooLong = bytes > QR_MAX_BYTES;
  const empty = kind === "url" ? text.trim().length === 0 : kind === "wifi" ? ssid.trim().length === 0 : kind === "vcard" ? vcName.trim().length === 0 : mailTo.trim().length === 0;
  const add = () => {
    if (!empty && !tooLong && insertQr(core, payload)) onClose();
  };
  return (
    <Dialog open onClose={onClose} title="QR code">
      <Segmented
        name="QR type"
        value={kind}
        options={[
          { value: "url", label: "Link" },
          { value: "wifi", label: "Wi-Fi" },
          { value: "vcard", label: "Contact" },
          { value: "email", label: "Email" },
        ]}
        onChange={setKind}
      />
      {kind === "url" && (
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">
          Link or text
          <input autoFocus className={INPUT} value={text} maxLength={QR_MAX_BYTES * 2} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        </label>
      )}
      {kind === "wifi" && (
        <div className="flex flex-col gap-2">
          <input autoFocus placeholder="Network name (SSID)" aria-label="Wi-Fi network name" className={INPUT} value={ssid} onChange={(e) => setSsid(e.target.value)} />
          <input placeholder="Password (leave empty if open)" aria-label="Wi-Fi password" className={INPUT} value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} />
        </div>
      )}
      {kind === "vcard" && (
        <div className="flex flex-col gap-2">
          <input autoFocus placeholder="Full name" aria-label="Contact name" className={INPUT} value={vcName} onChange={(e) => setVcName(e.target.value)} />
          <input placeholder="Email" aria-label="Contact email" className={INPUT} value={vcEmail} onChange={(e) => setVcEmail(e.target.value)} />
          <input placeholder="Phone" aria-label="Contact phone" className={INPUT} value={vcPhone} onChange={(e) => setVcPhone(e.target.value)} />
        </div>
      )}
      {kind === "email" && (
        <input autoFocus placeholder="hello@example.com" aria-label="Email address" className={INPUT} value={mailTo} onChange={(e) => setMailTo(e.target.value)} />
      )}
      <p className={tooLong ? "text-[13px] text-danger" : "text-[12px] text-muted"} role={tooLong ? "alert" : undefined}>
        {tooLong ? `Too long: a QR code holds up to ${QR_MAX_BYTES} characters.` : "The code is a shape, so you can recolour and resize it. Keep good contrast so phones can read it, and test it before you print."}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={tooLong || empty} onClick={add}>
          Add QR code
        </Button>
      </div>
    </Dialog>
  );
}

/** Expands or insets the selected closed shape(s) by `distance` pixels. */
export function OffsetPathDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <OffsetPathForm onClose={onClose} core={core} /> : null;
}

function OffsetPathForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [distance, setDistance] = useState(16);
  const [keepOriginal, setKeepOriginal] = useState(false);
  const blocked = offsetPathBlocker(core.doc, core.getState().selection);
  const plan = blocked ? null : planOffsetPath(core.doc, core.getState().selection, core.mode, distance, { keepOriginal });
  const error = blocked ?? (plan && !plan.ok ? plan.reason : null);

  const applyOffset = () => {
    if (runPlan(core, planOffsetPath(core.doc, core.getState().selection, core.mode, distance, { keepOriginal }))) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Offset path">
      <Slider label="Distance" value={distance} min={-200} max={200} readout={(v) => `${v} px`} onChange={(v) => setDistance(v)} />
      <Row label="Keep original">
        <Switch label="Keep original shape" checked={keepOriginal} onChange={setKeepOriginal} />
      </Row>
      <p className="text-[12px] text-muted">Positive values expand the shape outward; negative values inset it inward.</p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={Boolean(error) || distance === 0} onClick={applyOffset}>
          Apply offset
        </Button>
      </div>
    </Dialog>
  );
}

/** Finds every use of a colour across the active page (or every scene) and replaces it in one undo step. */
export function ReplaceColorDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <ReplaceColorForm onClose={onClose} core={core} /> : null;
}

function ReplaceColorForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [scope, setScope] = useState<"page" | "all">(core.doc.video ? "all" : "page");
  const colors = collectDocColors(core.doc, scope);
  const [fromColor, setFromColor] = useState<string>(() => colors[0] ?? "#1D1D1F");
  const [toColor, setToColor] = useState<string>("#FF3EA5");
  const [message, setMessage] = useState<string | null>(null);
  const plan = planReplaceColor(core.doc, fromColor, toColor, core.mode, scope);

  const applyReplace = () => {
    const ok = replaceDocColor(core, fromColor, toColor, scope);
    setMessage(core.getState().notice ?? (ok ? "Colour replaced." : null));
  };

  return (
    <Dialog open onClose={onClose} title="Replace colour">
      {colors.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] text-muted">Colours in this design</span>
          <div className="flex flex-wrap gap-1.5">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Pick ${c}`}
                onClick={() => {
                  setFromColor(c);
                  setMessage(null);
                }}
                className={`size-6 rounded-md border transition ${fromColor.toLowerCase() === c.toLowerCase() ? "border-text ring-2 ring-text ring-offset-1 ring-offset-bg" : "border-line"}`}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
          </div>
        </div>
      )}
      <Row label="Find colour">
        <ColorField name="Find colour" value={fromColor} onChange={(c) => { setFromColor(c); setMessage(null); }} />
      </Row>
      <Row label="Replace with">
        <ColorField name="Replace with" value={toColor} onChange={(c) => { setToColor(c); setMessage(null); }} />
      </Row>
      {core.doc.video && (
        <Segmented
          name="Scope"
          value={scope}
          options={[
            { value: "page", label: "Current scene" },
            { value: "all", label: "Every scene" },
          ]}
          onChange={(v) => {
            setScope(v);
            setMessage(null);
          }}
        />
      )}
      {(message || !plan.ok) && (
        <p role="status" className="text-[13px] text-muted">
          {message ?? (!plan.ok ? plan.reason : "")}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button disabled={!plan.ok} onClick={applyReplace}>
          Replace colour
        </Button>
      </div>
    </Dialog>
  );
}

/** Organic blob generator with live preview, lobe count, wobble and random seed. */
export function BlobDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <BlobForm onClose={onClose} core={core} /> : null;
}

function BlobForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [lobes, setLobes] = useState(6);
  const [irregularity, setIrregularity] = useState(35);
  const [seed, setSeed] = useState(1);
  const [color, setColor] = useState("#1D1D1F");
  const d = generateBlobPath(lobes, irregularity / 100, seed);

  const add = () => {
    if (insertBlob(core, { lobes, irregularity: irregularity / 100, seed, color })) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Blob generator">
      <div className="grid h-[140px] place-items-center rounded-xl bg-bg2">
        <svg viewBox="0 0 1 1" className="size-[110px]" aria-hidden>
          <path d={d} fill={color} />
        </svg>
      </div>
      <Slider label="Lobes" value={lobes} min={3} max={14} step={1} readout={(v) => String(Math.round(v))} onChange={(v) => setLobes(Math.round(v))} />
      <Slider label="Wobble" value={irregularity} min={5} max={75} step={1} readout={(v) => `${Math.round(v)}%`} onChange={(v) => setIrregularity(Math.round(v))} />
      <Row label="Colour">
        <ColorField name="Blob colour" value={color} onChange={setColor} />
      </Row>
      <div className="flex justify-between gap-2">
        <Button variant="secondary" onClick={() => setSeed((s) => s + 1)}>
          Randomise
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={add}>Add blob</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Procedural Star, Spiral and Wave vector generator with live SVG preview. */
export function VectorGeneratorDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <VectorGeneratorForm onClose={onClose} core={core} /> : null;
}

function VectorGeneratorForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [kind, setKind] = useState<VectorGeneratorSpec["kind"]>("star");
  const [points, setPoints] = useState(5);
  const [innerRadius, setInnerRadius] = useState(44);
  const [turns, setTurns] = useState(3);
  const [cycles, setCycles] = useState(3);
  const [amplitude, setAmplitude] = useState(40);
  const [color, setColor] = useState("#1D1D1F");

  const previewD =
    kind === "star"
      ? starPath(points, innerRadius / 100)
      : kind === "spiral"
        ? spiralPath(turns)
        : wavePath(cycles, amplitude / 100);

  const spec: VectorGeneratorSpec =
    kind === "star"
      ? { kind: "star", points, innerRatio: innerRadius / 100, color }
      : kind === "spiral"
        ? { kind: "spiral", turns, color }
        : { kind: "wave", cycles, amplitude: amplitude / 100, color };

  const add = () => {
    if (insertVectorShape(core, spec)) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Star, spiral and wave">
      <Segmented<VectorGeneratorSpec["kind"]>
        name="Shape kind"
        value={kind}
        options={[
          { value: "star", label: "Star" },
          { value: "spiral", label: "Spiral" },
          { value: "wave", label: "Wave" },
        ]}
        onChange={setKind}
      />
      <div className="grid h-[140px] place-items-center rounded-xl bg-bg2">
        <svg viewBox="0 0 1 1" className="size-[110px]" aria-hidden>
          {kind === "star" ? (
            <path d={previewD} fill={color} />
          ) : (
            <path d={previewD} fill="none" stroke={color} strokeWidth={0.04} strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
      </div>
      {kind === "star" && (
        <>
          <Slider label="Points" value={points} min={3} max={24} step={1} readout={(v) => String(Math.round(v))} onChange={(v) => setPoints(Math.round(v))} />
          <Slider label="Inner radius" value={innerRadius} min={15} max={85} step={1} readout={(v) => `${Math.round(v)}%`} onChange={(v) => setInnerRadius(Math.round(v))} />
        </>
      )}
      {kind === "spiral" && <Slider label="Turns" value={turns} min={1} max={8} step={0.5} readout={(v) => `${v}`} onChange={setTurns} />}
      {kind === "wave" && (
        <>
          <Slider label="Waves" value={cycles} min={1} max={10} step={1} readout={(v) => String(Math.round(v))} onChange={(v) => setCycles(Math.round(v))} />
          <Slider label="Amplitude" value={amplitude} min={10} max={90} step={1} readout={(v) => `${Math.round(v)}%`} onChange={(v) => setAmplitude(Math.round(v))} />
        </>
      )}
      <Row label="Colour">
        <ColorField name="Shape" value={color} onChange={setColor} />
      </Row>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={add}>Add shape</Button>
      </div>
    </Dialog>
  );
}

/** Rounds corners on the selected polygon or path shapes into smooth Beziers. */
export function RoundCornersDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <RoundCornersForm onClose={onClose} core={core} /> : null;
}

function RoundCornersForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [radius, setRadius] = useState(16);
  const plan = planRoundCorners(core.doc, core.getState().selection, core.mode, radius);
  const error = plan.ok ? null : plan.reason;

  const applyRound = () => {
    if (runPlan(core, planRoundCorners(core.doc, core.getState().selection, core.mode, radius))) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Round path corners">
      <Slider label="Corner radius" value={radius} min={1} max={120} step={1} readout={(v) => `${Math.round(v)} px`} onChange={(v) => setRadius(Math.round(v))} />
      <p className="text-[12px] text-muted">Converts sharp polygon or path vertices into smooth rounded corners.</p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={Boolean(error)} onClick={applyRound}>
          Round corners
        </Button>
      </div>
    </Dialog>
  );
}

/** Generates an editable vector Code 128B barcode layer. */
export function BarcodeDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <BarcodeForm onClose={onClose} core={core} /> : null;
}

function BarcodeForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [text, setText] = useState("VASH-2026");
  const [color, setColor] = useState("#1D1D1F");
  const clean = text.trim().slice(0, BARCODE_MAX_CHARS);
  const d = clean ? barcodePath(clean) : "";

  const add = () => {
    if (d && insertBarcode(core, clean, color)) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Barcode">
      <label className="flex flex-col gap-1.5 text-[13px] text-muted">
        Code text (Code 128B)
        <input autoFocus className={INPUT} value={text} maxLength={BARCODE_MAX_CHARS} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && d && add()} />
      </label>
      <div className="grid h-[96px] place-items-center rounded-xl bg-white p-3">
        {d ? (
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="h-14 w-56" aria-hidden>
            <path d={d} fill={color} />
          </svg>
        ) : (
          <span className="text-[12px] text-muted">Enter characters to preview</span>
        )}
      </div>
      <Row label="Bar colour">
        <ColorField name="Barcode" value={color} onChange={setColor} />
      </Row>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!d} onClick={add}>
          Add barcode
        </Button>
      </div>
    </Dialog>
  );
}

/** Finds every layer using one font family across the design and swaps it to another font. */
export function ReplaceFontDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <ReplaceFontForm onClose={onClose} core={core} /> : null;
}

function ReplaceFontForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [scope, setScope] = useState<"page" | "all">(core.doc.video ? "all" : "page");
  const used = collectDocFonts(core.doc, scope);
  const [fromFont, setFromFont] = useState<string>(() => used[0] ?? FONT_FAMILIES[0]!);
  const [toFont, setToFont] = useState<string>(() => FONT_FAMILIES.find((f) => f !== (used[0] ?? "")) ?? FONT_FAMILIES[1]!);
  const [message, setMessage] = useState<string | null>(null);
  const plan = planReplaceFont(core.doc, fromFont, toFont, core.mode, scope);

  const applyFont = () => {
    const ok = replaceDocFont(core, fromFont, toFont, scope);
    setMessage(core.getState().notice ?? (ok ? "Font replaced." : null));
  };

  return (
    <Dialog open onClose={onClose} title="Replace font">
      <Row label="Current font">
        <SelectField name="Find font" value={fromFont} onChange={(v) => { setFromFont(v); setMessage(null); }}>
          {(used.length ? used : [...FONT_FAMILIES]).map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </SelectField>
      </Row>
      <Row label="Replace with">
        <SelectField name="Replace with font" searchable value={toFont} onChange={(v) => { setToFont(v); setMessage(null); }}>
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </SelectField>
      </Row>
      {core.doc.video && (
        <Segmented
          name="Scope"
          value={scope}
          options={[
            { value: "page", label: "Current scene" },
            { value: "all", label: "Every scene" },
          ]}
          onChange={(v) => {
            setScope(v);
            setMessage(null);
          }}
        />
      )}
      {(message || !plan.ok) && (
        <p role="status" className="text-[13px] text-muted">
          {message ?? (!plan.ok ? plan.reason : "")}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button disabled={!plan.ok} onClick={applyFont}>
          Replace font
        </Button>
      </div>
    </Dialog>
  );
}

/** Preflight / Design Audit modal scanning contrast, small text, missing alt text, empty frames and off-canvas layers. */
export function AuditDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <AuditBody onClose={onClose} core={core} /> : null;
}

function AuditBody({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [, setTick] = useState(0);
  const issues = auditDesign(core.doc);
  const unusedCount = findUnusedAssets(core.doc).length;
  const preflight = printPreflightSummary(core.doc);
  const contrastPlan = planFixAllContrastIssues(core.doc, core.mode);
  const altPlan = planSuggestMissingAltText(core.doc, core.mode);

  return (
    <Dialog open onClose={onClose} title="Design audit">
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-bg2 px-3 py-2 text-[11px] text-muted">
        <span className="font-medium text-text">{preflight.dimensions}</span>
        <span>· {preflight.layerCount} layers</span>
        <span>· {preflight.fonts.length} font{preflight.fonts.length === 1 ? "" : "s"}</span>
        {preflight.neonCount > 0 && <span>· {preflight.neonCount} neon RGB</span>}
      </div>
      {(contrastPlan.ok || altPlan.ok) && (
        <div className="flex flex-wrap gap-1.5">
          {contrastPlan.ok && (
            <Button variant="secondary" size="sm" onClick={() => { runPlan(core, contrastPlan); setTick((n) => n + 1); }}>
              Fix all contrast
            </Button>
          )}
          {altPlan.ok && (
            <Button variant="secondary" size="sm" onClick={() => { runPlan(core, altPlan); setTick((n) => n + 1); }}>
              Suggest missing alt
            </Button>
          )}
        </div>
      )}
      {issues.length === 0 ? (
        <p className="rounded-xl bg-bg2 p-3 text-[13px] text-muted">
          No accessibility or layout issues found on this page. Contrast, font sizes, bounds and alt text look good.
        </p>
      ) : (
        <ul className="flex max-h-[320px] flex-col gap-2 overflow-y-auto pr-1">
          {issues.map((item) => (
            <li key={item.id} className="flex flex-col gap-1.5 rounded-xl bg-bg2 p-2.5 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-text">{item.title}</span>
                <span className={item.severity === "warn" ? "rounded bg-field px-1.5 py-0.5 text-[10px] font-medium text-text" : "rounded bg-field px-1.5 py-0.5 text-[10px] text-muted"}>
                  {item.severity === "warn" ? "Warning" : "Note"}
                </span>
              </div>
              <p className="text-muted">{item.detail}</p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {item.nodeId && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      core.select([item.nodeId!]);
                      onClose();
                    }}
                  >
                    Select
                  </Button>
                )}
                {item.nodeId && item.fixColor && (
                  <Button
                    size="sm"
                    onClick={() => {
                      core.dispatch({ type: "update", id: item.nodeId!, patch: { color: item.fixColor } });
                      setTick((n) => n + 1);
                    }}
                  >
                    Fix contrast ({item.fixColor})
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {unusedCount > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const plan = planPurgeUnusedAssets(core.doc, core.mode);
              if (plan.ok) {
                runPlan(core, plan);
                setTick((n) => n + 1);
              }
            }}
          >
            Purge {unusedCount} unused asset{unusedCount === 1 ? "" : "s"}
          </Button>
        ) : (
          <span className="text-[11px] text-muted">No unused assets stored</span>
        )}
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}

/** Parses pasted SVG path `d` or `<svg>` markup and inserts an editable vector shape layer. */
export function SvgImportDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <SvgImportForm onClose={onClose} core={core} /> : null;
}

function SvgImportForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [raw, setRaw] = useState("M50 5L90 95L10 95Z");
  const [color, setColor] = useState("#1D1D1F");
  const parsed = parseSvgSnippet(raw);

  const add = () => {
    if (insertSvgPath(core, raw, color)) onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Import SVG path">
      <textarea
        rows={4}
        aria-label="SVG markup or path data"
        placeholder={'Paste d="M..." or <svg>...</svg>'}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        className="w-full rounded-lg bg-field p-2.5 font-mono text-[12px] outline-none focus-visible:outline-2 focus-visible:outline-text"
      />
      <div className="grid h-[110px] place-items-center rounded-xl bg-bg2">
        {parsed ? (
          <svg viewBox="0 0 1 1" className="size-[84px]" aria-hidden>
            <path d={parsed.d} fill={color} />
          </svg>
        ) : (
          <span className="text-[12px] text-muted">Enter valid SVG path commands</span>
        )}
      </div>
      <Row label="Fill colour">
        <ColorField name="SVG fill" value={color} onChange={setColor} />
      </Row>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!parsed} onClick={add}>
          Insert vector
        </Button>
      </div>
    </Dialog>
  );
}

/** Auto-packs weighted words into a clean editable Word Cloud, or substitutes {{token}} placeholders via JSON. */
export function WordAndMergeDialog({ open, mode, onClose, core }: { open: boolean; mode: "wordcloud" | "merge"; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <WordAndMergeForm mode={mode} onClose={onClose} core={core} /> : null;
}

function WordAndMergeForm({ mode, onClose, core }: { mode: "wordcloud" | "merge"; onClose: () => void; core: EditorCore }) {
  const fields = extractMergeFields(core.doc);
  const [words, setWords] = useState("Typography:9, Vector:7, Layout:6, Motion:5, Export:4");
  const [jsonRow, setJsonRow] = useState(() =>
    JSON.stringify(Object.fromEntries(fields.map((f) => [f, `Sample ${f}`])), null, 2),
  );
  const [err, setErr] = useState<string | null>(null);

  const run = () => {
    if (mode === "wordcloud") {
      if (insertWordCloud(core, words)) onClose();
      else setErr("Enter comma-separated words (optionally word:weight).");
      return;
    }
    try {
      const row = JSON.parse(jsonRow) as Record<string, string>;
      if (runPlan(core, planDataMerge(core.doc, row, core.mode))) onClose();
      else setErr("No {{token}} text placeholders matched keys in that JSON object.");
    } catch {
      setErr("Invalid JSON object.");
    }
  };

  return (
    <Dialog open onClose={onClose} title={mode === "wordcloud" ? "Word cloud generator" : "Data merge"}>
      {mode === "wordcloud" ? (
        <textarea
          rows={3}
          aria-label="Words and optional weights"
          value={words}
          onChange={(e) => {
            setWords(e.target.value);
            setErr(null);
          }}
          className="w-full rounded-lg bg-field p-2.5 text-[13px] outline-none focus-visible:outline-2 focus-visible:outline-text"
        />
      ) : (
        <>
          <p className="text-[12px] text-muted">
            {fields.length > 0 ? `Detected placeholders: ${fields.map((f) => `{{${f}}}`).join(", ")}` : "Add {{name}} tokens in text layers first."}
          </p>
          <textarea
            rows={5}
            aria-label="Merge row JSON"
            value={jsonRow}
            onChange={(e) => {
              setJsonRow(e.target.value);
              setErr(null);
            }}
            className="w-full rounded-lg bg-field p-2.5 font-mono text-[12px] outline-none focus-visible:outline-2 focus-visible:outline-text"
          />
        </>
      )}
      {err && <p role="alert" className="text-[12px] text-danger">{err}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={run}>{mode === "wordcloud" ? "Insert word cloud" : "Apply merge"}</Button>
      </div>
    </Dialog>
  );
}

type HubTab = "occasions" | "kits" | "print" | "color" | "dev" | "workflow";

/** Unified Studio Hub organizing Occasion Domains, Starter Kits, Print Prepress, Color Science, Dev Handoff, and Workflow utilities. */
export function StudioHubDialog({ open, onClose, core }: { open: boolean; onClose: () => void; core: EditorCore | null }) {
  return open && core ? <StudioHubForm onClose={onClose} core={core} /> : null;
}

function StudioHubForm({ onClose, core }: { onClose: () => void; core: EditorCore }) {
  const [tab, setTab] = useState<HubTab>("occasions");
  const [themeId, setThemeId] = useState<string>(OCCASION_THEMES[0]!.id);
  const [kitCat, setKitCat] = useState<"All" | "Editorial" | "Product" | "Social" | "Print & Docs">("All");
  const [dpi, setDpi] = useState(300);
  const [pages, setPages] = useState(180);
  const [ean12, setEan12] = useState("590123412345");
  const [accentHex, setAccentHex] = useState("#18181B");
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  void tick;

  const doc = core.doc;
  const dims = computePrintDimensions(doc.artboard.width, doc.artboard.height, dpi);
  const bleedAudit = auditPrintBleedAndInk(doc, dpi, 3);
  const ratio = reduceAspectRatio(doc.artboard.width, doc.artboard.height);
  const ean13 = computeEan13CheckDigit(ean12);
  const spineMm = computeBookSpineMm(pages, 100, "uncoated");
  const pal = generate603010Palette(accentHex, false);
  const layerHealth = findLayerHealthIssues(doc);
  const photoDistort = auditPhotoAspectDistortion(doc);
  const balance = computeVisualBalance(doc);
  const pacing = analyzeTimelinePacing(doc);
  const loudness = estimateAudioLoudnessHealth(doc);

  const copySnippet = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(`Copied ${label}`);
      setTimeout(() => setCopiedMsg(null), 2000);
    } catch {
      setCopiedMsg(`Copy ${label} failed`);
    }
  };

  return (
    <Dialog open onClose={onClose} title="Studio Hub">
      <div role="tablist" aria-label="Studio Hub sections" className="flex flex-wrap gap-1 border-b-[.5px] border-line pb-2">
        {(
          [
            ["occasions", "Occasions (15)"],
            ["kits", "Kits (25)"],
            ["print", "Print & Bleed"],
            ["color", "Color Lab"],
            ["dev", "Dev & Tokens"],
            ["workflow", "Workflow"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-7 rounded-lg px-2.5 text-[12px] font-medium ${tab === id ? "bg-text text-bg" : "bg-field text-muted hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "occasions" && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {OCCASION_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeId(t.id)}
                aria-pressed={themeId === t.id}
                className={`flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium ${themeId === t.id ? "bg-text text-bg" : "bg-field text-muted hover:text-text"}`}
              >
                <span className="size-2.5 rounded-sm border border-black/15" style={{ backgroundColor: t.accent }} />
                {t.name}
              </button>
            ))}
          </div>
          <div className="grid max-h-[40vh] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {OCCASION_DOMAINS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  applyOccasionTemplateToDoc(core, d.id, themeId, true);
                  onClose();
                }}
                className="flex flex-col gap-0.5 rounded-lg bg-field p-2 text-left hover:bg-line"
              >
                <span className="truncate text-[12px] font-semibold text-text">{d.title}</span>
                <span className="truncate text-[11px] text-muted">{d.shortNote}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "kits" && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap gap-1">
            {(["All", "Editorial", "Product", "Social", "Print & Docs"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setKitCat(c)}
                className={`h-6 rounded-md px-2 text-[11px] font-medium ${kitCat === c ? "bg-text text-bg" : "bg-field text-muted hover:text-text"}`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="grid max-h-[42vh] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {STARTER_KITS_300.filter((k) => kitCat === "All" || k.category === kitCat).map((kit) => (
              <button
                key={kit.id}
                type="button"
                onClick={() => {
                  insertStarterKit(core, kit.id);
                  onClose();
                }}
                className="flex flex-col gap-0.5 rounded-lg bg-field p-2 text-left hover:bg-line"
              >
                <span className="truncate text-[12px] font-semibold text-text">{kit.title}</span>
                <span className="truncate text-[11px] text-muted">{kit.summary}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "print" && (
        <div className="flex flex-col gap-3 text-[12px]">
          <Row label="Target DPI">
            <Segmented
              name="Target DPI"
              value={String(dpi)}
              options={[
                { value: "150", label: "150" },
                { value: "300", label: "300" },
                { value: "600", label: "600" },
              ]}
              onChange={(v) => setDpi(Number(v))}
            />
          </Row>
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-field p-2.5">
            <span>Physical size: {dims.widthIn} × {dims.heightIn} in</span>
            <span>Metric: {dims.widthMm} × {dims.heightMm} mm</span>
            <span>Aspect ratio: {ratio}</span>
            <span>Megapixels: {dims.megapixels} MP</span>
            <span>Bleed clearance: {bleedAudit.bleedPx} px (3 mm)</span>
            <span>Max CMYK TAC: {bleedAudit.maxInkTac}%</span>
          </div>
          {bleedAudit.warnings.length > 0 && (
            <p className="rounded-lg bg-bg2 p-2 text-[11px] text-muted">{bleedAudit.warnings.join(" ")}</p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Pages" name="Interior book pages" value={pages} min={12} max={1200} onCommit={setPages} />
            <div className="flex h-8 items-center justify-between rounded-lg bg-field px-2.5">
              <span className="text-muted">Spine</span>
              <span className="font-semibold tabular-nums">{spineMm} mm</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              aria-label="12 digit barcode prefix"
              value={ean12}
              onChange={(e) => setEan12(e.target.value)}
              className="h-8 flex-1 rounded-lg bg-field px-2.5 font-mono text-[12px] outline-none"
            />
            <span className="rounded-lg bg-bg2 px-2.5 py-1.5 font-mono text-[12px]">
              {ean13 ? `EAN-13: ${ean13}` : "Need 12 digits"}
            </span>
          </div>
        </div>
      )}

      {tab === "color" && (
        <div className="flex flex-col gap-3 text-[12px]">
          <Row label="60-30-10 Seed colour">
            <ColorField name="Palette seed" value={accentHex} onChange={setAccentHex} />
          </Row>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                ["60% Primary", pal.primary60],
                ["30% Surface", pal.secondary30],
                ["10% Accent", pal.accent10],
                ["Ink", pal.ink],
              ] as const
            ).map(([lbl, hex]) => (
              <div key={lbl} className="flex flex-col gap-1 rounded-lg bg-field p-2">
                <div className="h-6 rounded" style={{ backgroundColor: hex }} />
                <span className="text-[10px] font-medium">{lbl}</span>
                <span className="font-mono text-[10px] text-muted">{hex}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planConsolidateSimilarColors(core.doc, 10, core.mode)); setTick((n) => n + 1); }}>
              Consolidate similar colours
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planShiftDocTemperature(core.doc, 12, core.mode)); setTick((n) => n + 1); }}>
              Warm +12 deg
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planShiftDocTemperature(core.doc, -12, core.mode)); setTick((n) => n + 1); }}>
              Cool -12 deg
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planFlipLightDarkTheme(core.doc, core.mode)); setTick((n) => n + 1); }}>
              Flip light / dark
            </Button>
          </div>
        </div>
      )}

      {tab === "dev" && (
        <div className="flex flex-col gap-2.5 text-[12px]">
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => void copySnippet(buildTailwindTokensSnippet(doc), "Tailwind v4 tokens")}>
              Copy Tailwind @theme
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void copySnippet(buildDevJsonManifest(doc), "JSON manifest")}>
              Copy JSON manifest
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void copySnippet(buildSvgSpriteSheet(doc), "SVG sprite sheet")}>
              Copy SVG sprite
            </Button>
          </div>
          <pre className="max-h-48 overflow-auto rounded-lg bg-field p-2.5 font-mono text-[11px] text-text">
            {buildTailwindTokensSnippet(doc)}
          </pre>
          {copiedMsg && <p className="text-[11px] font-medium text-text">{copiedMsg}</p>}
        </div>
      )}

      {tab === "workflow" && (
        <div className="flex flex-col gap-2.5 text-[12px]">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-field p-2.5">
            <span>Visual balance: {balance.score}/100</span>
            <span>Slivers (&lt;4px): {layerHealth.microSlivers.length}</span>
            <span>Deep groups (4+): {layerHealth.deepGroups.length}</span>
            <span>Stretched photos: {photoDistort.length}</span>
            {doc.video && <span>Video total: {(pacing.totalMs / 1000).toFixed(1)}s</span>}
            {doc.video && <span>Audio peak sum: {loudness.peakSum}</span>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planAutoNameLayers(core.doc, core.mode)); setTick((n) => n + 1); }}>
              Auto-name layers
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planPruneEmptyAndHidden(core.doc, core.mode)); setTick((n) => n + 1); }}>
              Remove hidden/empty
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planPruneMicroSlivers(core.doc, core.mode)); setTick((n) => n + 1); }}>
              Prune &lt;4px slivers
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { runPlan(core, planEnforceMinFontSize(core.doc, 12, core.mode)); setTick((n) => n + 1); }}>
              Enforce 12px min type
            </Button>
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}

/** Interactive Beginner Handbook answering What every tool is, Why to use it, and How to edit step by step. */
export function BeginnerGuideDialog({
  open,
  onClose,
  onOpenOccasions,
}: {
  open: boolean;
  onClose: () => void;
  onOpenOccasions?: () => void;
}) {
  return open ? <BeginnerGuideBody onClose={onClose} onOpenOccasions={onOpenOccasions} /> : null;
}

function BeginnerGuideBody({
  onClose,
  onOpenOccasions,
}: {
  onClose: () => void;
  onOpenOccasions?: () => void;
}) {
  const [topicId, setTopicId] = useState(BEGINNER_GUIDE_TOPICS[0]!.id);
  const hintsOn = useBeginnerHints();
  const topic = BEGINNER_GUIDE_TOPICS.find((t) => t.id === topicId) ?? BEGINNER_GUIDE_TOPICS[0]!;

  return (
    <Dialog open onClose={onClose} title="Beginner Guide: What, Why & How">
      <div role="tablist" aria-label="Guide topics" className="flex flex-wrap gap-1 border-b-[.5px] border-line pb-2">
        {BEGINNER_GUIDE_TOPICS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={topic.id === t.id}
            onClick={() => setTopicId(t.id)}
            className={`h-7 rounded-lg px-2.5 text-[11px] font-medium ${topic.id === t.id ? "bg-text text-bg" : "bg-field text-muted hover:text-text"}`}
          >
            {t.title.split(" (")[0]}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-xl bg-field p-3.5 text-[13px]">
        <h3 className="text-[14px] font-semibold text-text">{topic.title}</h3>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">What it is</span>
          <p className="leading-relaxed text-text">{topic.what}</p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Why use it</span>
          <p className="leading-relaxed text-text">{topic.why}</p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">How to use it (3 simple steps)</span>
          <ol className="flex flex-col gap-1 text-[12px] text-text">
            {topic.how.map((step, idx) => (
              <li key={idx}>
                {idx + 1}. {step}
              </li>
            ))}
          </ol>
        </div>
        <p className="rounded-lg bg-bg px-2.5 py-2 text-[12px] text-muted">Tip: {topic.tip}</p>
      </div>

      <Row label="Show contextual hints in inspector">
        <Switch label="Show contextual hints in inspector" checked={hintsOn} onChange={setBeginnerHints} />
      </Row>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {onOpenOccasions ? (
          <Button
            size="sm"
            onClick={() => {
              onClose();
              onOpenOccasions();
            }}
          >
            Browse 15 Occasion Templates
          </Button>
        ) : (
          <span />
        )}
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      </div>
    </Dialog>
  );
}
