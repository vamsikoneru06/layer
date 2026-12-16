"use client";

import {
  collectDocColors,
  findText,
  generateBlobPath,
  insertBlob,
  insertQr,
  offsetPathBlocker,
  planOffsetPath,
  planRepeat,
  planReplaceColor,
  QR_MAX_BYTES,
  REPEAT_MAX,
  repeatSelection,
  replaceDocColor,
  replaceText,
  runPlan,
  type EditorCore,
  type RepeatSpec,
} from "@vash/engine";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { ColorField, NumberField, Row, Segmented, Slider, Switch } from "./fields";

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
  const [text, setText] = useState("https://");
  const bytes = new TextEncoder().encode(text.trim()).length;
  const tooLong = bytes > QR_MAX_BYTES;
  const add = () => {
    if (insertQr(core, text)) onClose();
  };
  return (
    <Dialog open onClose={onClose} title="QR code">
      <label className="flex flex-col gap-1.5 text-[13px] text-muted">
        Link or text
        <input autoFocus className={INPUT} value={text} maxLength={QR_MAX_BYTES * 2} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !tooLong && add()} />
      </label>
      <p className={tooLong ? "text-[13px] text-danger" : "text-[12px] text-muted"} role={tooLong ? "alert" : undefined}>
        {tooLong ? `Too long: a QR code holds up to ${QR_MAX_BYTES} characters.` : "The code is a shape, so you can recolour and resize it. Keep good contrast so phones can read it, and test it before you print."}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={tooLong || text.trim().length === 0} onClick={add}>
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
