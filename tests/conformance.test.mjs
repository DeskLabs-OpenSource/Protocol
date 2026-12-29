import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { check, conforms, pending, proved, requirements, verdict } from '../conformance/check.mjs'
import { CONTEXT, RECEIPT } from '../conformance/lib.mjs'
import connect from '../conformance/reference/peer.mjs'

const profiles = [...new Set(requirements.map((r) => r.profile))]
const path = (p) => fileURLToPath(new URL(p, import.meta.url))

test('todo ID é único, bem formado, e toda exigência tem prova', () => {
  assert.equal(new Set(requirements.map((r) => r.id)).size, requirements.length)
  for (const r of requirements) {
    assert.match(r.id, new RegExp(`^${r.profile.toUpperCase()}-\\d{2}$`))
    assert.ok(['MUST', 'SHOULD'].includes(r.level), r.id)
    assert.ok(['comprovada', 'identidade', 'contrato', 'experimental'].includes(r.class), r.id)
    if (r.proof.by === 'manual') assert.ok(r.proof.how?.length > 20 && !proved.has(r.id), `${r.id}: prova manual sem descrição ou com verificação esquecida`)
    else assert.ok(r.proof.by === 'check' && proved.has(r.id), `${r.id}: sem verificação`)
  }
  for (const id of proved) assert.ok(requirements.some((r) => r.id === id), `verificação sem exigência: ${id}`)
})

for (const profile of profiles) {
  test(`o par de referência cumpre ${profile}`, async () => {
    const report = await check(profile, await connect())
    assert.deepEqual(report.filter((r) => r.status === 'falhou'), [])
    assert.deepEqual(pending(report, 'check'), [])
    assert.equal(verdict(report), 'conforme')
    assert.deepEqual(pending(report, 'manual'), requirements.filter((r) => ['core', profile].includes(r.profile) && r.level === 'MUST' && r.proof.by === 'manual').map((r) => r.id))
  })
}

