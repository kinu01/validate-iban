/**
 * Cloudflare Worker entry point.
 *
 * One URL serves both halves of the func.live contract:
 *   GET  returns the documentation object
 *   POST reads { "input": "<iban>" } and returns { "output": <result> }
 *
 * Routing only. Validation lives in ../iban.js, request parsing in ./http/body.js,
 * and response construction in ./http/responses.js.
 */

import { validateIban } from './iban.js'
import { docs } from './docs.js'
import { readInput } from './http/body.js'
import { error, json, methodNotAllowed, preflight, withoutBody } from './http/responses.js'

async function handlePost(request) {
  const body = await readInput(request)

  if (!body.ok) {
    return error(body.message, body.status)
  }

  return json({ output: validateIban(body.input) })
}

async function route(request) {
  switch (request.method) {
    case 'OPTIONS':
      return preflight()

    case 'GET':
      return json(docs)

    case 'HEAD':
      return withoutBody(json(docs))

    case 'POST':
      return handlePost(request)

    default:
      return methodNotAllowed(request.method)
  }
}

export default {
  async fetch(request) {
    try {
      return await route(request)
    } catch {
      // Nothing below is expected to throw, so reaching here means an
      // assumption broke. Answering in the documented shape, with the CORS
      // headers attached, keeps a browser caller able to read the failure
      // instead of seeing an opaque cross-origin error. The cause is
      // deliberately not echoed back: it would be about this service, not
      // about the caller's request.
      return error('The request could not be processed.', 500)
    }
  },
}
