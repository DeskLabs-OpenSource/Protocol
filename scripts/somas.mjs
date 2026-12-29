// Grava schemas/SOMAS (formato do sha256sum). Conferir: cd schemas && shasum -a 256 -c SOMAS
import { writeFileSync } from 'node:fs'
import { SCHEMAS, sums } from '../conformance/lib.mjs'

writeFileSync(new URL('SOMAS', SCHEMAS), sums(SCHEMAS))
