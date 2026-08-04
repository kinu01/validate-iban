/**
 * ISO 13616 registry data. Data only: no logic, no imports, no derived values.
 *
 * Per country:
 *   length  total IBAN length, including the country code and check digits
 *   bban    account number structure in the registry's own notation
 *   example the registry's illustrative IBAN
 *
 * Keeping the published notation verbatim means this file stays diffable
 * against the source document, and every row carries its own test vector.
 * `test/registry.test.js` checks each example against its own compiled pattern
 * and against the checksum, and cross-checks each declared length against the
 * length its notation implies.
 *
 * Not listed here, deliberately:
 *
 * - The French overseas territories and collectivities (Guadeloupe, Martinique,
 *   Reunion, French Guiana, Mayotte, Saint Pierre and Miquelon, New Caledonia,
 *   French Polynesia, Wallis and Futuna, the French Southern Territories, Saint
 *   Barthelemy, Saint Martin). They have their own ISO 3166 codes but their
 *   IBANs are issued under the FR prefix, so `GP…` or `RE…` is not an IBAN any
 *   bank can produce and must not validate.
 * - Countries operating national account-number schemes that are not in the ISO
 *   registry (Algeria, Angola, Cape Verde, Iran, Mozambique and others). They
 *   are sometimes called IBANs locally, but there is no registered structure to
 *   validate against, so a yes from this function would be meaningless.
 */