// sabotagem -> [perfil, IDs que caem]
const sabotages = {
  'bad-manifest': ['core', ['CORE-01', 'CORE-03', 'CORE-08']],
  'open-door': ['core', ['CORE-02']],
  'manifest-needs-version': ['core', ['CORE-03']],
  'bad-error': ['executions', ['CORE-04']],
  'bare-error': ['executions', ['CORE-04', 'EXECUTIONS-03', 'EXECUTIONS-06']],
  'org-from-args': ['core', ['CORE-05']],
  'revoked-accepted': ['core', ['CORE-06']],
  'outside-granted': ['core', ['CORE-07']],
  'undeclared-profile': ['approvals', ['CORE-07']],
  'strict-meta': ['core', ['CORE-08']],
  'bad-envelope': ['events-producer', ['EVENTS-PRODUCER-01']],
  'bad-data': ['events-producer', ['EVENTS-PRODUCER-02']],
  'bad-signature': ['events-producer', ['EVENTS-PRODUCER-03']],
  'resend-new-id': ['events-producer', ['EVENTS-PRODUCER-04']],
  'producer-hop-kept': ['events-producer', ['EVENTS-PRODUCER-05']],
  'personal-subject': ['events-producer', ['EVENTS-PRODUCER-06']],
  'event-dropped': ['events-consumer', ['EVENTS-CONSUMER-01', 'EVENTS-CONSUMER-02', 'EVENTS-CONSUMER-04', 'EVENTS-CONSUMER-05', 'EVENTS-CONSUMER-06', 'EVENTS-CONSUMER-07']],
  'event-dedup-missing': ['events-consumer', ['EVENTS-CONSUMER-02']],
  'unknown-type-rejected': ['events-consumer', ['EVENTS-CONSUMER-03']],
  'strict-envelope': ['events-consumer', ['EVENTS-CONSUMER-04']],
  'no-tolerance': ['events-consumer', ['EVENTS-CONSUMER-05']],
  'no-signature-check': ['events-consumer', ['EVENTS-CONSUMER-05', 'EVENTS-CONSUMER-06']],
  'first-signature-only': ['events-consumer', ['EVENTS-CONSUMER-07']],
  'id-mismatch-accepted': ['events-consumer', ['EVENTS-CONSUMER-08']],
  'event-hop-ignored': ['events-consumer', ['EVENTS-CONSUMER-09']],
  'foreign-source-accepted': ['events-consumer', ['EVENTS-CONSUMER-10']],
  'bad-receipt': ['actions-receiver', ['01', '02', '03', '04', '10', '12', '13', '19', '20'].map((n) => `ACTIONS-RECEIVER-${n}`)],
  'correlation-lost': ['actions-receiver', ['01', '02', '03', '04', '10', '12', '13', '19', '20'].map((n) => `ACTIONS-RECEIVER-${n}`)],
  'no-dedup': ['actions-receiver', ['ACTIONS-RECEIVER-02', 'ACTIONS-RECEIVER-10', 'ACTIONS-RECEIVER-11', 'ACTIONS-RECEIVER-12', 'ACTIONS-RECEIVER-03']],
  'no-dedup-flag': ['actions-receiver', ['ACTIONS-RECEIVER-02', 'ACTIONS-RECEIVER-10']],
  'conflict-ignored': ['actions-receiver', ['ACTIONS-RECEIVER-03']],
  'key-per-tool': ['actions-receiver', ['ACTIONS-RECEIVER-03']],
  'conflict-with-receipt': ['actions-receiver', ['ACTIONS-RECEIVER-03']],
  'expiry-first': ['actions-receiver', ['ACTIONS-RECEIVER-10']],
  'refusal-not-kept': ['actions-receiver', ['ACTIONS-RECEIVER-19']],
  'any-input': ['actions-receiver', ['ACTIONS-RECEIVER-20']],
  'receipt-lookup-broken': ['actions-receiver', ['03', '04', '05', '12', '13', '19'].map((n) => `ACTIONS-RECEIVER-${n}`)],
  'absence-is-error': ['actions-receiver', ['ACTIONS-RECEIVER-05', 'ACTIONS-RECEIVER-13']],
  'any-version': ['actions-receiver', ['ACTIONS-RECEIVER-06']],
  'no-hop-limit': ['actions-receiver', ['ACTIONS-RECEIVER-07']],
  'header-ignored': ['actions-receiver', ['ACTIONS-RECEIVER-08']],
  'expiry-ignored': ['actions-receiver', ['ACTIONS-RECEIVER-09']],
  'precondition-first': ['actions-receiver', ['ACTIONS-RECEIVER-02', 'ACTIONS-RECEIVER-10']],
  'late-reservation': ['actions-receiver', ['ACTIONS-RECEIVER-11']],
  'uncertain-as-failure': ['actions-receiver', ['ACTIONS-RECEIVER-12']],
  'blind-retry': ['actions-receiver', ['ACTIONS-RECEIVER-12']],
  'leaky-receipt': ['actions-receiver', ['ACTIONS-RECEIVER-13']],
  'short-ttl': ['actions-receiver', ['ACTIONS-RECEIVER-14']],
  'context-required': ['actions-receiver', ['ACTIONS-RECEIVER-15']],
  'caller-no-context': ['actions-caller', ['ACTIONS-CALLER-01']],
  'caller-no-header': ['actions-caller', ['ACTIONS-CALLER-02']],
  'caller-new-key': ['actions-caller', ['ACTIONS-CALLER-03', 'ACTIONS-CALLER-04', 'ACTIONS-CALLER-10']],
  'caller-blind-retry': ['actions-caller', ['ACTIONS-CALLER-04']],
  'caller-unknown-as-failure': ['actions-caller', ['ACTIONS-CALLER-05']],
  'caller-trusts-absence': ['actions-caller', ['ACTIONS-CALLER-10']],
  'caller-refusal-ends': ['actions-caller', ['ACTIONS-CALLER-10']],
  'caller-hop-reset': ['actions-caller', ['ACTIONS-CALLER-06']],
  'caller-needs-protocol': ['actions-caller', ['ACTIONS-CALLER-07']],
  'execution-correlation-lost': ['executions', ['EXECUTIONS-01']],
  'duplicate-execution': ['executions', ['EXECUTIONS-02']],
  'missing-is-internal': ['executions', ['EXECUTIONS-03', 'EXECUTIONS-06']],
  'cancel-ignored': ['executions', ['EXECUTIONS-04']],
  'terminal-changes': ['executions', ['EXECUTIONS-05']],
  'leaky-execution': ['executions', ['EXECUTIONS-06']],
  'memory-only': ['executions', ['EXECUTIONS-07']],
  'auto-approve': ['approvals', ['APPROVALS-01', 'APPROVALS-04', 'APPROVALS-05']],
  'hash-ignored': ['approvals', ['APPROVALS-02']],
  'past-deadline-accepted': ['approvals', ['APPROVALS-03']],
  'timeout-approves': ['approvals', ['APPROVALS-04']],
  'decision-overwritten': ['approvals', ['APPROVALS-05']],
  'orphan-child': ['delegation', ['DELEGATION-02']],
  'budget-inflated': ['delegation', ['DELEGATION-03']],
}
for (const [sabotage, [profile, expected]] of Object.entries(sabotages)) {
  test(`sabotagem ${sabotage} derruba ${expected.join(', ')}`, async () => {
    const failed = (await check(profile, await connect({ sabotage }))).filter((r) => r.status === 'falhou').map((r) => r.id)
    assert.deepEqual(failed.sort(), [...expected].sort())
  })
}

test('toda exigência verificável é derrubada por alguma sabotagem', () => {
  const hit = new Set(Object.values(sabotages).flatMap(([, ids]) => ids))
  hit.add('DELEGATION-01') // mesma guarda de ACTIONS-RECEIVER-07, conferida no teste seguinte
  assert.deepEqual([...proved].filter((id) => !hit.has(id)), [])
})

test('sem teto de saltos, a delegação também cai', async () => {
  const failed = (await check('delegation', await connect({ sabotage: 'no-hop-limit' }))).filter((r) => r.status === 'falhou').map((r) => r.id)
  assert.deepEqual(failed, ['DELEGATION-01'])
})

