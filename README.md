# validateIban

An IBAN validator. Zero runtime dependencies, no API keys, no network calls. Checks ISO 13616 structure against the published registry for 89 countries, then the ISO 7064 mod-97-10 check digits.

```bash
npm install @kinu01/validate-iban
```

```js
import { validateIban } from '@kinu01/validate-iban'

validateIban('GB29 NWBK 6016 1331 9268 19')
// { valid: true, countryCode: 'GB', checkDigits: '29',
//   bban: 'NWBK60161331926819', formatted: 'GB29 NWBK 6016 1331 9268 19' }

validateIban('GB29NWBK60161331926818')
// { valid: false, reason: 'invalid_checksum', message: '...' }
```

`validateIban` is a pure function with no platform APIs, so it runs unchanged under Node, in a Cloudflare Workers isolate, and in the browser.

## TypeScript and CommonJS

Types ship with the package (generated from the JSDoc, so they cannot drift from the code). The result is a discriminated union, so narrowing on `valid` works, and `reason` is a union of the `REASONS` values, so a `switch` on it is exhaustive:

```ts
import { validateIban, REASONS, type IbanResult, type Reason } from '@kinu01/validate-iban'

const result: IbanResult = validateIban(input)
if (result.valid) {
  result.formatted            // string
} else {
  const why: Reason = result.reason
  if (why === REASONS.INVALID_CHECKSUM) { /* ... */ }
}
```

CommonJS projects can `require()` it; they get a compiled copy under `dist/cjs` with its own types. ESM projects get the source files directly.

```js
const { validateIban } = require('@kinu01/validate-iban')
```

