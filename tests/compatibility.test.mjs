import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { compareDirs } from '../compatibility/compare.mjs'
import { ERROR, RECEIPT, SCHEMAS, accepts, catalog, json, violations } from '../conformance/lib.mjs'
import connect from '../conformance/reference/peer.mjs'

const root = new URL('../', import.meta.url)
const frozen = new URL('compatibility/frozen/0.1.0/', root)

test('os schemas atuais são compatíveis com a cópia congelada de 0.1.0', () => assert.deepEqual(compareDirs(frozen, SCHEMAS), []))

/** Copia os schemas, altera um arquivo e devolve as quebras encontradas. */
function mutate(file, change) {
  const dir = mkdtempSync(join(tmpdir(), 'protocolo-'))
  try {
    cpSync(SCHEMAS, dir, { recursive: true })
    const path = join(dir, file), value = JSON.parse(readFileSync(path, 'utf8'))
    change(value)
    writeFileSync(path, JSON.stringify(value))
    return compareDirs(frozen, pathToFileURL(`${dir}/`))
  } finally { rmSync(dir, { recursive: true }) }
}
const receipt = 'commands/receipt.schema.json', types = 'common/types.schema.json'
const passes = {
  'campo opcional novo': [receipt, (s) => { s.properties.note = { type: 'string' } }],
  'descrição nova': [receipt, (s) => { s.description = 'outra'; s.properties.deduplicated.description = 'outra' }],
  'tipo comum novo': [types, (s) => { s.$defs.color = { type: 'string' } }],
  'evento novo no catálogo': ['events/catalog.json', (c) => { c.types.push({ type: 'desklabs.new.fact.v1', data_schema: 'urn:x' }) }],
  'código de erro novo': ['errors/codes.json', (c) => { c.codes.push({ code: 'new_code' }) }],
}
const fails = {
  'campo removido': [receipt, (s) => { delete s.properties.resource }],
  'campo renomeado': [receipt, (s) => { s.properties.target = s.properties.resource; delete s.properties.resource }],
  'novo obrigatório': [receipt, (s) => { s.required.push('resource') }],
  'obrigatório que virou opcional': [receipt, (s) => { s.required.pop() }],
  'enum estreitado': [types, (s) => { s.$defs.outcome.enum.pop() }],
  'enum alargado': [types, (s) => { s.$defs.outcome.enum.push('maybe') }],
  'limite estreitado': [types, (s) => { s.$defs.product.maxLength = 10 }],
  'restrição nova': [receipt, (s) => { s.additionalProperties = false }],
  'tipo trocado': [receipt, (s) => { s.properties.deduplicated.type = 'string' }],
  'regra condicional alterada': [receipt, (s) => { s.allOf.pop() }],
  'evento removido': ['events/catalog.json', (c) => { c.types.pop() }],
  'retry de um código alterado': ['errors/codes.json', (c) => { c.codes[0].retry = 'never' }],
}
for (const [name, args] of Object.entries(passes)) test(`passa: ${name}`, () => assert.deepEqual(mutate(...args), []))
for (const [name, args] of Object.entries(fails)) test(`reprova: ${name}`, () => assert.notDeepEqual(mutate(...args), []))

const old = json(new URL('compatibility/fixtures/old-pair.json', root)), future = json(new URL('compatibility/fixtures/future-pair.json', root))
const send = async (peer, { name, arguments: args, _meta }) => peer.callTool(name, args, { meta: _meta })

test('par antigo: chamador sem contexto é atendido e receptor sem protocolo não vira falha', async () => {
  const peer = await connect()
  const result = await send(peer, old.caller.request)
  assert.ok(!result.isError && !result._meta?.[RECEIPT])
  const { outcome } = await peer.runAction({ callTool: async (name) => (name.startsWith('desklabs_') ? { isError: true, content: [] } : old.receiver.result) })
  assert.equal(outcome, 'applied')
})

test('par futuro: mesma linha é atendida, outra linha é recusada sem efeito', async () => {
  const peer = await connect()
  const same = await send(peer, future.same_line.request)
  assert.equal(same._meta[RECEIPT].outcome, 'applied')
  const before = await peer.action.effects()
  const next = await send(peer, future.next_line.request)
  assert.equal(next._meta[ERROR].code, future.next_line.expect.error)
  assert.equal(await peer.action.effects(), before)
})

test('manifesto e evento futuros são lidos por quem fala 0.1.0', () => {
  const { manifest, event } = future
  assert.deepEqual(violations('manifest', manifest.value), [])
  assert.ok(accepts(manifest.value.protocol.compatible, manifest.expect.accepts))
  assert.deepEqual(violations('event', event.value), [])
  assert.equal(catalog.has(event.value.type), event.expect.known)
})
