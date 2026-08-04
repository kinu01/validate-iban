/**
 * Assembles the registry: raw data plus compiled patterns, exposed through a
 * lookup that cannot be tricked.
 *
 * Compilation happens once at module load. Ninety regexes cost microseconds and
 * are immaterial to a Workers isolate's startup, and doing it eagerly means a
 * malformed entry throws on import rather than on the one request that happens
 * to use that country.
 */

import { countries } from './countries.js'
import { compilePattern, patternLength } from './notation.js'

/**
 * A null-prototype map, not an object literal.
 *
 * The country code comes from user input and is used as a key. On an ordinary
 * object, `registry['__proto__']` returns Object.prototype and `registry.constructor`
 * returns a function, both truthy, so a lookup miss could read as a hit. The
 * validator happens to reject those inputs earlier on character and length
 * grounds, but relying on check order for memory safety means a future reorder
 * silently reintroduces the hole. A prototype-less map removes the class of bug
 * instead of guarding one instance of it.
 */
const entries = Object.create(null)

for (const [code, country] of Object.entries(countries)) {
  entries[code] = {
    ...country,
    pattern: compilePattern(country.bban),
  }
}

/**
 * Look up a country's IBAN rules.
 *
 * @param {string} code two-character ISO 3166 code
 * @returns {{length: number, bban: string, example: string, pattern: RegExp} | undefined}
 */
export function lookup(code) {
  return entries[code]
}

/** Every registered country code. */
export const countryCodes = Object.keys(entries)

/**
 * The longest IBAN any registered country defines, currently 33 (Russia).
 *
 * Derived rather than hardcoded so that adding a country with a longer format
 * cannot leave a stale bound behind. The validator uses it to reject oversized
 * input before doing any per-country work.
 */
export const MAX_IBAN_LENGTH = Math.max(...Object.values(entries).map((entry) => entry.length))

export { countries, patternLength, compilePattern }
