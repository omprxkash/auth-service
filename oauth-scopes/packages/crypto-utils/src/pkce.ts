import { createHash, randomBytes } from "node:crypto";
import { base64url } from "./random.js";

export function createCodeVerifier(byteLength = 32): string {
  return base64url(randomBytes(byteLength));
}

export function deriveCodeChallengeS256(verifier: string): string {
  return base64url(createHash("sha256").update(verifier).digest());
}

export function verifyPkceS256(verifier: string, challenge: string): boolean {
  const expected = deriveCodeChallengeS256(verifier);
  return timingSafeEqualString(expected, challenge);
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
