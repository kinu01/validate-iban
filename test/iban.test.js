import test from 'node:test'
import assert from 'node:assert/strict'

import { validateIban, normalize, format, REASONS } from '../src/iban.js'
import { countries, MAX_IBAN_LENGTH } from '../src/registry/index.js'
import { tokenize } from '../src/registry/notation.js'

const entries = Object.entries(countries)

test('accepts every registry example and reports its parts', async (t) => {
  for (const [code, country] of entries) {
    await t.test(`${code} ${country.example}`, () => {
      const result = validateIban(country.example)
      assert.equal(result.valid, true, `expected valid, got ${result.reason}: ${result.message}`)
      assert.equal(result.countryCode, code)
      assert.equal(result.checkDigits, country.example.slice(2, 4))
      assert.equal(result.bban, country.example.slice(4))
      assert.equal(result.formatted.replace(/ /g, ''), country.example)
    })
  }
})

test('accepts freshly generated IBANs for every country', async (t) => {
  // The published example proves one point in each country's space. This walks
  // the space: build account numbers from the country's own structure, compute
  // the check digits with the BigInt reference rather than with the code under
  // test, and require every one to be accepted. A structure rule that is too
  // strict shows up here and nowhere else, because mutation tests only ever
  // check that bad input is rejected.
  const ALPHABET = { a: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', n: '0123456789', c: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' }
  let seed = 20260804

  const nextInt = (bound) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed % bound
  }

  const checkDigitsFor = (code, bban) => {
    const expanded = `${bban}${code}00`.replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55)
    return String(98 - Number(BigInt(expanded) % 97n)).padStart(2, '0')
  }

  for (const [code, country] of entries) {
    await t.test(code, () => {
      for (let attempt = 0; attempt < 25; attempt++) {
        let bban = ''
        for (const { count, type } of tokenize(country.bban)) {
          for (let i = 0; i < count; i++) {
            bban += ALPHABET[type][nextInt(ALPHABET[type].length)]
          }
        }

        const iban = `${code}${checkDigitsFor(code, bban)}${bban}`
        const result = validateIban(iban)

        assert.equal(result.valid, true, `${iban} rejected as ${result.reason}: ${result.message}`)
        assert.equal(result.countryCode, code)
        assert.equal(result.bban, bban)
      }
    })
  }
})

test('a single changed digit always fails the checksum', async (t) => {
  for (const [code, country] of entries) {
    const iban = country.example
    const index = [...iban].findIndex((character, i) => i >= 4 && character >= '0' && character <= '9')
    assert.notEqual(index, -1, `${code} has no digit in its account number to mutate`)

    const bumped = `${iban.slice(0, index)}${(Number(iban[index]) + 1) % 10}${iban.slice(index + 1)}`

    await t.test(`${code} ${bumped}`, () => {
      const result = validateIban(bumped)
      assert.equal(result.valid, false)
      assert.equal(result.reason, REASONS.INVALID_CHECKSUM)
    })
  }
})

test('two transposed adjacent digits always fail the checksum', async (t) => {
  // The error class mod-97 exists to catch. Restricted to digit pairs so the
  // character types stay put and the structure check cannot fire instead.
  for (const [code, country] of entries) {
    const iban = country.example
    const isDigit = (character) => character >= '0' && character <= '9'

    let index = -1
    for (let i = 4; i < iban.length - 1; i++) {
      if (isDigit(iban[i]) && isDigit(iban[i + 1]) && iban[i] !== iban[i + 1]) {
        index = i
        break
      }
    }
    assert.notEqual(index, -1, `${code} has no adjacent differing digits to transpose`)

    const swapped = `${iban.slice(0, index)}${iban[index + 1]}${iban[index]}${iban.slice(index + 2)}`

    await t.test(`${code} ${swapped}`, () => {
      const result = validateIban(swapped)
      assert.equal(result.valid, false)
      assert.equal(result.reason, REASONS.INVALID_CHECKSUM)
    })
  }
})

