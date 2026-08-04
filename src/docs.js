/**
 * The func.live documentation object, served on GET.
 *
 * The reason codes are interpolated from REASONS rather than retyped, so the
 * published list cannot fall out of step with the ones the validator actually
 * returns. `test/worker.test.js` additionally asserts that the documented
 * example validates, so the sample shown on the function's page cannot rot.
 */

import { REASONS } from './iban.js'

const reasonCodes = Object.values(REASONS).join(', ')

export const docs = {
  name: 'validateIban',
  description:
    'Validates an International Bank Account Number (IBAN) against the ISO 13616 registry: country code, length, per-country account number structure, and the ISO 7064 mod-97-10 check digits. Accepts spaces and lowercase. Returns a structured verdict with a reason code when validation fails. Checks structural validity only: it cannot confirm that an account actually exists.',
  input: {
    type: 'string',
    description: 'The IBAN to validate, with or without spaces, in any case',
    example: 'GB29 NWBK 6016 1331 9268 19',
  },
  output: {
    type: 'object',
    description:
      'Always contains the boolean "valid", so output.valid can be used on its own as a yes or no. ' +
      'When valid, also returns countryCode, checkDigits, bban (the country-specific account number) ' +
      'and the canonically formatted IBAN. When invalid, returns a machine-readable "reason" ' +
      `(one of: ${reasonCodes}) and a human-readable "message".`,
    example: {
      valid: true,
      countryCode: 'GB',
      checkDigits: '29',
      bban: 'NWBK60161331926819',
      formatted: 'GB29 NWBK 6016 1331 9268 19',
    },
  },
}