The repository also ships the Workers HTTP wrapper it was written for, deployed as a function on [func.live](https://www.func.live/functions/validateIban):

```bash
curl -X POST https://validate-iban.<subdomain>.workers.dev \
  -H "Content-Type: application/json" \
  -d '{"input":"GB29 NWBK 6016 1331 9268 19"}'
```

```json
{
  "output": {
    "valid": true,
    "countryCode": "GB",
    "checkDigits": "29",
    "bban": "NWBK60161331926819",
    "formatted": "GB29 NWBK 6016 1331 9268 19"
  }
}
```

Input is forgiving about presentation. Spaces, tabs, mixed case, and the non-breaking spaces you get from copying out of a PDF invoice are all normalised away. It is not forgiving about content: see the note on Unicode below.

## What it checks

Checks run cheapest first and stop at the first failure, so the reason code names the earliest thing that is wrong:

1. **Type** the input is a string.
2. **Emptiness** something was actually supplied.
3. **Characters** only letters and digits survive normalisation.
4. **Absolute length** no IBAN is longer than 33 characters (Russia). This bound is derived from the registry, not hardcoded.
5. **Country** the first two characters name a country with a registered IBAN scheme.
6. **Country length** the IBAN is exactly the length that country defines, from 15 (Norway) to 33 (Russia).
7. **Check digit range** the check digits are two digits in 02 to 98.
8. **Structure** the account number matches that country's published format, so letters and digits sit in the right positions.
9. **Checksum** ISO 7064 mod-97-10, which is what catches the mistyped or transposed character.

## What `valid: true` does not mean

It means the string is well formed for its country and internally consistent. It does not mean the account exists, that it is open, or that it belongs to whoever you are about to pay. No offline check can tell you any of that: only the bank or the payment rail knows. Treat this as the filter that catches typos before they cost you a failed-transfer fee, not as proof of anything about the account.

## Responses

A well-formed request always returns 200, whether or not the IBAN is valid. An IBAN that fails the checks is a successful call whose answer is no:

```json
{
  "output": {
    "valid": false,
    "reason": "invalid_checksum",
    "message": "The check digits do not match the account number. This is usually a mistyped or transposed character."
  }
}
```

`valid` is always present and always first, so `output.valid` works on its own if a boolean is all you want.

| `reason` | Meaning | Example input |
| --- | --- | --- |
| `invalid_type` | Input was not a string | `42` |
| `empty_input` | Nothing was supplied | `""` |
| `invalid_characters` | Something other than letters and digits | `GB29-NWBK-6016-1331-9268-19` |
| `invalid_length` | Too long for any IBAN, or wrong for that country | `GB29NWBK6016133192681` |
| `invalid_country` | That country has no registered IBAN scheme | `US12345678901234567890` |
| `invalid_check_digits` | Not two digits, or one of 00, 01, 99 | `GB00NWBK60161331926819` |
| `invalid_bban_structure` | Right length, wrong shape for that country | `GB16111160161331926819` |
| `invalid_checksum` | Structurally fine, check digits disagree | `GB29NWBK60161331926818` |

A request that never carried a validatable input is a different class of problem, so it returns 400 with `error` outside the `output` envelope rather than pretending the function ran:

```json
{ "error": "Request body is missing the \"input\" key, for example {\"input\": \"GB29 NWBK 6016 1331 9268 19\"}." }
```

Bodies over 10 KB get a 413. `GET` returns the func.live docs object, `HEAD` returns its headers, `OPTIONS` answers the CORS preflight, anything else returns 405 with an `Allow` header.

## Layout

```
src/
  registry/
    countries.js   ISO 13616 data. Data only: no logic, no imports.
    notation.js    Parser for the registry's `4!a6!n8!n` structure notation.
    index.js       Assembly: compiles patterns, exposes a safe lookup.
  checksum.js      ISO 7064 mod-97-10, a separate standard so a separate module.
  iban.js          The validation pipeline. Pure, no platform APIs.
  docs.js          The func.live documentation object.
  http/
    body.js        Byte-capped body reading and envelope unwrapping.
    responses.js   Status codes, headers, response shape.
  worker.js        Routing only.
```

`iban.js` and everything below it are plain ES modules with no platform APIs, so they run identically under Node and in a Workers isolate. That is what lets the HTTP layer stay thin and the tests run without wrangler.

## Design notes

### The mod-97 overflow trap

The specified procedure is: move the first four characters to the end, replace each letter with two digits (A=10 through Z=35), read the result as an integer, and require `n mod 97 === 1`.

Taken literally, that integer is enormous. `GB29NWBK60161331926819` expands to `2332112060161331926819161129`, which is 28 digits. `Number.MAX_SAFE_INTEGER` has 16. Malta's 31-character IBAN expands to 45 digits.

The obvious implementation is therefore wrong, and wrong in the worst way:

```js
Number('2332112060161331926819161129') % 97   // 5
```

The answer is 1. Nothing throws. A validator written that way silently rejects every valid IBAN on earth while looking entirely reasonable in review.

`src/checksum.js` folds the remainder as it reads, using `(a * 10^k + b) mod 97 === ((a mod 97) * 10^k + b) mod 97`, so the full expansion is never built. The running remainder stays below 97 and the largest intermediate value is `96 * 100 + 35`, comfortably inside safe-integer range. O(n) time, constant space, no allocation.

`BigInt` would also be correct and is one line. The test suite keeps a BigInt reference implementation and asserts the two agree across every registry example, 20,000 deterministic random inputs, and an exhaustive sweep of short strings, so the compact version is checked against the obvious one rather than trusted.

### Why 00, 01 and 99 are rejected before the checksum runs

Check digits are generated as `98 - remainder`, so only 02 through 98 can ever occur. That looks like trivia until you notice 99 is congruent to 2 modulo 97:

```
mod97('GB02NWBK60161331926626')  // 1, correct check digits
mod97('GB99NWBK60161331926626')  // 1, also passes
```

A validator that only runs the checksum accepts the second one, which no bank could have issued. The range is enforced as its own rule for that reason, and the test suite pins both halves of the pair.

### Uppercasing is ASCII-only, on purpose

`String.prototype.toUpperCase()` applies full Unicode case mapping, and several non-ASCII characters map into `A-Z`, some of them expanding one character into two:

```js
'ﬁ'.toUpperCase()   // 'FI'
'ß'.toUpperCase()   // 'SS'
'ı'.toUpperCase()   // 'I'
```

Since the character check runs after normalisation, a Unicode-aware uppercase would launder those into a clean-looking IBAN and report it valid. `ﬁ2112345600000785` would pass as a Finnish IBAN. The ligatures also change the length, so a 30-character string could be accepted as a 31-character IBAN. The caller would then store the original input, which no payment rail can parse.

So normalisation strips whitespace and uppercases `a-z` and nothing else. Everything outside `A-Z0-9` is rejected. Folding lookalikes is guessing at intent, and guessing wrong here pays the wrong account. A test sweeps every character in the Basic Multilingual Plane whose uppercase form is ASCII alphanumeric and asserts normalisation leaves each one alone, so this cannot quietly regress.

### The registry is data, not branches

`src/registry/countries.js` holds one entry per country in the published ISO 13616 notation:

```js
GB: { length: 22, bban: '4!a6!n8!n', example: 'GB29NWBK60161331926819' },
NO: { length: 15, bban: '4!n6!n1!n', example: 'NO9386011117947' },
```

`src/registry/notation.js` compiles that notation into an exact anchored regex at module load, and refuses anything it cannot fully consume, so a typo throws on import rather than compiling into a plausible-looking pattern that accepts the wrong account numbers. Eighty-nine countries, no per-country branches anywhere in the validator, and the data file stays diffable against the source document.

Every entry carries its own test vector, and `test/registry.test.js` enforces that each example matches its own compiled pattern and passes the checksum, that each declared length equals the length its notation implies, and that no two countries share an example.

Two categories are deliberately absent, both tested for:

- **French overseas territories** (Guadeloupe, Martinique, Reunion and nine others). They hold their own ISO 3166 codes, so they look like they belong. The registry issues their IBANs under the `FR` prefix, which means `GP…` or `RE…` is not an IBAN any bank can produce and must not validate.
- **National schemes outside the ISO registry** (Algeria, Angola, Cape Verde, Iran, Mozambique). Locally called IBANs, but with no registered structure there is nothing to validate against, so a yes would be meaningless.

### Lookup by user-controlled key

The country code comes from the caller and is used as an object key. On an ordinary object, `registry['__proto__']` returns `Object.prototype`, which is truthy, so a miss can read as a hit. The character and length checks happen to reject those inputs first, but relying on check order for memory safety means a future reorder silently reopens the hole, so `src/registry/index.js` uses a null-prototype map instead. The class of bug is removed rather than one instance of it guarded.

### The body cap counts bytes, and does not buffer first

`request.text()` reads the whole body into the isolate before returning, so a size check afterwards has already paid the cost it was meant to prevent. A chunked request carries no `Content-Length`, so the header check alone is not a defence either: a caller who omits the header can hand a 128 MB isolate a body far larger than that for the price of one upload.

`src/http/body.js` reads through the stream and cancels as soon as the cap is passed, so the cost stays proportional to the limit. The cap counts bytes rather than JavaScript string length, which differ by up to a factor of four for non-ASCII input.

### Why not `ibantools`

mod-97-10 is a published, frozen checksum specification about six lines long. Taking a dependency here would import supply-chain and upgrade risk in order to avoid writing the one function this project exists to demonstrate. The registry data is the part that actually changes over time, and that is data, not code.

## Development

```bash
npm test        # 589 tests, no framework, node:test only
npm run dev     # wrangler dev, serves GET and POST locally
npm run deploy  # wrangler deploy
```

`wrangler` is invoked through `npx`, so there is nothing to install first and nothing in `node_modules` at runtime.

Tests mirror the source layout: `checksum.test.js` and `registry.test.js` cover the two standards separately, `iban.test.js` covers the pipeline, and `worker.test.js` drives the HTTP layer through `worker.fetch(new Request(...))`, which works in Node 22 without wrangler.

## Scope, and what was deliberately left out

**No national check digits.** Around seventeen countries layer their own check-digit scheme inside the account number, on top of the ISO one: the Belgian modulo 97, the Spanish two-digit control, the French and Monegasque RIB key, the Italian and San Marinese CIN character, and others. They are not part of ISO 13616 and would need a separate algorithm per country. An IBAN that passes here can still fail its national check.

**No bank or branch code parsing.** The `bban` field is returned so callers can slice it themselves (for a GB IBAN, `bban.slice(0, 4)` is the bank code and `slice(4, 10)` the sort code). Doing it server side means carrying per-country field offsets, which would roughly double the registry for a convenience most callers do not need.

**No existence checking.** Impossible without a bank or a payment rail. See the disclaimer above.

**No homoglyph transliteration.** Fullwidth and lookalike Unicode characters are rejected rather than folded to their ASCII equivalents, for the reason given in the design notes.

## License

MIT. See [LICENSE](LICENSE).
