import { readFile } from "node:fs/promises";
import path from "node:path";

/** Bundled font files read from disk: the bytes the server fetches from /fonts in production. */
export const fontsFromDisk = async (file: string) => new Uint8Array(await readFile(path.join(process.cwd(), "public/fonts", file)));
