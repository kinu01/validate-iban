/**
 * IBAN validation per ISO 13616.
 *
 * A pure ES module: no platform APIs, no dependencies, no I/O. It runs
 * unchanged under Node, in a Cloudflare Workers isolate, or in a browser, which
 * is what lets the HTTP layer stay a thin adapter over it.
 */

import { lookup, MAX_IBAN_LENGTH } from './registry/index.js'
import { hasValidChecksum } from './checksum.js'

/** Why a validation failed. Stable strings, safe for a caller to switch on. */
export const REASONS = /** @type {const} */ ({
  INVALID_TYPE: 'invalid_type',
  EMPTY_INPUT: 'empty_input',
  INVALID_CHARACTERS: 'invalid_characters',
  INVALID_LENGTH: 'invalid_length',
  INVALID_COUNTRY: 'invalid_country',
  INVALID_CHECK_DIGITS: 'invalid_check_digits',
  INVALID_BBAN_STRUCTURE: 'invalid_bban_structure',
  INVALID_CHECKSUM: 'invalid_checksum',
})

/** One of the `REASONS` values. */
/** @typedef {typeof REASONS[keyof typeof REASONS]} Reason */

/**
 * @typedef {object} ValidIbanResult
 * @property {true} valid
 * @property {string} countryCode two-letter ISO 3166 code, e.g. "GB"
 * @property {string} checkDigits the two check digits, e.g. "29"
 * @property {string} bban the country-specific part after the check digits
 * @property {string} formatted the IBAN in groups of four, e.g. "GB29 NWBK 6016 1331 9268 19"
 */

/**
 * @typedef {object} InvalidIbanResult
 * @property {false} valid
 * @property {Reason} reason a stable code to switch on
 * @property {string} message a human-readable explanation, safe to show to the user
 */

/** @typedef {ValidIbanResult | InvalidIbanResult} IbanResult */

/** Check digit values the ISO 13616 generation algorithm cannot produce. */
const IMPOSSIBLE_CHECK_DIGITS = new Set(['00', '01', '99'])

const ALLOWED_CHARACTERS = /^[A-Z0-9]+$/

const CHECK_DIGITS = /^[0-9]{2}$/

/**
 * Strip whitespace and uppercase ASCII letters. Nothing else.
 *
 * Whitespace goes because IBANs are printed in groups of four and arrive with
 * spaces, tabs, and the non-breaking spaces that come from copying out of a PDF.
 * `\s` covers all of those and cannot turn one character into another.
 *
 * The uppercasing is deliberately ASCII-only rather than String.toUpperCase().
 * The built-in applies full Unicode case mapping, which maps several non-ASCII
 * characters into A-Z, sometimes expanding one character into two:
 *
 *     'ﬁ'.toUpperCase()  // 'FI'
 *     'ß'.toUpperCase()  // 'SS'
 *     'ı'.toUpperCase()  // 'I'
 *
 * Because the character check runs on the normalised string, a Unicode-aware
 * uppercase would launder those into a clean-looking IBAN and report it valid.
 * The ligature case even changes the length, so a 30-character string could be
 * accepted as a 31-character IBAN. The caller then stores the original input,
 * which no payment rail will parse. Folding lookalikes is guessing at intent,
 * and guessing wrong here pays the wrong account.
 *
 * @param {string} input
 * @returns {string}
 */
export function normalize(input) {
  return input.replace(/\s+/g, '').replace(/[a-z]/g, (letter) => letter.toUpperCase())
}

/**
 * Canonical display form: groups of four separated by single spaces.
 *
 * @param {string} iban a normalised IBAN
 * @returns {string}
 */
export function format(iban) {
  return iban.replace(/(.{4})/g, '$1 ').trim()
}

/**
 * @param {Reason} reason
 * @param {string} message
 * @returns {InvalidIbanResult}
 */
function fail(reason, message) {
  return { valid: false, reason, message }
}

/**
 * Validate an IBAN.
 *
 * Checks run cheapest first and stop at the first failure, so the reason code
 * names the earliest thing that is wrong rather than an arbitrary one. The
 * order is: type, emptiness, characters, absolute length, country, that
 * country's length, check digit range, that country's structure, checksum.
 *
 * Structural validity is not existence. A `valid: true` result means the string
 * is well formed for its country and internally consistent. It cannot tell you
 * the account is open, or that it belongs to whoever you are about to pay. Only
 * the bank or the payment rail knows that.
 *
 * @param {unknown} input raw user input; spaces and lowercase are tolerated
 * @returns {IbanResult}
 */
export function validateIban(input) {
  if (typeof input !== 'string') {
    return fail(REASONS.INVALID_TYPE, `Expected a string, received ${input === null ? 'null' : typeof input}.`)
  }

  const iban = normalize(input)

  if (iban.length === 0) {
    return fail(REASONS.EMPTY_INPUT, 'No IBAN was provided.')
  }

  // Characters before length, so that a long run of junk is reported as junk
  // rather than as a length problem, which would send the caller looking for a
  // missing digit that was never the issue.
  if (!ALLOWED_CHARACTERS.test(iban)) {
    return fail(
      REASONS.INVALID_CHARACTERS,
      'An IBAN contains only letters and digits. Check for punctuation, or for lookalike characters copied from a document.',
    )
  }

  if (iban.length > MAX_IBAN_LENGTH) {
    return fail(
      REASONS.INVALID_LENGTH,
      `No IBAN is longer than ${MAX_IBAN_LENGTH} characters, this one is ${iban.length}.`,
    )
  }

  const countryCode = iban.slice(0, 2)
  const country = lookup(countryCode)

  if (!country) {
    return fail(
      REASONS.INVALID_COUNTRY,
      `No IBAN scheme is registered for country code "${countryCode}". Some countries, including the United States and Canada, do not use IBANs.`,
    )
  }

  if (iban.length !== country.length) {
    return fail(
      REASONS.INVALID_LENGTH,
      `A ${countryCode} IBAN is ${country.length} characters, this one is ${iban.length}.`,
    )
  }

  const checkDigits = iban.slice(2, 4)

  // Check digits are generated as 98 minus a remainder, so only 02 through 98
  // occur. Excluding the rest is load-bearing rather than tidiness: 99 is
  // congruent to 2 modulo 97, so an IBAN whose correct check digits are 02 also
  // satisfies the checksum with 99 substituted. A checksum-only validator
  // accepts a value no bank could have issued.
  if (!CHECK_DIGITS.test(checkDigits) || IMPOSSIBLE_CHECK_DIGITS.has(checkDigits)) {
    return fail(
      REASONS.INVALID_CHECK_DIGITS,
      `Check digits "${checkDigits}" are not valid. They are always two digits between 02 and 98.`,
    )
  }

  const bban = iban.slice(4)

  if (!country.pattern.test(bban)) {
    return fail(
      REASONS.INVALID_BBAN_STRUCTURE,
      `The account number does not match the ${countryCode} format (${country.bban}). Check for digits and letters in the wrong positions.`,
    )
  }

  if (!hasValidChecksum(iban)) {
    return fail(
      REASONS.INVALID_CHECKSUM,
      'The check digits do not match the account number. This is usually a mistyped or transposed character.',
    )
  }

  return {
    valid: true,
    countryCode,
    checkDigits,
    bban,
    formatted: format(iban),
  }
}
