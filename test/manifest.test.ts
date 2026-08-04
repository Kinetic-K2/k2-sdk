import { describe, expect, it } from "vitest";
import { validateK2Manifest } from "../src/manifest.js";
import { MAINNET } from "../src/networks/mainnet.js";

describe("manifest validation", () => {
  it("accepts the embedded mainnet manifest", () => {
    expect(validateK2Manifest(MAINNET)).toEqual(MAINNET);
  });

  it("rejects a reserve with a missing field", () => {
    const malformed = JSON.parse(JSON.stringify(MAINNET)) as Record<string, unknown>;
    const reserves = malformed.reserves as Array<Record<string, unknown>>;
    delete reserves[0]?.aToken;
    expect(() => validateK2Manifest(malformed)).toThrow(/aToken/);
  });
});
