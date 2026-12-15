/// <reference lib="webworker" />
/**
 * Runs Whisper (speech recognition) off the main thread, entirely in the browser: the audio never leaves the
 * device. The model and the WebAssembly runtime load from VASH's own `/models/` (see model.ts); nothing is
 * fetched from anywhere else. Messages are typed in transcribe.ts.
 */
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { MODEL_DIR, ORT_DIR } from "./model";

const origin = self.location.origin;
env.allowRemoteModels = false;
env.allowLocalModels = true;
// A path, not a full URL: given a URL, transformers.js's file check skips local models and reports
// preprocessor_config.json missing, and the pipeline then has no audio processor.
env.localModelPath = "/models/";
const wasm = env.backends.onnx.wasm!;
wasm.wasmPaths = { mjs: `${origin}/models/${ORT_DIR}/ort-wasm-simd-threaded.mjs`, wasm: `${origin}/models/${ORT_DIR}/ort-wasm-simd-threaded.wasm` };
// Threads need cross-origin isolation, which VASH doesn't turn on; one thread works everywhere.
wasm.numThreads = 1;

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  const files = new Map<string, { loaded: number; total: number }>();
  loading ??= pipeline("automatic-speech-recognition", MODEL_DIR, {
    device: "wasm",
    dtype: { encoder_model: "q8", decoder_model_merged: "q8" },
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status !== "progress" || !p.file) return;
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      self.postMessage({ type: "download", loaded, total });
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
  loading.catch(() => (loading = null));
  return loading;
}

type Chunk = { text: string; timestamp: [number, number | null] };

self.onmessage = async (e: MessageEvent<{ type: "load" } | { type: "transcribe"; id: number; audio: Float32Array; language: string | null }>) => {
  const msg = e.data;
  try {
    const asr = await load();
    if (msg.type === "load") {
      self.postMessage({ type: "ready" });
      return;
    }
    const out = (await asr(msg.audio, {
      return_timestamps: "word",
      task: "transcribe",
      ...(msg.language ? { language: msg.language } : {}),
    })) as { text: string; chunks?: Chunk[] };
    const words = (out.chunks ?? []).map((c) => ({
      text: c.text,
      startMs: Math.round(c.timestamp[0] * 1000),
      endMs: Math.round((c.timestamp[1] ?? c.timestamp[0] + 0.3) * 1000),
    }));
    self.postMessage({ type: "words", id: msg.id, words });
  } catch (err) {
    self.postMessage({ type: "error", id: msg.type === "transcribe" ? msg.id : -1, message: err instanceof Error ? err.message : String(err) });
  }
};