export const countries = {
  AD: { length: 24, bban: '4!n4!n12!c', example: 'AD1200012030200359100100' },
  AE: { length: 23, bban: '3!n16!n', example: 'AE070331234567890123456' },
  AL: { length: 28, bban: '8!n16!c', example: 'AL47212110090000000235698741' },
  AT: { length: 20, bban: '5!n11!n', example: 'AT611904300234573201' },
  AZ: { length: 28, bban: '4!a20!c', example: 'AZ21NABZ00000000137010001944' },
  BA: { length: 20, bban: '3!n3!n8!n2!n', example: 'BA391290079401028494' },
  BE: { length: 16, bban: '3!n7!n2!n', example: 'BE68539007547034' },
  BG: { length: 22, bban: '4!a4!n2!n8!c', example: 'BG80BNBG96611020345678' },
  BH: { length: 22, bban: '4!a14!c', example: 'BH67BMAG00001299123456' },
  BI: { length: 27, bban: '5!n5!n11!n2!n', example: 'BI1320001100010000123456789' },
  BR: { length: 29, bban: '8!n5!n10!n1!a1!c', example: 'BR9700360305000010009795493P1' },
  BY: { length: 28, bban: '4!c4!n16!c', example: 'BY13NBRB3600900000002Z00AB00' },
  CH: { length: 21, bban: '5!n12!c', example: 'CH9300762011623852957' },
  CR: { length: 22, bban: '4!n14!n', example: 'CR05015202001026284066' },
  CY: { length: 28, bban: '3!n5!n16!c', example: 'CY17002001280000001200527600' },
  CZ: { length: 24, bban: '4!n6!n10!n', example: 'CZ6508000000192000145399' },
  DE: { length: 22, bban: '8!n10!n', example: 'DE89370400440532013000' },
  DJ: { length: 27, bban: '5!n5!n11!n2!n', example: 'DJ2110002010010409943020008' },
  DK: { length: 18, bban: '4!n9!n1!n', example: 'DK5000400440116243' },
  DO: { length: 28, bban: '4!c20!n', example: 'DO28BAGR00000001212453611324' },
  EE: { length: 20, bban: '2!n2!n11!n1!n', example: 'EE382200221020145685' },
  EG: { length: 29, bban: '4!n4!n17!n', example: 'EG380019000500000000263180002' },
  ES: { length: 24, bban: '4!n4!n1!n1!n10!n', example: 'ES9121000418450200051332' },
  FI: { length: 18, bban: '3!n11!n', example: 'FI2112345600000785' },
  FK: { length: 18, bban: '2!a12!n', example: 'FK12SC987654321098' },
  FO: { length: 18, bban: '4!n9!n1!n', example: 'FO6264600001631634' },
  FR: { length: 27, bban: '5!n5!n11!c2!n', example: 'FR1420041010050500013M02606' },
  GB: { length: 22, bban: '4!a6!n8!n', example: 'GB29NWBK60161331926819' },
  GE: { length: 22, bban: '2!a16!n', example: 'GE29NB0000000101904917' },
  GI: { length: 23, bban: '4!a15!c', example: 'GI75NWBK000000007099453' },
  GL: { length: 18, bban: '4!n9!n1!n', example: 'GL8964710001000206' },
  GR: { length: 27, bban: '3!n4!n16!c', example: 'GR1601101250000000012300695' },
  GT: { length: 28, bban: '4!c20!c', example: 'GT82TRAJ01020000001210029690' },
  HN: { length: 28, bban: '4!a20!n', example: 'HN54PISA00000000000000123124' },
  HR: { length: 21, bban: '7!n10!n', example: 'HR1210010051863000160' },
  HU: { length: 28, bban: '3!n4!n1!n15!n1!n', example: 'HU42117730161111101800000000' },
  IE: { length: 22, bban: '4!a6!n8!n', example: 'IE29AIBK93115212345678' },
  IL: { length: 23, bban: '3!n3!n13!n', example: 'IL620108000000099999999' },
  IQ: { length: 23, bban: '4!a3!n12!n', example: 'IQ98NBIQ850123456789012' },
  IS: { length: 26, bban: '4!n2!n6!n10!n', example: 'IS140159260076545510730339' },
  IT: { length: 27, bban: '1!a5!n5!n12!c', example: 'IT60X0542811101000000123456' },
  JO: { length: 30, bban: '4!a4!n18!c', example: 'JO94CBJO0010000000000131000302' },
  KW: { length: 30, bban: '4!a22!c', example: 'KW81CBKU0000000000001234560101' },
  KZ: { length: 20, bban: '3!n13!c', example: 'KZ86125KZT5004100100' },
  LB: { length: 28, bban: '4!n20!c', example: 'LB62099900000001001901229114' },
  LC: { length: 32, bban: '4!a24!c', example: 'LC55HEMM000100010012001200023015' },
  LI: { length: 21, bban: '5!n12!c', example: 'LI21088100002324013AA' },
  LT: { length: 20, bban: '5!n11!n', example: 'LT121000011101001000' },
  LU: { length: 20, bban: '3!n13!c', example: 'LU280019400644750000' },
  LV: { length: 21, bban: '4!a13!c', example: 'LV80BANK0000435195001' },
  LY: { length: 25, bban: '3!n3!n15!n', example: 'LY38021001000000123456789' },
  MC: { length: 27, bban: '5!n5!n11!c2!n', example: 'MC5811222000010123456789030' },
  MD: { length: 24, bban: '2!c18!c', example: 'MD24AG000225100013104168' },
  ME: { length: 22, bban: '3!n13!n2!n', example: 'ME25505000012345678951' },
  MK: { length: 19, bban: '3!n10!c2!n', example: 'MK07250120000058984' },
  MN: { length: 20, bban: '4!n12!n', example: 'MN580050099123456789' },
  MR: { length: 27, bban: '5!n5!n11!n2!n', example: 'MR1300020001010000123456753' },
  MT: { length: 31, bban: '4!a5!n18!c', example: 'MT84MALT011000012345MTLCAST001S' },
  MU: { length: 30, bban: '4!a2!n2!n12!n3!n3!a', example: 'MU17BOMM0101101030300200000MUR' },
  NI: { length: 28, bban: '4!a20!n', example: 'NI79BAMC00000000000003123123' },
  NL: { length: 18, bban: '4!a10!n', example: 'NL91ABNA0417164300' },
  NO: { length: 15, bban: '4!n6!n1!n', example: 'NO9386011117947' },
  OM: { length: 23, bban: '3!n16!c', example: 'OM040280000012345678901' },
  PK: { length: 24, bban: '4!a16!c', example: 'PK36SCBL0000001123456702' },
  PL: { length: 28, bban: '8!n16!n', example: 'PL61109010140000071219812874' },
  PS: { length: 29, bban: '4!a21!c', example: 'PS92PALS000000000400123456702' },
  PT: { length: 25, bban: '4!n4!n11!n2!n', example: 'PT50000201231234567890154' },
  QA: { length: 29, bban: '4!a21!c', example: 'QA58DOHB00001234567890ABCDEFG' },
  RO: { length: 24, bban: '4!a16!c', example: 'RO49AAAA1B31007593840000' },
  RS: { length: 22, bban: '3!n13!n2!n', example: 'RS35260005601001611379' },
  RU: { length: 33, bban: '14!n15!c', example: 'RU0204452560040702810412345678901' },
  SA: { length: 24, bban: '2!n18!c', example: 'SA0380000000608010167519' },
  SC: { length: 31, bban: '4!a2!n2!n16!n3!a', example: 'SC18SSCB11010000000000001497USD' },
  SD: { length: 18, bban: '2!n12!n', example: 'SD8811123456789012' },
  SE: { length: 24, bban: '3!n16!n1!n', example: 'SE4550000000058398257466' },
  SI: { length: 19, bban: '5!n8!n2!n', example: 'SI56263300012039086' },
  SK: { length: 24, bban: '4!n6!n10!n', example: 'SK3112000000198742637541' },
  SM: { length: 27, bban: '1!a5!n5!n12!c', example: 'SM86U0322509800000000270100' },
  SO: { length: 23, bban: '4!n3!n12!n', example: 'SO061000001123123456789' },
  ST: { length: 25, bban: '8!n11!n2!n', example: 'ST68000100010051845310112' },
  SV: { length: 28, bban: '4!a20!n', example: 'SV62CENR00000000000000700025' },
  TL: { length: 23, bban: '3!n14!n2!n', example: 'TL380080012345678910157' },
  TN: { length: 24, bban: '2!n3!n13!n2!n', example: 'TN5910006035183598478831' },
  TR: { length: 26, bban: '5!n1!c16!c', example: 'TR330006100519786457841326' },
  UA: { length: 29, bban: '6!n19!c', example: 'UA213223130000026007233566001' },
  VA: { length: 22, bban: '3!n15!n', example: 'VA59001123000012345678' },
  VG: { length: 24, bban: '4!a16!n', example: 'VG96VPVG0000012345678901' },
  XK: { length: 20, bban: '4!n10!n2!n', example: 'XK051212012345678906' },
  YE: { length: 30, bban: '4!a4!n18!c', example: 'YE20ALMF0000000000001234560101' },
}
