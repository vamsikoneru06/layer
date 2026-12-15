/**
 * Puts the captions speech model (Whisper) and the WebAssembly runtime that runs it under `public/models/`, so
 * browsers load them from VASH itself rather than a third-party host. Runs before `build`; for development:
 *
 *   corepack pnpm --filter @vash/web models:fetch
 *
 * The model files are pinned to one revision and checked against their SHA-256, so a changed or corrupted
 * download fails the build instead of shipping. Files already in place with the right hash are skipped.
 * The folder is git-ignored (about 91 MB).
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { MODEL_DIR, MODEL_REPO, MODEL_REVISION, ORT_DIR, ORT_VERSION } from "../src/frontend/lib/captions/model";

const WEB = join(import.meta.dirname, "..");
const OUT = join(WEB, "public", "models");

const MODEL_FILES: Record<string, string> = {
  "added_tokens.json": "9715fd2243b6f06a5858b5e32950d2853f73dd5bc201aafcf76f5082a2d8acd1",
  "config.json": "f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b",
  "generation_config.json": "61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0",
  "merges.txt": "2df2990a395e35e8dfbc7511e08c12d56018d8d04691e0133e5d63b21e154dc6",
  "normalizer.json": "bf1c507dc8724ca9cf9903640dacfb69dae2f00edee4f21ceba106a7392f26dd",
  "preprocessor_config.json": "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
  "special_tokens_map.json": "e67ae3a0aaa99abcd9f187138e12db1f65c16a14761c50ef10eef2c174a7a691",
  "tokenizer.json": "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566",
  "tokenizer_config.json": "2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573",
  "vocab.json": "50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a",
  "onnx/encoder_model_quantized.onnx": "2714484ebe1bae7c1646e8eadb768bb9d415cf11763466d21f23039a29c62e6f",
  "onnx/decoder_model_merged_quantized.onnx": "cf9a8d5bcddc0917a0078135b484cedcaf44f28909cd91910abd29dced9171db",
};

const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

async function fetchModel() {
  for (const [file, hash] of Object.entries(MODEL_FILES)) {
    const dest = join(OUT, MODEL_DIR, file);
    if (existsSync(dest) && sha256(dest) === hash) continue;
    const url = `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/${file}`;
    process.stdout.write(`models: downloading ${file}\n`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`models: ${url} answered ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    const got = createHash("sha256").update(bytes).digest("hex");
    if (got !== hash) throw new Error(`models: ${file} has hash ${got}, expected ${hash}`);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(`${dest}.part`, bytes);
    renameSync(`${dest}.part`, dest);
  }
}

/** The WebAssembly build of onnxruntime that transformers.js imports, copied from node_modules. */
function copyRuntime() {
  const transformers = realpathSync(join(WEB, "node_modules", "@huggingface", "transformers"));
  const ort = join(transformers, "..", "..", "onnxruntime-web");
  const version = (JSON.parse(readFileSync(join(ort, "package.json"), "utf8")) as { version: string }).version;
  if (version !== ORT_VERSION) throw new Error(`models: onnxruntime-web is ${version}; update ORT_VERSION in src/frontend/lib/captions/model.ts`);
  mkdirSync(join(OUT, ORT_DIR), { recursive: true });
  for (const file of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
    const dest = join(OUT, ORT_DIR, file);
    const src = join(ort, "dist", file);
    if (!existsSync(dest) || sha256(dest) !== sha256(src)) copyFileSync(src, dest);
  }
}

copyRuntime();
await fetchModel();
process.stdout.write(`models: ready in public/models (${MODEL_DIR}, ${ORT_DIR})\n`);
