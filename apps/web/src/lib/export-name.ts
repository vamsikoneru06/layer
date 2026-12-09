/** "Riya's Birthday!" at 2× → "riyas-birthday@2x.png"; an empty slug falls back to "design". */
export function exportFileName(title: string, scale: number, extension: "png" | "jpg" | "pdf" = "png"): string {
  const slug =
    title
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/, "") || "design";
  return `${slug}${scale > 1 ? `@${scale}x` : ""}.${extension}`;
}

/** 512 → "1 KB", 1_450_000 → "1.4 MB": the size of the file the user just saved. */
export function fileSizeLabel(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
