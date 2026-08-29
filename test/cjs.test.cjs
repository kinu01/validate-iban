// The CommonJS build must load with require() and agree with the ESM source on every example
// in the registry, so a transpile mistake fails the suite rather than a downstream consumer.
const { test } = require('node:test')
const assert = require('node:assert/strict')

const cjs = require('../dist/cjs/iban.js')
const cjsChecksum = require('../dist/cjs/checksum.js')
const cjsRegistry = require('../dist/cjs/registry/index.js')

test('require() exposes the same API as the ESM entry points', () => {
  assert.equal(typeof cjs.validateIban, 'function')
  assert.equal(typeof cjs.normalize, 'function')
  assert.equal(typeof cjs.format, 'function')
  assert.equal(typeof cjs.REASONS, 'object')
  assert.equal(typeof cjsChecksum.mod97, 'function')
  assert.equal(typeof cjsChecksum.hasValidChecksum, 'function')
  assert.equal(typeof cjsRegistry.lookup, 'function')
  assert.equal(typeof cjsRegistry.MAX_IBAN_LENGTH, 'number')
})

test('CJS and ESM validate every registry example identically', async () => {
  const esm = await import('../src/iban.js')
  const { countries } = await import('../src/registry/index.js')
  for (const [code, { example }] of Object.entries(countries)) {
    assert.deepEqual(cjs.validateIban(example), esm.validateIban(example), code)
    assert.equal(cjs.validateIban(example).valid, true, code)
  }
  for (const bad of ['GB29NWBK60161331926818', '', 42, 'XX00', 'GB99NWBK60161331926819']) {
    assert.deepEqual(cjs.validateIban(bad), esm.validateIban(bad))
  }
})
