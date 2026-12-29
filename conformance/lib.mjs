import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import Ajv from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'

export const SCHEMAS = new URL('../schemas/', import.meta.url)
export const URN = 'urn:desklabs:protocol:0.1:'
export const CONTEXT = 'desklabs.protocol/context'
export const RECEIPT = 'desklabs.protocol/receipt'
export const ERROR = 'desklabs.protocol/error'

export const json = (url) => JSON.parse(readFileSync(url, 'utf8'))
export const files = (dir) =>
  readdirSync(dir, { recursive: true }).map((f) => f.split('\\').join('/')).filter((f) => f.endsWith('.json')).sort()

export const sums = (dir) =>
  files(dir).map((f) => `${createHash('sha256').update(readFileSync(new URL(f, dir))).digest('hex')}  ${f}\n`).join('')

export function loadSchemas(dir = SCHEMAS) {
  return files(dir).filter((f) => f.endsWith('.schema.json')).map((f) => ({ file: f, schema: json(new URL(f, dir)) }))
}

export function createAjv(dir = SCHEMAS, options = {}) {
  const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false, strictTypes: false, ...options })
  addFormats(ajv)
  for (const { schema } of loadSchemas(dir)) ajv.addSchema(schema)
  return ajv
}

const ajv = createAjv()
export const codes = new Map(json(new URL('errors/codes.json', SCHEMAS)).codes.map((c) => [c.code, c]))
export const catalog = new Map(json(new URL('events/catalog.json', SCHEMAS)).types.map((t) => [t.type, t]))

/** Lista de violações; vazia quando o valor é válido. */
export function violations(name, value) {
  const validate = ajv.getSchema(name.startsWith('urn:') ? name : URN + name)
  if (!validate) throw new Error(`schema desconhecido: ${name}`)
  return validate(value) ? [] : validate.errors.filter((e) => e.keyword !== 'if').map((e) => `${e.instancePath || '/'} ${e.message}`)
}

/** Envelope e data. Tipo fora do catálogo valida só o envelope. */
export function eventViolations(event) {
  const problems = violations('event', event)
  const known = catalog.get(event?.type)
  if (!known) return problems
  if (event.dataschema !== known.data_schema) problems.push(`/dataschema não é ${known.data_schema}`)
  return [...problems, ...violations(known.data_schema, event.data).map((p) => `/data${p}`)]
}

/** Em 0.y a linha é 0.y; a partir de 1.0 é o número maior. O último número nunca conta. */
export function versionLine(version) {
  const m = /^(\d+)\.(\d+)(\.\d+)?$/.exec(version ?? '')
  return m ? (m[1] === '0' ? `0.${m[2]}` : m[1]) : null
}
export const accepts = (compatible, version) =>
  versionLine(version) !== null && compatible.some((v) => versionLine(v) === versionLine(version))

const mac = (secret, id, timestamp, body) =>
  createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64')).update(`${id}.${timestamp}.${body}`).digest()

export const sign = (secret, id, timestamp, body) => `v1,${mac(secret, id, timestamp, body).toString('base64')}`

export function verify({ secret, id, timestamp, signature, body, now, tolerance = 300 }) {
  if (!/^\d+$/.test(timestamp ?? '') || Math.abs(now - Number(timestamp)) > tolerance) return false
  const expected = mac(secret, id, timestamp, body)
  return (signature ?? '').split(' ').some((part) => {
    const [scheme, value] = part.split(',')
    const got = Buffer.from(value ?? '', 'base64')
    return scheme === 'v1' && got.length === expected.length && timingSafeEqual(got, expected)
  })
}

export const contentHash = (content) => `sha256:${createHash('sha256').update(content, 'utf8').digest('hex')}`