test('a dropped character fails on length', async (t) => {
  for (const [code, country] of entries) {
    await t.test(code, () => {
      const result = validateIban(country.example.slice(0, -1))
      assert.equal(result.valid, false)
      assert.equal(result.reason, REASONS.INVALID_LENGTH)
      assert.match(result.message, new RegExp(`A ${code} IBAN is ${country.length} characters`))
    })
  }
})

test('accepts the formatting people actually paste', () => {
  const expected = {
    valid: true,
    countryCode: 'GB',
    checkDigits: '29',
    bban: 'NWBK60161331926819',
    formatted: 'GB29 NWBK 6016 1331 9268 19',
  }

  assert.deepEqual(validateIban('GB29NWBK60161331926819'), expected, 'no spaces')
  assert.deepEqual(validateIban('GB29 NWBK 6016 1331 9268 19'), expected, 'standard grouping')
  assert.deepEqual(validateIban('gb29 nwbk 6016 1331 9268 19'), expected, 'lowercase')
  assert.deepEqual(validateIban('  GB29NWBK60161331926819  '), expected, 'surrounding whitespace')
  assert.deepEqual(validateIban('GB29\tNWBK\n6016 1331 9268 19'), expected, 'tab and newline')
  // Non-breaking spaces arrive whenever an IBAN is copied out of a PDF invoice.
  assert.deepEqual(validateIban('GB29 NWBK 6016 1331 9268 19'), expected, 'non-breaking space')
})

test('Unicode characters that uppercase into ASCII are rejected, not folded', () => {
  // String.toUpperCase applies full Unicode case mapping, so 'ﬁ' becomes 'FI',
  // 'ß' becomes 'SS' and 'ı' becomes 'I'. Normalising with it would launder
  // these into clean-looking IBANs and report them valid, and the caller would
  // then store the original string, which no payment rail can parse. The
  // ligatures also change length, so a 30-character input could be accepted as
  // a 31-character IBAN.
  const laundered = [
    ['ﬁ2112345600000785', 'ﬁ expands to FI'],
    ['ıE29AıBK93115212345678', 'ı uppercases to I'],
    ['Iſ140159260076545510730339', 'ſ uppercases to S'],
    ['SC18ßCB11010000000000001497USD', 'ß expands to SS and changes the length'],
    ['ﬀ2112345600000785', 'ﬀ expands to FF'],
  ]

  for (const [input, why] of laundered) {
    const result = validateIban(input)
    assert.equal(result.valid, false, why)
    assert.equal(result.reason, REASONS.INVALID_CHARACTERS, why)
  }

  // Every BMP character whose uppercase form is pure ASCII alphanumeric, so a
  // future change to normalize cannot reopen this without failing here.
  for (let codePoint = 0x80; codePoint < 0x10000; codePoint++) {
    const character = String.fromCharCode(codePoint)
    if (!/^[A-Z0-9]+$/.test(character.toUpperCase())) continue

    assert.equal(
      normalize(character),
      character,
      `normalize must leave U+${codePoint.toString(16).toUpperCase()} alone`,
    )
  }
})

test('rejects characters that only look like an IBAN', () => {
  const result = validateIban('ＧＢ２９ＮＷＢＫ６０１６１３３１９２６８１９')
  assert.equal(result.valid, false)
  assert.equal(result.reason, REASONS.INVALID_CHARACTERS)

  assert.equal(validateIban('GB29-NWBK-6016-1331-9268-19').reason, REASONS.INVALID_CHARACTERS, 'hyphens')
  assert.equal(validateIban('GB29"NWBK60161331926819').reason, REASONS.INVALID_CHARACTERS, 'quote')
})

test('rejects check digits the generation algorithm cannot produce', () => {
  for (const impossible of ['00', '01', '99']) {
    const result = validateIban(`GB${impossible}NWBK60161331926819`)
    assert.equal(result.valid, false)
    assert.equal(result.reason, REASONS.INVALID_CHECK_DIGITS, `check digits ${impossible}`)
  }

  assert.equal(validateIban('GBABNWBK60161331926819').reason, REASONS.INVALID_CHECK_DIGITS, 'letters')
})

