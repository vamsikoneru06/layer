"use client";

import { useEffect } from "react";
import { wheelToSideways } from "@/frontend/lib/wheel-scroll";

/**
 * Lets a plain mouse wheel scroll any strip marked `data-scroll-x` sideways (see wheel-scroll.ts). One listener on
 * the document serves every strip, including ones that mount later.
 */
export function useWheelScrollStrips(): void {
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || !(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>("[data-scroll-x]");
      if (!el) return;
      const dx = wheelToSideways(el, e.deltaX, e.deltaY);
      if (dx === 0) return;
      e.preventDefault();
      el.scrollBy({ left: dx, behavior: "auto" });
    };
    document.addEventListener("wheel", onWheel, { passive: false });
    return () => document.removeEventListener("wheel", onWheel);
  }, []);
}
