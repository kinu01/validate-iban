/**
 * Response construction. The only module that knows what an HTTP response looks
 * like, so status codes, headers and body shape are decided in one place.
 */

const ALLOWED_METHODS = 'GET, HEAD, POST, OPTIONS'

/**
 * Permissive CORS, deliberately.
 *
 * This endpoint is public, unauthenticated and stateless. It reads no cookies,
 * holds no session, makes no outbound request and has no side effects, and
 * Access-Control-Allow-Credentials is deliberately absent, so a wildcard origin
 * grants a caller nothing they could not get from curl. Omitting these headers
 * is the usual reason a published function works from the command line and
 * fails from a browser.
 *
 * nosniff is here because the error paths are the ones most likely to be
 * rendered somewhere unexpected, and it costs nothing.
 */
const SHARED_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': ALLOWED_METHODS,
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  'X-Content-Type-Options': 'nosniff',
}

/**
 * A JSON response carrying the shared headers.
 *
 * Indented rather than minified, on purpose. Every response this function
 * produces is small (the largest, the documentation object, is under 2 KB), and
 * the way people meet a function on a marketplace is by curling it, so
 * readability at the terminal is worth more here than the handful of bytes that
 * minifying would save.
 */
export function json(body, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SHARED_HEADERS,
      ...headers,
    },
  })
}

/**
 * An error response.
 *
 * A failed validation is not an error: it is a successful call whose answer is
 * no, and it travels under `output` with a 200. This is for the other case,
 * where the request never carried a validatable input at all, so there is no
 * output to report and `error` sits outside the envelope. Collapsing the two
 * would hide a caller's integration bug behind what looks like a routine
 * rejection.
 */
export function error(message, status, headers = {}) {
  return json({ error: message }, { status, headers })
}

/** 204 with the CORS headers, for a preflight. */
export function preflight() {
  return new Response(null, { status: 204, headers: SHARED_HEADERS })
}

/** The headers of a response, with the body dropped, as HEAD requires. */
export function withoutBody(response) {
  return new Response(null, { status: response.status, headers: response.headers })
}

/** 405 advertising what this endpoint does support, as RFC 9110 requires. */
export function methodNotAllowed(method) {
  return error(
    `Method ${method} is not allowed. Use GET for the documentation, or POST to validate an IBAN.`,
    405,
    { Allow: ALLOWED_METHODS },
  )
}