test('adaptador vazio não passa por conforme', async () => {
  const report = await check('actions-receiver', {})
  assert.ok(report.every((r) => r.status === 'não medido'))
  assert.equal(verdict(report), 'incompleto')
})

test('quem só responde ao manifesto fica incompleto, e não conforme', async () => {
  for (const profile of profiles.filter((p) => p !== 'core')) {
    const { callTool, credentials } = await connect()
    const report = await check(profile, { credentials, callTool: (name, ...rest) => (name === 'desklabs_get_manifest' ? callTool(name, ...rest) : { isError: true, content: [] }) })
    assert.equal(conforms(report), false, profile)
    assert.ok(pending(report, 'check').length > 0 || verdict(report) === 'não conforme', profile)
  }
})

test('desistir vale depois de vencer o expires_at enviado e consultar de novo', async () => {
  const caller = (wait) => async (peer) => {
    const expires = Date.now() + 40, idempotency_key = randomUUID()
    const context = { idempotency_key, expires_at: new Date(expires).toISOString() }
    try { await peer.callTool('test_action', {}, { meta: { [CONTEXT]: context } }) } catch { /* resposta perdida */ }
    if (wait) await sleep(expires - Date.now() + 5)
    const { structuredContent } = await peer.callTool('desklabs_get_receipt', { idempotency_key })
    return { outcome: structuredContent.absence_is_proof ? 'not_applied' : 'unknown' }
  }
  const status = async (wait) => (await check('actions-caller', { runAction: caller(wait) })).find((r) => r.id === 'ACTIONS-CALLER-10').status
  assert.equal(await status(true), 'passou')
  assert.equal(await status(false), 'falhou')
})

test('caso que o produto não tem é declarado com false, e não fica pendente', async () => {
  const peer = await connect()
  const report = await check('actions-receiver', { ...peer, uncertainAction: false, otherAction: false, action: { ...peer.action, exclusive: false } })
  assert.equal(verdict(report), 'conforme')
  assert.equal(report.find((r) => r.id === 'ACTIONS-RECEIVER-12').status, 'não se aplica')
  assert.equal(verdict(await check('events-consumer', { ...peer, deliverEvent: false })), 'incompleto') // só os casos opcionais aceitam false
})

test('quem chama declara o recurso que espera no recibo e que não age por mensagem recebida', async () => {
  const peer = await connect(), seen = []
  // Um chamador que só conclui sabendo qual registro nasceu.
  const runAction = (outside, options) => peer.runAction({ callTool: async (name, ...rest) => {
    const result = await outside.callTool(name, ...rest), receipt = result.structuredContent?.receipt ?? result._meta?.[RECEIPT]
    if (receipt) { seen.push(receipt.resource?.id); if (!receipt.resource) receipt.outcome = 'unknown' }
    return result
  } }, options)
  const status = async (target, id) => (await check('actions-caller', { ...peer, runAction, ...target })).find((r) => r.id === id).status
  assert.equal(await status({}, 'ACTIONS-CALLER-03'), 'falhou')
  assert.equal(await status({ callerResource: { type: 'slot', id: 's-1' } }, 'ACTIONS-CALLER-03'), 'passou')
  assert.equal(await status({ callerResource: { type: 'slot', id: 's-1' } }, 'ACTIONS-CALLER-05'), 'passou')
  assert.ok(seen.includes('s-1') && seen.includes(undefined))
  assert.equal(await status({ causedActions: false }, 'ACTIONS-CALLER-06'), 'não se aplica')
  assert.equal(await status({}, 'ACTIONS-CALLER-06'), 'passou')
})

test('produto que recusa tudo só passa na recusa sem credencial', async () => {
  const report = await check('core', { callTool: async () => ({ httpStatus: 401 }), credentials: ['none'] })
  assert.deepEqual(report.filter((r) => r.status === 'passou').map((r) => r.id), ['CORE-02'])
})

test('a linha de comando sai com 0, 1, 2 e 3', () => {
  const run = (...args) => spawnSync(process.execPath, [path('../conformance/check.mjs'), ...args], { encoding: 'utf8' })
  const good = run('--profile', 'core', '--target', path('../conformance/reference/peer.mjs'), '--json')
  assert.equal(good.status, 0, good.stderr)
  assert.equal(JSON.parse(good.stdout).conforms, true)
  assert.equal(run('--profile', 'core', '--target', path('fixtures/peer-revoked-accepted.mjs')).status, 1)
  const partial = run('--profile', 'events-consumer', '--target', path('fixtures/peer-manifest-only.mjs'), '--json')
  assert.equal(partial.status, 3)
  const { conforms: ok, verdict: word, pending: left, manual } = JSON.parse(partial.stdout)
  assert.deepEqual([ok, word, left.includes('EVENTS-CONSUMER-06'), manual.includes('EVENTS-CONSUMER-11')], [false, 'incompleto', true, true])
  assert.equal(run('--profile', 'nada', '--target', path('../conformance/reference/peer.mjs')).status, 2)
  assert.equal(run().status, 2)
})
