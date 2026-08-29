/**
 * Parser for the ISO 13616 structure notation.
 *
 * The published registry describes each country's account number as a sequence
 * of `count!type` tokens, for example `4!a6!n8!n` for the United Kingdom. This
 * module turns that notation into something executable and knows nothing about
 * any particular country, which is why it lives apart from the data.
 *
 *   a  uppercase letters  [A-Z]
 *   n  digits             [0-9]
 *   c  alphanumeric       [A-Z0-9]
 *
 * The `!` marks a fixed-length token. Every account number in the registry is
 * fixed length, so a token without `!` is a notation the registry does not use
 * and is rejected rather than quietly treated as fixed.
 */

/** @typedef {'a' | 'n' | 'c'} TokenType */

/** @type {Record<TokenType, string>} */
const CHARACTER_CLASSES = { a: '[A-Z]', n: '[0-9]', c: '[A-Z0-9]' }

const TOKEN = /(\d+)!([anc])/y

/**
 * Split the notation into tokens, refusing anything it does not fully consume.
 *
 * A tolerant parser here would be actively harmful: a typo in the registry data
 * would compile to a regex that still looks plausible and would silently accept
 * or reject the wrong account numbers. Failing at module load is the only
 * failure mode that cannot ship.
 *
 * @param {string} notation
 * @returns {Array<{count: number, type: TokenType}>}
 * @throws {SyntaxError} if the notation is not a complete sequence of tokens
 */
export function tokenize(notation) {
  const tokens = []
  TOKEN.lastIndex = 0

  while (TOKEN.lastIndex < notation.length) {
    const start = TOKEN.lastIndex
    const match = TOKEN.exec(notation)

    if (!match) {
      throw new SyntaxError(`Unparsable structure notation at index ${start}: "${notation}"`)
    }

    // The pattern's second group is exactly one of a, n, c, so the cast cannot lie.
    tokens.push({ count: Number(match[1]), type: /** @type {TokenType} */ (match[2]) })
  }

  if (tokens.length === 0) {
    throw new SyntaxError(`Empty structure notation: "${notation}"`)
  }

  return tokens
}

/**
 * Compile the notation into an anchored, exact regular expression.
 *
 * @param {string} notation
 * @returns {RegExp}
 */
export function compilePattern(notation) {
  const source = tokenize(notation)
    .map(({ count, type }) => `${CHARACTER_CLASSES[type]}{${count}}`)
    .join('')

  return new RegExp(`^${source}$`)
}

/**
 * Total characters the notation accounts for. Used to cross-check declared lengths.
 *
 * @param {string} notation
 * @returns {number}
 */
export function patternLength(notation) {
  return tokenize(notation).reduce((total, { count }) => total + count, 0)
}
