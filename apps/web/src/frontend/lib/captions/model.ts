/**
 * Where the speech model and its runtime are served from. Both are self-hosted under `/models/` (no third-party
 * host, see AGENTS.md); `scripts/fetch-models.ts` puts them there on `build` and `models:fetch`. The folder
 * names carry the version, so the files can be cached for good.
 */

/** Whisper base (multilingual, word timings), quantised to 8 bits: about 77 MB, downloaded once per browser (about 95 MB with the runtime). */
export const MODEL_REPO = "onnx-community/whisper-base_timestamped";
export const MODEL_REVISION = "608c49e61301901684bc36cac8f74b95ff6b5a8e";
export const MODEL_DIR = `whisper-base-${MODEL_REVISION.slice(0, 7)}`;

/** The onnxruntime-web build that @huggingface/transformers 4.3.2 runs on. */
export const ORT_VERSION = "1.31.0-dev.20260914-8d85527a0";
export const ORT_DIR = `ort-${ORT_VERSION}`;

/** Roughly what a first run downloads, for the panel to say before it starts. */
export const DOWNLOAD_MB = 95;
