"use client";

import dynamic from "next/dynamic";
import { useState, type ComponentType } from "react";
import { Dialog } from "@/frontend/components/ui/dialog";

const FAILED = "Couldn’t load this part of the editor. Check your connection, save your design and refresh the page.";

/** A panel whose code is fetched the first time it's shown. A failed fetch says so in its place; the editor carries on. */
export function lazyPanel<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  return dynamic<P>(() => load().catch(() => PanelFailed as ComponentType<P>), {
    ssr: false,
    loading: () => <div aria-hidden className="h-24 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-xl bg-field" />,
  });
}

function PanelFailed() {
  return (
    <p role="alert" className="text-sm text-muted">
      {FAILED}
    </p>
  );
}

type DialogProps = { open: boolean; onClose: () => void };

/** A dialog whose code is fetched the first time it opens. It stays mounted after that, so it closes and reopens as before. */
export function lazyDialog<P extends DialogProps>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  const Loaded = dynamic<P>(() => load().catch(() => DialogFailed as ComponentType<P>), { ssr: false });
  return function LazyDialog(props: P) {
    const [used, setUsed] = useState(props.open);
    if (props.open && !used) setUsed(true);
    return used ? <Loaded {...props} /> : null;
  };
}

function DialogFailed({ open, onClose }: DialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Couldn’t open this">
      <p className="text-sm text-muted">{FAILED}</p>
    </Dialog>
  );
}
