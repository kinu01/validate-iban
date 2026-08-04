import test from 'node:test'
import assert from 'node:assert/strict'

import { countries, countryCodes, lookup, MAX_IBAN_LENGTH, patternLength } from '../src/registry/index.js'
import { compilePattern, tokenize } from '../src/registry/notation.js'
import { mod97 } from '../src/checksum.js'

const entries = Object.entries(countries)

test('every country validates its own published example', async (t) => {
  for (const [code, country] of entries) {
    await t.test(`${code} ${country.example}`, () => {
      assert.equal(country.example.length, country.length, 'example length')
      assert.ok(country.example.startsWith(code), 'example starts with its country code')
      assert.ok(lookup(code).pattern.test(country.example.slice(4)), 'example matches its own structure')
      assert.equal(mod97(country.example), 1, 'example passes the checksum')
    })
  }
})

test('every declared length matches the length its notation implies', () => {
  for (const [code, country] of entries) {
    assert.equal(
      4 + patternLength(country.bban),
      country.length,
      `${code}: notation ${country.bban} implies ${4 + patternLength(country.bban)}, length says ${country.length}`,
    )
  }
})

test('no two countries share an example', () => {
  const seen = new Map()
  for (const [code, country] of entries) {
    const duplicate = seen.get(country.example)
    assert.equal(duplicate, undefined, `${code} reuses the example from ${duplicate}`)
    seen.set(country.example, code)
  }
})

test('no two countries share an account number', () => {
  // Comparing whole examples is not enough: an example borrowed from another
  // country and given a new prefix and check digits differs as a string while
  // still being the same account number underneath. Such a row proves nothing
  // about its own country, because it was built to satisfy the rules rather
  // than published under them. This is how a Kuwaiti account number spent a
  // while masquerading as the Yemeni example.
  const seen = new Map()
  for (const [code, country] of entries) {
    const bban = country.example.slice(4)
    const duplicate = seen.get(bban)
    assert.equal(duplicate, undefined, `${code} reuses the account number from ${duplicate}`)
    seen.set(bban, code)
  }
})

test('country codes are two uppercase letters', () => {
  for (const code of countryCodes) {
    assert.match(code, /^[A-Z]{2}$/)
  }
})

test('French overseas territories are absent, because their IBANs use the FR prefix', () => {
  // They hold their own ISO 3166 codes, so they look like they belong here. The
  // registry issues their IBANs under FR, which means a GP or RE prefixed IBAN
  // is one no bank can produce and must never validate.
  for (const territory of ['BL', 'GF', 'GP', 'MF', 'MQ', 'NC', 'PF', 'PM', 'RE', 'TF', 'WF', 'YT']) {
    assert.equal(lookup(territory), undefined, territory)
  }
})

test('countries with national schemes outside the ISO registry are absent', () => {
  // Sometimes called IBANs locally, but with no registered structure there is
  // nothing to validate against, so a yes would be meaningless.
  for (const code of ['DZ', 'AO', 'CV', 'IR', 'MZ']) {
    assert.equal(lookup(code), undefined, code)
  }
})

test('the length bound is derived from the data, not hardcoded', () => {
  // Asserted against the data rather than a literal, so that adding a country
  // with a longer format cannot make this test fail for being correct.
  const longest = Math.max(...entries.map(([, country]) => country.length))
  assert.equal(MAX_IBAN_LENGTH, longest)
  assert.equal(
    entries.filter(([, country]) => country.length === longest).length,
    1,
    'exactly one country holds the maximum length',
  )
})

test('lookup cannot be fooled by inherited property names', () => {
  // The country code comes from user input and is used as a key. On an ordinary
  // object these would all return something truthy.
  for (const key of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.equal(lookup(key), undefined, key)
  }
})

test('the notation parser refuses anything it cannot fully consume', () => {
  // A tolerant parser would compile a typo into a plausible-looking regex and
  // silently accept or reject the wrong account numbers.
  for (const bad of ['nonsense', '4!a6', '4a6!n', '', '4!x2!n', '4!a garbage', '!4a']) {
    assert.throws(() => tokenize(bad), (thrown) => thrown instanceof SyntaxError, JSON.stringify(bad))
  }
})

test('the notation parser compiles the shapes the registry actually uses', () => {
  const pattern = compilePattern('4!a6!n8!n')
  assert.deepEqual(tokenize('4!a6!n8!n'), [
    { count: 4, type: 'a' },
    { count: 6, type: 'n' },
    { count: 8, type: 'n' },
  ])

  assert.ok(pattern.test('NWBK60161331926819'))
  assert.ok(!pattern.test('111160161331926819'), 'digits where letters are required')
  assert.ok(!pattern.test('NWBK6016133192681'), 'one character short')
  assert.ok(!pattern.test('NWBK601613319268190'), 'one character long')
})
