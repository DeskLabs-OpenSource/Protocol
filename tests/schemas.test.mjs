import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test, { mock } from 'node:test'
import { Webhook } from 'standardwebhooks'
import { SCHEMAS, URN, accepts, catalog, codes, contentHash, createAjv, eventViolations, files, json, loadSchemas, sign, sums, verify, violations } from '../conformance/lib.mjs'

const root = new URL('../', import.meta.url)
const read = (dir) => files(new URL(dir, root)).map((f) => ({ file: f, ...json(new URL(`${dir}${f}`, root)) }))
const schemas = loadSchemas()
const valid = read('examples/valid/'), invalid = read('examples/invalid/')
const ajv = createAjv()
const ids = new Set(json(new URL('conformance/requirements.json', root)).requirements.map((r) => r.id))
const markdown = (dir) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith('.md')).map((f) => dir + f)

test('todo schema é 2020-12, tem $id da linha e resolve as referências', () => {
  for (const { file, schema } of schemas) {
    assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema', file)
    assert.ok(schema.$id.startsWith(URN), file)
    assert.equal(typeof ajv.getSchema(schema.$id), 'function', file) // compila: $ref quebrada lança aqui
  }
  assert.equal(new Set(schemas.map((s) => s.schema.$id)).size, schemas.length)
})

test('SOMAS confere com os arquivos', () => {
  for (const dir of [SCHEMAS, new URL('compatibility/frozen/0.1.0/', root)]) {
    assert.equal(readFileSync(new URL('SOMAS', dir), 'utf8'), sums(dir), `rode npm run somas (${dir.pathname})`)
  }
})

test('id e instante são recusados mesmo por validador que trata format como anotação', () => {
  const loose = createAjv(SCHEMAS, { validateFormats: false })
  const id = '8e03978e-40d5-43e8-bc93-6894a57f9324'
  const refuses = (name, value) => assert.equal(loose.getSchema(URN + name)(value), false, `${name} aceitou ${JSON.stringify(value)}`)
  for (const [name, field] of [['get-receipt.input', 'idempotency_key'], ['get-execution.input', 'execution_id'], ['cancel-execution.input', 'execution_id'], ['get-approval.input', 'approval_id']]) {
    assert.ok(loose.getSchema(URN + name)({ [field]: id }), name)
    refuses(name, { [field]: id.toUpperCase() })
    refuses(name, { [field]: 'lixo' })
  }
  const { value } = valid.find((x) => x.file === 'request-approval.input.json')
  for (const ok of ['2026-12-29T14:31:02Z', '2026-12-29T14:31:02.123Z']) assert.ok(loose.getSchema(`${URN}request-approval.input`)({ ...value, expires_at: ok }), ok)
  for (const expires_at of ['amanhãZ', '2026-12-29T14:31:02-03:00', '2026-13-29T14:31:02Z']) refuses('request-approval.input', { ...value, expires_at })
})

test('catálogo de eventos e schemas de data se correspondem', () => {
  const data = schemas.map((s) => s.schema.$id).filter((id) => id.startsWith(`${URN}event.`))
  assert.deepEqual([...catalog.values()].map((t) => t.data_schema).sort(), data.sort())
  for (const t of catalog.values()) {
    assert.equal(t.data_schema, `${URN}event.${t.type.replace(/^desklabs\./, '')}`)
    assert.ok(t.emitter, `${t.type} não diz quem emite`)
  }
})

test('códigos de erro usam só valores do vocabulário', () => {
  for (const { code, status, retry, outcome } of codes.values()) {
    assert.deepEqual(violations('error', { type: `${URN}error:${code}`, title: code, status, code, retry, outcome }), [], code)
    if (retry === 'never' && outcome === 'unknown') assert.equal(code, 'canceled')
  }
})

const check = ({ schema, value }) => (schema === `${URN}event` ? eventViolations(value) : violations(schema, value))
test('exemplos válidos passam', () => { for (const x of valid) assert.deepEqual(check(x), [], x.file) })

test('cada exemplo inválido falha só pelo motivo declarado', () => {
  for (const x of invalid) {
    assert.ok(x.why?.length > 10, `${x.file} não diz por quê`)
    const inData = x.schema === `${URN}event` && x.fails_at.startsWith('/data')
    if (inData) assert.deepEqual(violations('event', x.value), [], x.file)
    const validate = ajv.getSchema(inData ? x.value.dataschema : x.schema)
    assert.equal(validate(inData ? x.value.data : x.value), false, `${x.file} passou`)
    const found = validate.errors.filter((e) => e.keyword !== 'if').map((e) => [(inData ? '/data' : '') + e.instancePath, e.keyword])
    assert.deepEqual(found, [[x.fails_at, x.fails_on]], x.file)
  }
})

