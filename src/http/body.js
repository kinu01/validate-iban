/**
 * Reading and unwrapping the request body.
 *
 * Returns plain result objects rather than Responses: what went wrong is
 * decided here, how to say it over HTTP is decided in responses.js.
 */

/**
 * The most we will read from a caller.
 *
 * An IBAN is at most 33 characters, so a request approaching this is either a
 * mistake or an attempt to make a public endpoint do work out of proportion to
 * the effort of sending it.
 */
export const MAX_BODY_BYTES = 10 * 1024

const EXAMPLE_REQUEST = '{"input": "GB29 NWBK 6016 1331 9268 19"}'

const decoder = new TextDecoder('utf-8', { fatal: false })

function problem(status, message) {
  return { ok: false, status, message }
}

/**
 * Read the body, stopping as soon as the cap is exceeded.
 *
 * Reading through the stream rather than calling `request.text()` is the whole
 * point of this function. `text()` buffers the entire body into the isolate
 * before returning, so a size check afterwards has already paid the memory cost
 * it was meant to prevent. A chunked request carries no Content-Length, so the
 * header check alone is not a defence: a caller who omits the header can hand
 * an isolate with a 128 MB ceiling a body far larger than that, at the cost of
 * one upload. Cancelling the reader mid-stream keeps the cost proportional to
 * the cap rather than to whatever the caller decided to send.
 *
 * The cap counts bytes, not JavaScript string length. Those differ by up to a
 * factor of four for non-ASCII input, and a limit documented in bytes that
 * silently measures UTF-16 code units is not the limit it claims to be.
 */
async function readCappedBody(request) {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return problem(413, `Request body is too large. The limit is ${MAX_BODY_BYTES} bytes.`)
  }

  if (!request.body) {
    return { ok: true, text: '' }
  }

  const reader = request.body.getReader()
  const chunks = []
  let total = 0
  let oversized = false

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break

      total += value.byteLength
      if (total > MAX_BODY_BYTES) {
        oversized = true
        break
      }

      chunks.push(value)
    }
  } catch {
    // The body stream failed part way through. Reporting it in the documented
    // shape keeps the error contract intact for the cases the Worker actually
    // owns.
    //
    // Measured limit, stated because it is easy to assume otherwise: when the
    // failure is a real transport truncation (a client that promises a
    // Content-Length and then half-closes), workerd treats the request as
    // unrecoverable and answers with its own 500 before this response is used.
    // This catch still runs, and it still matters for stream errors that do
    // surface here, but it cannot convert that particular case into a 400.
    return problem(400, 'The request body was not received completely.')
  }

  // Cancelling sits outside the try on purpose, and swallows its own rejection.
  // Tearing down an already failing stream can itself reject, and if that landed
  // in the catch above it would turn the 413 we have already decided into a
  // "your upload was truncated" 400, telling the caller something untrue about
  // their own request. The size verdict is settled before teardown is attempted.
  if (oversized) {
    try {
      await reader.cancel()
    } catch {
      // Teardown of an already-doomed stream is allowed to fail; the verdict stands.
    }
    return problem(413, `Request body is too large. The limit is ${MAX_BODY_BYTES} bytes.`)
  }

  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }

  return { ok: true, text: decoder.decode(body) }
}

/**
 * Read the body and pull out the platform's `input` field.
 *
 * @returns {{ok: true, input: string} | {ok: false, status: number, message: string}}
 */
export async function readInput(request) {
  const body = await readCappedBody(request)
  if (!body.ok) {
    return body
  }

  let parsed
  try {
    parsed = JSON.parse(body.text)
  } catch {
    return problem(400, `Request body must be valid JSON, for example ${EXAMPLE_REQUEST}.`)
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return problem(400, `Request body must be a JSON object, for example ${EXAMPLE_REQUEST}.`)
  }

  // hasOwn rather than `in`, so a key inherited from the prototype chain can
  // never be mistaken for one the caller actually sent.
  if (!Object.hasOwn(parsed, 'input')) {
    return problem(400, `Request body is missing the "input" key, for example ${EXAMPLE_REQUEST}.`)
  }

  if (typeof parsed.input !== 'string') {
    return problem(400, `"input" must be a string, received ${parsed.input === null ? 'null' : typeof parsed.input}.`)
  }

  return { ok: true, input: parsed.input }
}
