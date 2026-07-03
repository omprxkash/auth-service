import { describe, it, expect } from "vitest";
import { createCodeVerifier, deriveCodeChallengeS256, verifyPkceS256 } from "./pkce.js";

describe("PKCE S256", () => {
  it("known vector from RFC 7636 appendix B", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const expected = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
    expect(deriveCodeChallengeS256(verifier)).toBe(expected);
  });

  it("verifier produced by createCodeVerifier roundtrips", () => {
    const v = createCodeVerifier();
    const c = deriveCodeChallengeS256(v);
    expect(verifyPkceS256(v, c)).toBe(true);
    expect(verifyPkceS256(v + "x", c)).toBe(false);
  });
});
