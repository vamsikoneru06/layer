export * from "./types";
export { BLEND_MODES, CATEGORIES, CHART_KINDS, PATTERN_KINDS, CATEGORY_GROUPS, categoryLabel, CURRENT_SCHEMA_VERSION, FONT_FAMILIES, FORMAT_KEYS, FORMATS, isVideoFormat, KEYFRAME_EASES, LIMITS, SELECTIVE_RANGES, TEXTURE_KINDS, VIDEO_FORMATS } from "./constants";
export { validatePathData } from "./path";
export { validateDoc, type ValidateOptions } from "./validate";
export { migrateDoc, MIGRATIONS, V1_CATEGORIES, type Migration, type MigrateResult } from "./migrate";
export { createEmptyDoc, defaultCaptionStyle, defaultFilters, defaultLayerFx, emptyScene, type EmptyDocOptions } from "./factory";
export { lintTemplate, referencedAssetIds, replaceAssetIds, scanForPii, scrubForPublish, type PiiFinding } from "./template";

import { migrateDoc } from "./migrate";
import { validateDoc, type ValidateOptions } from "./validate";
import type { ValidationResult } from "./types";

/** Migrate to the current schema version, then validate. The single entry point for untrusted documents. */
export function parseDoc(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const migrated = migrateDoc(input);
  if (!migrated.ok) return { ok: false, issues: [{ path: "schemaVersion", message: migrated.error }] };
  return validateDoc(migrated.doc, options);
}
