"use client";

import { Download, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/frontend/components/ui/button";
import { getClickEffect, setClickEffect, type ClickEffect } from "@/frontend/lib/click-effect";
import { cn } from "@/frontend/lib/utils";

const VARIANTS = ["primary", "secondary", "danger"] as const;
const SIZES = ["sm", "md", "lg"] as const;
const EFFECTS: ClickEffect[] = ["ripples", "flowers", "none"];

function Row({ bg }: { bg: "bg-bg" | "bg-bg2" }) {
  return (
    <div className={cn("flex flex-col gap-5 rounded-2xl p-6", bg)}>
      {VARIANTS.map((v) => (
        <div key={v} className="flex flex-wrap items-center gap-4">
          {SIZES.map((s) => (
            <Button key={s} variant={v} size={s} icon={v === "danger" ? <Trash2 className="size-4" /> : undefined}>
              {v === "danger" ? "Delete" : v === "primary" ? "Export" : "Upload photos"}
            </Button>
          ))}
          <Button variant={v} disabled>
            Disabled
          </Button>
          <Button variant={v} loading>
            Saving…
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-4">
        <ButtonLink href="/dev/buttons" variant="primary" icon={<Plus className="size-4" />}>
          New design
        </ButtonLink>
        <ButtonLink href="/dev/buttons" variant="secondary" icon={<Download className="size-4" />}>
          Download
        </ButtonLink>
      </div>
    </div>
  );
}

export function ButtonsLab() {
  const [effect, setEffect] = useState<ClickEffect>(() => (typeof document === "undefined" ? "ripples" : getClickEffect()));
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Buttons</h1>
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted">Click effect</span>
        {EFFECTS.map((e) => (
          <label key={e} className="flex items-center gap-1.5">
            <input
              type="radio"
              name="effect"
              checked={effect === e}
              onChange={() => {
                setClickEffect(e);
                setEffect(e);
              }}
            />
            {e}
          </label>
        ))}
      </div>
      <Row bg="bg-bg" />
      <Row bg="bg-bg2" />
      {/* Something busy behind the glass, to see it bend (Chromium) and stay readable. */}
      <div className="relative overflow-hidden rounded-2xl p-6 [background:repeating-linear-gradient(115deg,var(--text)_0_2px,transparent_2px_14px)]">
        <p aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-[96px] font-bold leading-none tracking-[-0.04em] text-text">
          VASH
        </p>
        <div className="relative flex flex-wrap items-center gap-4">
          {VARIANTS.map((v) => (
            <Button key={v} variant={v} size="lg">
              {v === "danger" ? "Delete" : v === "primary" ? "Export" : "Upload photos"}
            </Button>
          ))}
        </div>
      </div>
    </main>
  );
}
