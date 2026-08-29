/**
 * ISO 7064 mod-97-10.
 *
 * A separate standard from the IBAN structure rules in ISO 13616, so it lives
 * in its own module and knows nothing about countries or account numbers.
 */

/** Characters the algorithm is defined over. */
const DIGIT_ZERO = 48
const DIGIT_NINE = 57
const LETTER_A = 65
const LETTER_Z = 90

/**
 * Compute the mod-97 remainder of an IBAN.
 *
 * The specified procedure is: move the first four characters to the end,
 * replace each letter with two digits (A=10 through Z=35), read the result as
 * an integer, and require a remainder of 1.
 *
 * Taken literally that integer is enormous. GB29NWBK60161331926819 expands to
 * 2332112060161331926819161129, which is 28 digits, while Number.MAX_SAFE_INTEGER
 * has 16. Malta's 31-character IBAN expands to 45 digits. So the obvious
 * implementation is wrong, and wrong in the worst way:
 *
 *     Number('2332112060161331926819161129') % 97   // 5, and the answer is 1
 *
 * It does not throw. A validator built on it silently rejects every valid IBAN
 * on earth while looking entirely reasonable in review.
 *
 * This folds the remainder as it reads, using
 * (a * 10^k + b) mod 97 === ((a mod 97) * 10^k + b) mod 97,
 * so the full expansion is never built. The running remainder stays below 97
 * and the largest intermediate value is 96 * 100 + 35 = 9635, far inside safe
 * integer range. O(n) time, constant space, no allocation.
 *
 * BigInt would also be correct and is one line. The test suite keeps a BigInt
 * reference and asserts the two agree across the whole registry and thousands
 * of generated inputs, so the compact version is checked rather than trusted.
 *
 * @param {string} iban an IBAN containing only A-Z and 0-9, already normalised
 * @returns {number} the remainder, 1 for a valid IBAN
 * @throws {RangeError} if the input contains anything outside A-Z0-9
 */
export function mod97(iban) {
  // The rotation below is (i + 4) mod length, which only equals "move the first
  // four characters to the end" once there are at least four to move. Below
  // that it rotates by 4 mod length instead and returns a plausible number for
  // a procedure that was never carried out: mod97('AB1') would give 52 where
  // the specification gives 23. validateIban never reaches this, because length
  // is pinned to the country's first, but this function is exported, and
  // returning a confident wrong number is the exact failure this module exists
  // to avoid.
  if (iban.length < 4) {
    throw new RangeError(`mod97 expects at least 4 characters, received ${iban.length}`)
  }

  let remainder = 0

  for (let i = 0; i < iban.length; i++) {
    // Rotate the first four characters to the end without allocating a new
    // string: index i of the rearranged form is index (i + 4) mod length here.
    const code = iban.charCodeAt((i + 4) % iban.length)

    let value
    if (code >= DIGIT_ZERO && code <= DIGIT_NINE) {
      value = code - DIGIT_ZERO
    } else if (code >= LETTER_A && code <= LETTER_Z) {
      // Letters expand to two digits, so they shift the running value by 100.
      value = code - LETTER_A + 10
    } else {
      // Refusing out-of-domain input rather than returning a plausible-looking
      // number matters because this is exported: a silent wrong remainder is
      // indistinguishable from a real one at the call site.
      throw new RangeError(`mod97 expects only A-Z and 0-9, received code point ${code} at index ${i}`)
    }

    remainder = (remainder * (value < 10 ? 10 : 100) + value) % 97
  }

  return remainder
}

/**
 * Whether an IBAN's check digits are consistent with the rest of it.
 *
 * @param {string} iban an IBAN containing only A-Z and 0-9, already normalised
 * @returns {boolean}
 */
export function hasValidChecksum(iban) {
  return mod97(iban) === 1
}
