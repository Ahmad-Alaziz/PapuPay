import { test, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { QRCode } from "@/guest/QRCode";
import { GET as reader } from "@/app/dashboard/scanner/zxing_reader.wasm/route";
import { GET as manifest } from "@/app/dashboard/scanner/manifest.webmanifest/route";
import { createScanGate } from "./counter";

test("the actual guest SVG scans back to the original membership, and the fallback reader loads", async () => {
  const code = "pp_0A-b01234Kq_ABCDefyx8258";
  const svg = renderToStaticMarkup(<QRCode value={code} label="member" />);
  const image = await sharp(Buffer.from(svg)).png().toBuffer();
  const response = await reader();
  expect(response.headers.get("content-type")).toBe("application/wasm");
  prepareZXingModule({ overrides: { wasmBinary: await response.arrayBuffer() } });
  const [result] = await readBarcodes(new Uint8Array(image), { formats: ["QRCode"] });
  expect(result?.text).toBe(code);
  expect(createScanGate()(result?.text, 0)).toEqual("read");
});

test("install shortcuts open the exact scanner and refuse off-site addresses", async () => {
  const make = (path: string) =>
    manifest(
      new Request(
        "https://papupay.com/dashboard/scanner/manifest.webmanifest?start=" +
          encodeURIComponent(path),
      ),
    );
  const start = "/dashboard/cafe/main/counter";
  expect(await make(start).json()).toMatchObject({
    start_url: start,
    scope: "/dashboard/",
    id: start,
    display: "standalone",
  });
  expect(make("//external.site").status).toBe(400);
});
