import { describe, expect, it } from "vitest";
import { parseRecoveryLink } from "./recovery-link";

const path = "/v/cafe-lumi/restore";
const token = `${"a".repeat(32)}.1.${"b".repeat(43)}`;

describe("Wallet recovery links", () => {
  it("passes only canonical live fragments to the venue recovery service", () => {
    expect(parseRecoveryLink(path, "#token=" + token)).toEqual({ kind: "live", token });
    expect(parseRecoveryLink("/v/cafe/restore", "#token=" + token)).toEqual({
      kind: "live",
      token,
    });
    for (const hash of [
      "#token=broken",
      "#token=" + token + "%0A",
      "#token=" + token + "&token=" + token,
      "",
    ]) {
      expect(parseRecoveryLink(path, hash)).toBeNull();
    }
  });

  it("only reads tokens on a venue's restore page", () => {
    expect(parseRecoveryLink("/v/cafe/card", "#token=" + token)).toBeNull();
    expect(parseRecoveryLink("/v/-/restore", "#token=" + token)).toBeNull();
  });
});
