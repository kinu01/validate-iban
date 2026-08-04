import test from 'node:test'
import assert from 'node:assert/strict'

import worker from '../src/worker.js'
import { docs } from '../src/docs.js'
import { REASONS } from '../src/iban.js'
import { MAX_BODY_BYTES } from '../src/http/body.js'

const URL_BASE = 'https://validate-iban.example.workers.dev/'

function post(body, { raw = false, headers = {} } = {}) {
  return worker.fetch(
    new Request(URL_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: raw ? body : JSON.stringify(body),
    }),
  )
}

function request(method) {
  return worker.fetch(new Request(URL_BASE, { method }))
}

/** A POST whose body arrives in chunks, so it carries no Content-Length. */
function postStream(chunks, { fail = false, headers = {} } = {}) {
  const encoder = new TextEncoder()
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
      }
      if (fail) {
        controller.error(new Error('connection lost'))
      } else {
        controller.close()
      }
    },
  })

  return worker.fetch(
    new Request(URL_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
      duplex: 'half',
    }),
  )
}

test('GET returns the docs object unchanged', async () => {
  const response = await request('GET')
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /application\/json/)
  assert.deepEqual(await response.json(), docs)
})

test('the documented example actually validates', async () => {
  const response = await post({ input: docs.input.example })
  const { output } = await response.json()

  assert.equal(response.status, 200)
  assert.deepEqual(output, docs.output.example)
})

test('the documented reason codes are the ones the validator returns', async () => {
  // The docs interpolate REASONS rather than restating it, and this pins that
  // the published list is complete and current.
  const response = await request('GET')
  const published = await response.json()

  for (const reason of Object.values(REASONS)) {
    assert.ok(published.output.description.includes(reason), `docs omit ${reason}`)
  }
})

test('POST with a valid IBAN returns the verdict under output', async () => {
  const response = await post({ input: 'NO93 8601 1117 947' })
  assert.equal(response.status, 200)

  const body = await response.json()
  assert.deepEqual(Object.keys(body), ['output'], 'nothing outside the output envelope')
  assert.equal(body.output.valid, true)
  assert.equal(body.output.countryCode, 'NO')
  assert.equal(body.output.formatted, 'NO93 8601 1117 947')
})

test('POST with an invalid IBAN is a successful call, not an error', async () => {
  // The question was answered. The answer is no. That is a 200.
  const response = await post({ input: 'GB29NWBK60161331926818' })
  assert.equal(response.status, 200)

  const { output } = await response.json()
  assert.equal(output.valid, false)
  assert.equal(output.reason, REASONS.INVALID_CHECKSUM)
  assert.ok(output.message.length > 0)
})

test('a broken request envelope is a 400, and says what to send', async () => {
  const cases = [
    ['missing input key', { iban: 'GB29NWBK60161331926819' }],
    ['null input', { input: null }],
    ['numeric input', { input: 1234 }],
    ['array input', { input: ['GB29NWBK60161331926819'] }],
    ['array body', ['GB29NWBK60161331926819']],
    ['string body', 'GB29NWBK60161331926819'],
    ['null body', null],
  ]

  for (const [label, body] of cases) {
    const response = await post(body)
    assert.equal(response.status, 400, label)

    const parsed = await response.json()
    assert.ok(parsed.error, label)
    assert.equal(parsed.output, undefined, `${label}: no output when the function was never validly invoked`)
    assert.match(parsed.error, /input/i, label)
  }
})

test('unparseable JSON is a 400', async () => {
  const response = await post('{"input": "GB29', { raw: true })
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /valid JSON/i)
})

test('an inherited "input" cannot stand in for one the caller sent', async () => {
  const response = await post('{"__proto__": {"input": "GB29NWBK60161331926819"}}', { raw: true })
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /missing the "input" key/)
})

test('an oversized body is refused with 413', async () => {
  const response = await post({ input: 'GB29'.repeat(5000) })
  assert.equal(response.status, 413)
  assert.match((await response.json()).error, /too large/i)
})

test('a declared oversized Content-Length is refused before the body is read', async () => {
  // The cheap path, and the one ordinary clients take: the header alone is
  // enough to reject, so nothing is read at all. Node does not set
  // content-length for a string body, so it has to be set explicitly here or
  // this path is never exercised.
  const response = await post('{"input":"GB29NWBK60161331926819"}', {
    raw: true,
    headers: { 'Content-Length': String(MAX_BODY_BYTES + 1) },
  })

  assert.equal(response.status, 413)
  assert.match((await response.json()).error, /too large/i)
})

