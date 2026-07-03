/**
 * Runtime polyfills — applied only on browsers that need them.
 *
 * Strategy: feature-detect first so modern browsers (our primary target) pay
 * zero cost. Inline implementations are used here to avoid a hard dependency
 * on core-js. For a production app with a wider browserslist you would swap
 * the inline bodies for: import("core-js/features/array/at") etc., and add
 * core-js to dependencies.
 *
 * Syntax-level transpilation (optional chaining, nullish coalescing, etc.) is
 * handled separately by @vitejs/plugin-legacy in vite.config.ts.
 */
export async function applyPolyfillsIfNeeded(): Promise<void> {
  // Array.prototype.at — available in all our browserslist targets, but we
  // keep this as a worked example of the feature-detect pattern.
  if (typeof (Array.prototype as { at?: unknown }).at !== "function") {
    Array.prototype.at = function at(index: number) {
      const i = Math.trunc(index) || 0;
      return this[i < 0 ? this.length + i : i];
    };
  }

  // structuredClone — available in Node 17+ / Chrome 98+, but absent in
  // some older Safari versions that may still be in our target range.
  if (typeof globalThis.structuredClone !== "function") {
    (globalThis as { structuredClone?: unknown }).structuredClone = <T>(v: T): T =>
      JSON.parse(JSON.stringify(v));
  }

  // Intl.RelativeTimeFormat — graceful degradation for very old browsers.
  if (typeof (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat !== "function") {
    (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat = class {
      format(n: number) {
        return `${n}`;
      }
    };
  }
}
