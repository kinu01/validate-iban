# Changelog

## 1.0.1 (2026-08-29)

TypeScript types and a CommonJS build. No change to validation behaviour.

- Types for every export, generated from the JSDoc so they cannot drift from the code. `validateIban` now returns the exported `IbanResult` union (`ValidIbanResult | InvalidIbanResult`), and `reason` is the `Reason` union of the `REASONS` values instead of `string`, so a `switch` on it is exhaustive in TypeScript.
- A CommonJS build under `dist/cjs`, so `require('@kinu01/validate-iban')` works in older Node projects and tools that have not moved to ESM. ESM consumers keep getting the source files, unchanged.
- The `exports` map now points `import` and `require` at their own JavaScript and their own `.d.ts`, so both module systems resolve correct types (checked with `arethetypeswrong` in all four resolution modes and `publint`).
- New test that loads the CommonJS build with `require()` and checks it agrees with the ESM source on every registry example.
- `checkJs` is on for the published modules, which surfaced no bugs but added parameter types to `normalize`, `format`, `hasValidChecksum`, `tokenize`, `compilePattern`, and `patternLength`.

## 1.0.0 (2026-08-27)

First release: ISO 13616 structure checks for 89 countries plus ISO 7064 mod-97-10 check digits. ESM only, JSDoc only.