test('a Content-Length that understates the body does not get past the byte count', async () => {
  // The header is a claim by the caller, not a fact. The streaming count is
  // what actually enforces the cap.
  const response = await postStream([`{"input":"${'A'.repeat(MAX_BODY_BYTES * 2)}"}`], {
    headers: { 'Content-Length': '10' },
  })

  assert.equal(response.status, 413)
})

test('the cap counts bytes, not string length', async () => {
  // Three-byte characters: well under the cap by string length, well over it by
  // bytes. A limit documented in bytes that measures UTF-16 code units is not
  // the limit it claims to be.
  const payload = '一'.repeat(5000)
  assert.ok(payload.length < MAX_BODY_BYTES, 'precondition: under the cap by string length')
  assert.ok(new TextEncoder().encode(payload).byteLength > MAX_BODY_BYTES, 'precondition: over it by bytes')

  const response = await postStream([JSON.stringify({ input: payload })])
  assert.equal(response.status, 413)
})

test('a streamed body is capped without being buffered whole', async () => {
  // A chunked request carries no Content-Length, so the header check is no
  // defence on its own. Reading through the stream and cancelling at the cap
  // keeps the cost proportional to the limit rather than to whatever the caller
  // decided to send.
  const megabyte = 'A'.repeat(1024 * 1024)
  const chunks = ['{"input":"', ...Array.from({ length: 64 }, () => megabyte), '"}']

  const response = await postStream(chunks)
  assert.equal(response.status, 413)
  assert.match((await response.json()).error, /too large/i)
})

test('a body stream that errors is reported in the documented shape', async () => {
  // Scope of this test, measured rather than assumed: it covers a stream that
  // errors and surfaces that error to the reader. A real transport truncation
  // (a client that promises a Content-Length then half-closes) is handled by
  // workerd itself, which returns its own 500 before this response is used, so
  // that case is outside what the Worker can control and is not claimed here.
  const response = await postStream(['{"input":"GB'], { fail: true })

  assert.equal(response.status, 400)
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
  assert.match((await response.json()).error, /not received completely/i)
})

test('OPTIONS answers the preflight', async () => {
  const response = await request('OPTIONS')
  assert.equal(response.status, 204)
  assert.equal(response.body, null)
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
  assert.match(response.headers.get('access-control-allow-methods'), /POST/)
})

test('HEAD returns the GET headers with no body', async () => {
  const response = await request('HEAD')
  assert.equal(response.status, 200)
  assert.equal(response.body, null)
  assert.match(response.headers.get('content-type'), /application\/json/)
})

test('other methods get a 405 whose Allow header matches what is implemented', async () => {
  for (const method of ['PUT', 'DELETE', 'PATCH']) {
    const response = await request(method)
    assert.equal(response.status, 405, method)
    assert.match((await response.json()).error, /not allowed/i, method)

    // Every method named in Allow must actually be handled, and every handled
    // method must be named. HEAD was the one it is easy to implement and forget.
    const allowed = response.headers.get('allow').split(', ')
    assert.deepEqual(allowed.sort(), ['GET', 'HEAD', 'OPTIONS', 'POST'], method)
  }

  for (const method of ['GET', 'HEAD', 'OPTIONS', 'POST']) {
    const response = await worker.fetch(new Request(URL_BASE, { method }))
    assert.notEqual(response.status, 405, `${method} is advertised in Allow so it must be handled`)
  }
})

test('security and CORS headers are on every response, including failures', async () => {
  const responses = [
    await request('GET'),
    await post({ input: 'GB29NWBK60161331926819' }),
    await post({ nope: true }),
    await post({ input: 'GB29'.repeat(5000) }),
    await request('DELETE'),
  ]

  for (const response of responses) {
    assert.equal(response.headers.get('access-control-allow-origin'), '*', `status ${response.status}`)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff', `status ${response.status}`)
  }

  // A wildcard origin is only safe while credentials are not allowed alongside it.
  for (const response of responses) {
    assert.equal(response.headers.get('access-control-allow-credentials'), null)
  }
})

test('an unexpected failure is reported in the documented shape', async () => {
  // Forces the catch-all by handing the router a request whose method accessor
  // throws, standing in for any assumption that breaks in production.
  const hostile = new Proxy(new Request(URL_BASE), {
    get(target, property) {
      if (property === 'method') throw new Error('boom')
      return Reflect.get(target, property)
    },
  })

  const response = await worker.fetch(hostile)
  assert.equal(response.status, 500)
  assert.equal(response.headers.get('access-control-allow-origin'), '*')

  const body = await response.json()
  assert.ok(body.error)
  assert.doesNotMatch(body.error, /boom/, 'internal detail must not be echoed to the caller')
})
