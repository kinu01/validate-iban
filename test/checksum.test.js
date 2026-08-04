import test from 'node:test'
import assert from 'node:assert/strict'

import { mod97, hasValidChecksum } from '../src/checksum.js'
import { countries } from '../src/registry/index.js'

/**
 * ISO 7064 mod-97-10 written the obvious way.
 *
 * BigInt handles the 45-digit expansion correctly but allocates a string and a
 * bignum per call. src/checksum.js folds the remainder as it reads instead;
 * this exists so the compact version is checked against the naive but clearly
 * correct one rather than trusted.
 */
function reference(iban) {
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  const expanded = rearranged.replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55)
  return Number(BigInt(expanded) % 97n)
}

const examples = Object.values(countries).map((country) => country.example)

test('agrees with the BigInt reference on every registry example', () => {
  for (const example of examples) {
    assert.equal(mod97(example), reference(example), example)
    assert.equal(mod97(example), 1, example)
  }
})

test('agrees with the BigInt reference on random inputs', () => {
  // The registry examples are all well formed and all valid. This covers the
  // rest of the input space the function is defined over, including lengths
  // and letter positions no real IBAN produces.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let seed = 20260804

  const nextInt = (bound) => {
    // Deterministic generator: a failure has to be reproducible, and Math.random
    // would make this test tell a different story on every run.
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed % bound
  }

  for (let i = 0; i < 20_000; i++) {
    const length = 4 + nextInt(37)
    let candidate = ''
    for (let j = 0; j < length; j++) {
      candidate += alphabet[nextInt(alphabet.length)]
    }

    assert.equal(mod97(candidate), reference(candidate), candidate)
  }
})

test('exhaustively agrees with the reference on short inputs', () => {
  const alphabet = 'AZ09M'
  const build = (prefix, depth) => {
    if (prefix.length >= 4) {
      assert.equal(mod97(prefix), reference(prefix), prefix)
    }
    if (depth === 0) return
    for (const character of alphabet) {
      build(prefix + character, depth - 1)
    }
  }

  build('', 6)
})

test('the rotation matches an explicit slice-and-concatenate', () => {
  // src/checksum.js avoids building the rearranged string by indexing into the
  // original with (i + 4) mod length. This pins that equivalence directly,
  // because an off-by-one there would still produce plausible remainders.
  for (const example of examples) {
    const rearranged = example.slice(4) + example.slice(0, 4)
    for (let i = 0; i < example.length; i++) {
      assert.equal(example[(i + 4) % example.length], rearranged[i], `${example} at ${i}`)
    }
  }
})

test('the naive Number() approach is genuinely wrong, not merely risky', () => {
  // The trap the folded implementation exists to avoid. If this ever starts
  // passing, JavaScript numbers changed and the comment in checksum.js is stale.
  const iban = 'GB29NWBK60161331926819'
  const expanded = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55)

  assert.ok(expanded.length > String(Number.MAX_SAFE_INTEGER).length)
  assert.notEqual(Number(expanded) % 97, 1)
  assert.equal(mod97(iban), 1)
})

test('refuses input too short for the rotation to mean anything', () => {
  // The rotation is (i + 4) mod length. Under four characters that is a
  // rotation by 4 mod length, not the specified move-the-first-four, so the
  // result would be a confident number for a procedure never performed.
  for (const short of ['', 'A', 'AB', 'AB1']) {
    assert.throws(() => mod97(short), RangeError, JSON.stringify(short))
  }

  assert.equal(mod97('ABCD'), reference('ABCD'), 'four characters is the first valid length')
})

test('refuses input outside its domain instead of returning a plausible number', () => {
  // A silent wrong remainder is indistinguishable from a real one at the call
  // site, which is why this throws rather than returning something like -82.
  for (const bad of ['GB29 NWBK', 'gb29nwbk60161331926819', 'GB29éNWBK', 'GB29-NWBK']) {
    assert.throws(() => mod97(bad), RangeError, bad)
  }
})

test('hasValidChecksum is a thin predicate over mod97', () => {
  assert.equal(hasValidChecksum('GB29NWBK60161331926819'), true)
  assert.equal(hasValidChecksum('GB29NWBK60161331926818'), false)
})