test('the 99 collision: the checksum alone would accept an impossible IBAN', () => {
  // 99 is congruent to 2 modulo 97, so substituting 99 for correct check digits
  // of 02 leaves the remainder at 1. Both of these satisfy the checksum, and
  // only one could ever have been issued.
  assert.equal(validateIban('GB02NWBK60161331926626').valid, true)

  const rejected = validateIban('GB99NWBK60161331926626')
  assert.equal(rejected.valid, false)
  assert.equal(rejected.reason, REASONS.INVALID_CHECK_DIGITS)
})

test('structure and checksum are independent checks', () => {
  // Crafted so the checksum passes while the bank code is digits where GB
  // requires four letters. A checksum-only validator accepts this.
  const result = validateIban('GB16111160161331926819')
  assert.equal(result.valid, false)
  assert.equal(result.reason, REASONS.INVALID_BBAN_STRUCTURE)
})

test('rejects country codes with no registered IBAN scheme', () => {
  for (const iban of ['US12345678901234567890', 'CA12345678901234567890']) {
    const result = validateIban(iban)
    assert.equal(result.valid, false)
    assert.equal(result.reason, REASONS.INVALID_COUNTRY)
    assert.match(result.message, /United States/)
  }

  // A code that is not a country at all lands in the same bucket. The registry
  // cannot tell the two cases apart and should not pretend otherwise.
  assert.equal(validateIban('XX29NWBK60161331926819').reason, REASONS.INVALID_COUNTRY)
  assert.equal(validateIban('1229NWBK60161331926819').reason, REASONS.INVALID_COUNTRY)

  // French territories: real ISO 3166 codes whose IBANs are issued under FR.
  assert.equal(validateIban('GP1120041010050500013M02606').reason, REASONS.INVALID_COUNTRY)
  assert.equal(validateIban('RE4220041010050500013M02606').reason, REASONS.INVALID_COUNTRY)
})

test('distinguishes empty input from malformed input', () => {
  for (const empty of ['', '   ', '\t\n', ' ']) {
    const result = validateIban(empty)
    assert.equal(result.valid, false)
    assert.equal(result.reason, REASONS.EMPTY_INPUT, JSON.stringify(empty))
  }
})

test('rejects non-string input without throwing', () => {
  for (const value of [null, undefined, 42, true, ['GB29NWBK60161331926819'], { iban: 'GB29' }, () => {}]) {
    const result = validateIban(value)
    assert.equal(result.valid, false)
    assert.equal(result.reason, REASONS.INVALID_TYPE)
  }

  assert.match(validateIban(null).message, /null/)
  assert.match(validateIban(42).message, /number/)
})

test('oversized input is rejected on length, and the message is about IBANs generally', () => {
  const result = validateIban(`GB29${'1'.repeat(100_000)}`)
  assert.equal(result.valid, false)
  assert.equal(result.reason, REASONS.INVALID_LENGTH)
  assert.match(result.message, new RegExp(`No IBAN is longer than ${MAX_IBAN_LENGTH} characters`))
})

test('every reason code is reachable', () => {
  // Guards against a reason being defined, documented, and then never returned.
  const produced = new Set()
  const inputs = [
    42,
    '',
    'GB29-NWBK',
    `GB29${'1'.repeat(100)}`,
    'XX29NWBK60161331926819',
    'GB00NWBK60161331926819',
    'GB16111160161331926819',
    'GB29NWBK60161331926818',
  ]

  for (const input of inputs) {
    const result = validateIban(input)
    if (!result.valid) produced.add(result.reason)
  }

  assert.deepEqual([...produced].sort(), Object.values(REASONS).sort())
})

test('helpers behave on their own', () => {
  assert.equal(normalize('  gb29 nwbk\t6016  '), 'GB29NWBK6016')
  assert.equal(format('GB29NWBK60161331926819'), 'GB29 NWBK 6016 1331 9268 19')
  assert.equal(format('NO9386011117947'), 'NO93 8601 1117 947', 'trailing group shorter than four')
})
