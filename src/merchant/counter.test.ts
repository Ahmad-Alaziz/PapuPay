import { expect, test } from "vitest";
import { counterPath, createScanGate, normalizeCardCode, shortCodePattern } from "./counter";

test("the same QR must actually leave the scanner, while another guest can scan instantly", () => {
  const gate = createScanGate();
  const a = "pp_" + "a".repeat(24);
  const b = "pp_" + "b".repeat(24);
  expect(gate("https://papupay.com/go/sweeto/table", 1)).toBe("wrong");
  expect(gate(a, 2)).toBe("read");
  expect(gate(a, 10000)).toBe("held");
  gate(undefined, 10100);
  expect(gate(a, 10200)).toBe("held");
  expect(gate(b, 10300)).toBe("read");
  gate(undefined, 10400);
  gate(undefined, 11200);
  expect(gate(b, 11300)).toBe("read");
});

test("manual card codes allow spaces, lowercase and hyphens, but not ambiguous characters", () => {
  expect(normalizeCardCode("7kq2 - mx9p")).toBe("7KQ2MX9P");
  expect(shortCodePattern.test("7KQ2MX9P")).toBe(true);
  for (const code of ["7KQ2MX9", "7KQ2MX9I", "7KQ2MX90", "7KQ2MX9O"])
    expect(shortCodePattern.test(code)).toBe(false);
});

test("only counter deep links are allowed after authentication", () => {
  expect(counterPath("/dashboard/cafe-1/main/counter")).toBe("/dashboard/cafe-1/main/counter");
  for (const target of [
    null,
    "//outside.org",
    "/dashboard/a/../counter",
    "/dashboard/a/b/counter?x=1",
    "/dashboard/a/b/team",
    "https://outside.org/dashboard/a/b/counter",
  ])
    expect(counterPath(target)).toBeNull();
});