test('todo schema tem exemplo válido e, fora os eventos, um inválido', () => {
  const used = new Set(valid.map((x) => x.schema)), refused = new Set(invalid.map((x) => x.schema))
  const events = new Set(valid.filter((x) => x.schema === `${URN}event`).map((x) => x.value.dataschema))
  for (const id of schemas.map((s) => s.schema.$id).filter((i) => i !== `${URN}types`)) {
    if (id.startsWith(`${URN}event.`)) assert.ok(events.has(id), `sem exemplo de ${id}`)
    else assert.ok(used.has(id) && refused.has(id), `faltam exemplos de ${id}`)
  }
})

test('capacidade de agenda nos exemplos usa nome do catálogo', () => {
  const spec = readFileSync(new URL('specs/06-vinculo.md', root), 'utf8')
  const listed = [...spec.matchAll(/^\| `([a-z_]+\.[a-z_]+)` \|/gm)].map((m) => m[1])
  assert.deepEqual(listed, ['appointments.book', 'appointments.check_and_book', 'appointments.reschedule'])
  const used = valid.filter((x) => x.schema === `${URN}manifest`).flatMap((x) => x.value.capabilities).filter((c) => c.kind === 'action').map((c) => c.name)
  assert.deepEqual([...new Set(used)].sort(), listed)
})

test('o hash de conteúdo dos exemplos confere', () => {
  const { value } = valid.find((x) => x.file === 'request-approval.input.json')
  assert.equal(value.content_hash, contentHash(value.content))
})

test('ferramentas: schemas existem, dicas completas e entrada no subconjunto plano', () => {
  const top = new Set(['$schema', '$id', 'title', 'description', 'type', 'required', 'properties'])
  const field = new Set(['type', 'description', 'title', 'format', 'minLength', 'maxLength', 'enum', 'items'])
  const served = { [`${URN}types#/$defs/uuid`]: { type: 'string', format: 'uuid' }, [`${URN}types#/$defs/timestamp`]: { type: 'string', format: 'date-time' } } // troca descrita em mcp/README.md
  for (const tool of json(new URL('mcp/tools.json', root)).tools) {
    assert.ok(ajv.getSchema(tool.output_schema), tool.name)
    assert.deepEqual(Object.keys(tool.annotations).sort(), ['destructiveHint', 'idempotentHint', 'openWorldHint', 'readOnlyHint'])
    const { schema } = schemas.find((s) => s.schema.$id === tool.input_schema)
    assert.deepEqual(Object.keys(schema).filter((k) => !top.has(k)), [], tool.name)
    for (const [name, { $ref, ...own }] of Object.entries(schema.properties)) {
      const f = $ref ? { ...served[$ref], ...own } : own
      assert.deepEqual(Object.keys(f).filter((k) => !field.has(k)), [], `${tool.name}.${name}`)
      assert.ok(f.type === 'string' || (f.type === 'array' && f.items.type === 'string'), `${tool.name}.${name} não é plano`)
    }
  }
})

const { vectors, tolerance_seconds: tolerance } = json(new URL('conformance/vectors/signatures.json', root))
for (const v of vectors) {
  test(`assinatura ${v.name}: ${v.expect} (${v.why})`, () => {
    const expected = v.expect === 'accept'
    assert.equal(verify({ ...v, tolerance }), expected, 'verificador do repositório')
    mock.timers.enable({ apis: ['Date'], now: v.now * 1000 })
    try { // a biblioteca oficial precisa concordar com o vetor
      const official = () => new Webhook(v.secret).verify(v.body, { 'webhook-id': v.id, 'webhook-timestamp': v.timestamp, 'webhook-signature': v.signature })
      if (expected) assert.doesNotThrow(official)
      else assert.throws(official)
    } finally { mock.timers.reset() }
  })
}

test('a assinatura gerada aqui é a da biblioteca oficial', () => {
  const [v] = vectors
  assert.equal(sign(v.secret, v.id, v.timestamp, v.body), new Webhook(v.secret).sign(v.id, new Date(v.now * 1000), v.body))
  assert.deepEqual(eventViolations(JSON.parse(v.body)), [])
})

test('negociação de versão segue os vetores', () => {
  for (const v of json(new URL('conformance/vectors/versions.json', root)).vectors) assert.equal(accepts(v.compatible, v.requested), v.accepted, JSON.stringify(v))
})

test('todo caminho citado em Markdown existe', () => {
  const docs = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'SECURITY.md', 'GOVERNANCE.md', ...['specs/', 'mcp/', 'compatibility/', 'conformance/', 'decisions/'].flatMap((d) => markdown(d))]
  for (const doc of docs) {
    const text = readFileSync(new URL(doc, root), 'utf8')
    for (const [, target] of text.matchAll(/\]\((?!https?:)([^)#]+)(?:#[^)]*)?\)/g)) assert.doesNotThrow(() => readFileSync(new URL(target, new URL(doc, root))), `${doc} cita ${target}`)
    for (const [id] of text.matchAll(/\b(?:CORE|EVENTS-PRODUCER|EVENTS-CONSUMER|ACTIONS-RECEIVER|ACTIONS-CALLER|EXECUTIONS|APPROVALS|DELEGATION)-\d{2}\b/g)) assert.ok(ids.has(id), `${doc} cita ${id}`)
  }
})
