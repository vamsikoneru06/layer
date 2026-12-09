"use client";

import type { ShapeSpec } from "@vash/engine";
import type { ReactNode } from "react";
import { MARK_PIECES, PAPER_PIECES, TEXTURE_PIECES, type CollagePiece } from "@/frontend/lib/collage-catalog";
import { GeometryPreview } from "./geometry-preview";

const TILE = "flex flex-col items-center gap-2 rounded-xl bg-field p-3 text-[12px] text-muted hover:bg-line hover:text-text";

/** A small drawing of each texture for its tile (48 by 48, like the shape previews). Fixed marks, no randomness. */
function TexturePreview({ id }: { id: string }) {
  const box = { x: 6, y: 6, width: 36, height: 36 };
  const frame = <rect {...box} rx={4} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.4} />;
  if (id === "texture-halftone") {
    const dots = Array.from({ length: 36 }, (_, i) => ({ cx: 9 + (i % 6) * 6 + (Math.floor(i / 6) % 2 ? 3 : 0), cy: 9 + Math.floor(i / 6) * 6, r: 0.6 + ((i * 7) % 5) * 0.35 }));
    return <>{frame}{dots.filter((d) => d.cx < 42).map((d, i) => <circle key={i} {...d} fill="currentColor" />)}</>;
  }
  if (id === "texture-scanlines") {
    return <>{frame}{Array.from({ length: 9 }, (_, i) => <rect key={i} x={6} y={8 + i * 4} width={36} height={1.4} fill="currentColor" opacity={0.7} />)}</>;
  }
  if (id === "texture-paper") {
    const fibres = ["M10 14q6 -3 12 1", "M24 30q5 4 12 0", "M12 34q4 -5 9 -6", "M28 12q4 3 6 9", "M18 22q5 2 9 -2"];
    return <>{frame}{fibres.map((d) => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={0.9} opacity={0.7} />)}</>;
  }
  if (id === "colour-wash") return <rect {...box} rx={4} fill="currentColor" opacity={0.3} />;
  const specks = Array.from({ length: 60 }, (_, i) => ({ x: 7 + ((i * 37) % 34), y: 7 + ((i * 53) % 34) }));
  return <>{frame}{specks.map((s, i) => <rect key={i} x={s.x} y={s.y} width={1.2} height={1.2} fill="currentColor" opacity={0.75} />)}</>;
}

function PieceTile({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={TILE}>
      <svg aria-hidden viewBox="0 0 48 48" className="size-12 text-text">
        {children}
      </svg>
      {label}
    </button>
  );
}

function Pieces({ title, pieces, add, texture }: { title: string; pieces: readonly CollagePiece[]; add: (spec: ShapeSpec) => void; texture?: boolean }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[12px] font-medium text-muted">{title}</h3>
      <div className="grid grid-cols-2 gap-2">
        {pieces.map(({ id, spec }) => (
          <PieceTile key={id} label={spec.name} onClick={() => add(spec)}>
            {texture ? <TexturePreview id={id} /> : <GeometryPreview geometry={spec.geometry} width={spec.width} height={spec.height} filled={spec.fill !== null} />}
          </PieceTile>
        ))}
      </div>
    </section>
  );
}

/** The Collage panel: tape and paper, pen marks and stamps, and full-page print textures. */
export function CollagePanel({ add }: { add: (spec: ShapeSpec) => void }) {
  return (
    <>
      <Pieces title="Tape and paper" pieces={PAPER_PIECES} add={add} />
      <Pieces title="Pen marks and stamps" pieces={MARK_PIECES} add={add} />
      <Pieces title="Textures" pieces={TEXTURE_PIECES} add={add} texture />
      <p className="text-[12px] leading-snug text-muted">Textures cover the page and multiply into the layers below. Lower their opacity to soften them.</p>
    </>
  );
}
