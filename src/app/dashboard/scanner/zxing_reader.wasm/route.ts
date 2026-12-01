import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The QR reader's WebAssembly, for browsers without a built-in QR detector
// (Safari). Served from our own domain instead of the package's default CDN.
// The Counter asks for it with ?v=<version>, so it can be cached for good.
export const GET = async () => {
  const file = join(
    process.cwd(),
    "node_modules",
    "zxing-wasm",
    "dist",
    "reader",
    "zxing_reader.wasm",
  );
  const bytes = await readFile(/* turbopackIgnore: true */ file);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/wasm",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
};
