export type ExportFormat = "png" | "jpg" | "webp" | "pdf" | "svg" | "zip";

const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "") || "design";

/** "Riya's Birthday!" at 2× → "riyas-birthday@2x.png"; an empty slug falls back to "design". */
export function exportFileName(title: string, scale: number, format: ExportFormat = "png"): string {
  // An SVG has no pixel size, so its name carries no scale.
  return `${slug(title)}${scale > 1 && format !== "svg" ? `@${scale}x` : ""}.${format}`;
}

/** "Riya's Reel" as MP4 → "riyas-reel.mp4". */
export const exportVideoName = (title: string, ext: string): string => `${slug(title)}.${ext}`;
