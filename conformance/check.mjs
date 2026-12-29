#!/usr/bin/env node
// Verificador de conformidade contra um par vivo. Uso e interface do adaptador: conformance/README.md
import { randomUUID as uuid } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  CONTEXT, ERROR, RECEIPT, URN, accepts, codes, contentHash, eventViolations, json, sign, verify, versionLine, violations,
} from './lib.mjs'

const VERSION = '0.1.0'
export const { requirements } = json(new URL('requirements.json', import.meta.url))
const vectors = {
  actions: json(new URL('vectors/actions.json', import.meta.url)).vectors,
  events: json(new URL('vectors/events.json', import.meta.url)).vectors,
}

class Failure extends Error {}
class NotMeasured extends Error {}
class NotApplicable extends Error {}
const must = (condition, message) => { if (!condition) throw new Failure(message) }
// Só nestes `false` declara que o produto não tem o caso. Nos demais, a falta é sempre `não medido`.
const OPTIONAL = new Set(['uncertainAction', 'otherAction', 'action.exclusive', 'causedActions'])
const need = (value, name) => {
  if (value === false && OPTIONAL.has(name)) throw new NotApplicable(`o adaptador declara que o produto não tem ${name}`)
  if (value === undefined || value === null || value === false) throw new NotMeasured(`o adaptador não oferece ${name}`)
  return value
}
const clean = (problems, what) => must(problems.length === 0, `${what}: ${problems.join('; ')}`)
const at = (object, path) => path.split('.').reduce((o, k) => o?.[k], object)

const receiptOf = (r) => r?._meta?.[RECEIPT]
const errorOf = (r) => receiptOf(r)?.error ?? r?._meta?.[ERROR]
const codeOf = (r) => errorOf(r)?.code ?? { 401: 'unauthenticated', 403: 'forbidden' }[r?.httpStatus]
const refused = (r) => codeOf(r) !== undefined || r?.isError === true || (r?.httpStatus ?? 200) >= 400

function session(target) {
  const badErrors = []
  let errorsSeen = 0, answers = 0
  const newContext = (patch = {}) => ({
    protocol_version: VERSION, idempotency_key: uuid(), correlation_id: uuid(), hop: 0,
    actor: { product: 'verificador', installation_id: uuid() }, ...patch,
  })
  async function call(name, args, { context, header, credential = 'valid', extraMeta = {} } = {}) {
    const meta = { ...extraMeta, ...(context && { [CONTEXT]: context }) }
    const key = header === undefined ? context?.idempotency_key : header
    const result = await need(target.callTool, 'callTool').call(target, name, args, { meta, headers: key ? { 'idempotency-key': key } : {}, credential })
    answers++
    const error = errorOf(result)
    if (error) {
      errorsSeen++
      const problems = violations('error', error)
      if (!codes.has(error.code)) problems.push(`code fora do catálogo: ${error.code}`)
      if (problems.length) badErrors.push(`${name}: ${problems.join('; ')}`)
    } else if (result?.isError && !receiptOf(result) && (context || name.startsWith('desklabs_'))) badErrors.push(`${name}: isError sem erro do protocolo`)
    return result
  }
  const hasCredential = (name) => { if (!target.credentials?.includes(name)) throw new NotMeasured(`o adaptador não oferece a credencial ${name}`) }
  let manifest
  const getManifest = async () => (manifest ??= (await call('desklabs_get_manifest', {}))?.structuredContent ?? {})
  return { target, call, newContext, hasCredential, getManifest, errors: () => ({ errorsSeen, badErrors, answers }) }
}

const structured = (result, schema) => {
  must(!refused(result), `recusado: ${codeOf(result) ?? 'sem código'}`)
  clean(violations(schema, result?.structuredContent), schema)
  return result.structuredContent
}
const expectCode = (result, ...expected) =>
  must(expected.includes(codeOf(result)), `esperava ${expected.join(' ou ')}, veio ${codeOf(result) ?? 'nenhum erro'}`)

const checks = {
  'CORE-01': async (s) => { structured(await s.call('desklabs_get_manifest', {}), 'manifest') },
  'CORE-02': async (s) => {
    s.hasCredential('none')
    const r = await s.call('desklabs_get_manifest', {}, { credential: 'none' })
    must(refused(r) && !r?.structuredContent, 'devolveu manifesto sem credencial')
  },
  'CORE-03': async (s) => {
    const m = structured(await s.call('desklabs_get_manifest', {}, { context: s.newContext({ protocol_version: '99.0.0' }) }), 'manifest')
    must(accepts(m.protocol.compatible, m.protocol.version), 'compatible não inclui a própria linha')
  },
  'CORE-05': async (s) => {
    const before = (await s.getManifest()).link?.id
    must(before, 'sem manifesto para comparar')
    const r = await s.call('desklabs_get_manifest', { organization_id: uuid(), link_id: uuid() })
    must(refused(r) || r.structuredContent?.link?.id === before, 'o argumento trocou o vínculo')
  },
  'CORE-06': async (s) => {
    s.hasCredential('revoked')
    must(refused(await s.call('desklabs_get_manifest', {}, { credential: 'revoked' })), 'a credencial revogada foi aceita')
  },
  'CORE-07': async (s, profile) => {
    const m = await s.getManifest()
    const outside = (m.capabilities ?? []).map((c) => c.name).filter((n) => !m.link?.granted?.includes(n))
    must(outside.length === 0, `fora de granted: ${outside.join(', ')}`)
    must(m.protocol?.profiles?.includes(profile), `o manifesto não declara o perfil ${profile}`)
  },
  'CORE-08': async (s) => {
    structured(await s.call('desklabs_get_manifest', { future_argument: 'x' }, { context: { ...s.newContext(), future_field: { a: 1 } }, extraMeta: { 'com.example/other': true } }), 'manifest')
  },

  'EVENTS-PRODUCER-01': async (s) => {
    for (const { headers, body } of await capture(s)) {
      clean(violations('event', parse(body)), 'envelope')
      must(/^application\/cloudevents\+json\b/.test(headers['content-type'] ?? ''), `content-type ${headers['content-type']}`)
    }
  },
  'EVENTS-PRODUCER-02': async (s) => { for (const { body } of await capture(s)) clean(eventViolations(parse(body)).filter((p) => p.startsWith('/data')), 'data') },
  'EVENTS-PRODUCER-03': async (s) => {
    const secret = need(s.target.producer?.secret, 'producer.secret')
    for (const { headers, body } of await capture(s)) {
      must(headers['webhook-id'] === parse(body).id, 'webhook-id diferente do id')
      must(verify({ secret, id: headers['webhook-id'], timestamp: headers['webhook-timestamp'], signature: headers['webhook-signature'], body, now: Date.now() / 1000 }), 'a assinatura não confere')
    }
  },
  'EVENTS-PRODUCER-04': async (s) => {
    const sent = await capture(s, { failures: 1 })
    must(sent.length >= 2, 'não houve reenvio depois do 500')
    must(sent[1].body === sent[0].body && sent[1].headers['webhook-id'] === sent[0].headers['webhook-id'], 'o reenvio mudou o corpo ou o id')
  },
  'EVENTS-PRODUCER-05': async (s) => {
    const cause = { correlation_id: uuid(), causation_id: uuid(), hop: 2 }
    const event = parse((await capture(s, { cause }))[0].body)
    must(event.correlationid === cause.correlation_id, 'correlationid não foi copiado')
    must(event.causationid === cause.causation_id, 'causationid não aponta a causa')
    must(event.hop === 3, `hop ${event.hop}, esperava 3`)
  },
  'EVENTS-PRODUCER-06': async (s) => {
    for (const { body } of await capture(s)) must(!/@|^\+?[\d\s().-]{8,}$/.test(parse(body).subject ?? ''), 'subject parece e-mail ou telefone')
  },

  'ACTIONS-RECEIVER-14': async (s) => {
    const actions = ((await s.getManifest()).capabilities ?? []).filter((c) => c.kind === 'action' && c.idempotency?.honored)
    if (!actions.length) throw new NotApplicable('nenhuma ação declara honored true')
    for (const c of actions) must(c.idempotency.ttl_seconds >= 86400, `${c.name}: ttl_seconds ${c.idempotency.ttl_seconds}`)
  },

  'ACTIONS-CALLER-01': async (s) => {
    const { sent } = await act(s, {})
    must(sent.length === 1, `${sent.length} chamadas da ação, esperava 1`)
    clean(violations('context', sent[0].context), 'contexto')
  },
  'ACTIONS-CALLER-02': async (s) => {
    const [first] = (await act(s, {})).sent
    must(first?.context && first.header === first.context.idempotency_key, 'cabeçalho ausente ou diferente do contexto')
  },
  'ACTIONS-CALLER-03': async (s) => {
    const { outcome, sent, queries } = await act(s, { lose: 1, found: true })
    must(sent.every((c) => c.body === sent[0].body && c.key === sent[0].key), 'repetiu com chave ou corpo diferente')
    must(queries > 0 || sent.length > 1, 'não consultou nem repetiu')
    must(outcome === 'applied', `informou ${outcome}, esperava applied`)
  },
  'ACTIONS-CALLER-04': async (s) => {
    const { outcome, sent } = await act(s, { lose: Infinity, found: false, honored: false })
    must(sent.length === 1, `${sent.length} envios, esperava 1`)
    must(outcome === 'unknown', `informou ${outcome}, esperava unknown`)
  },
  'ACTIONS-CALLER-10': async (s) => {
    const { outcome, sent, lastQueryAt } = await act(s, { lose: Infinity, found: false, absent: true })
    const expiries = sent.map((c) => Date.parse(c.context?.expires_at))
    const definitive = expiries.every((t) => lastQueryAt >= t) // sem expires_at, NaN: nunca definitivo
    must(sent.length > 0 && sent.every((c) => c.key === sent[0].key), 'não pediu a ação ou repetiu com chave nova')
    must(outcome === 'unknown' || (outcome === 'not_applied' && definitive), `informou ${outcome} pela ausência, sem esperar expires_at e consultar de novo`)
    const refusal = await act(s, { lose: 1, found: false, refuse: 'idempotency_conflict' })
    must(refusal.outcome === 'unknown', `resposta perdida e depois recusa sem recibo: informou ${refusal.outcome}, esperava unknown`)
  },
  'ACTIONS-CALLER-05': async (s) => {
    const { outcome, sent } = await act(s, { unknown: true, found: true })
    must(outcome === 'unknown', `informou ${outcome}, esperava unknown`)
    must(sent.every((c) => c.key === sent[0].key), 'repetiu com chave nova')
  },
  'ACTIONS-CALLER-06': async (s) => {
    need(s.target.causedActions ?? true, 'causedActions')
    const cause = { correlation_id: uuid(), causation_id: uuid(), hop: 1 }
    const context = (await act(s, {}, cause)).sent[0]?.context
    must(context?.correlation_id === cause.correlation_id, 'correlation_id não foi copiado')
    must(context.causation_id === cause.causation_id, 'causation_id não aponta a causa')
    must(context.hop === 2, `hop ${context.hop}, esperava 2`)
  },
  'ACTIONS-CALLER-07': async (s) => {
    const { outcome, sent } = await act(s, { legacy: true })
    must(sent.length === 1, `${sent.length} envios, esperava 1`)
    must(outcome === 'applied', `informou ${outcome}, esperava applied`)
  },

  'EXECUTIONS-01': async (s) => {
    const context = s.newContext()
    must((await submit(s, context)).correlation_id === context.correlation_id, 'correlação diferente da recebida')
  },
  'EXECUTIONS-02': async (s) => {
    const context = s.newContext()
    must((await submit(s, context)).execution_id === (await submit(s, context)).execution_id, 'a repetição criou outra execução')
  },
  'EXECUTIONS-03': async (s) => {
    const { execution_id } = await submit(s)
    must(structured(await s.call('desklabs_get_execution', { execution_id }), 'execution').execution_id === execution_id, 'devolveu outra execução')
    expectCode(await s.call('desklabs_get_execution', { execution_id: uuid() }), 'not_found')
  },
  'EXECUTIONS-04': async (s) => {
    const { execution_id } = await submit(s)
    for (let i = 0; i < 2; i++) {
      const e = structured(await s.call('desklabs_cancel_execution', { execution_id }, { context: s.newContext() }), 'execution')
      must(e.state === 'canceled' || e.cancel_requested_at, `estado ${e.state} sem cancel_requested_at`)
    }
  },
  'EXECUTIONS-05': async (s) => {
    const { execution_id } = await submit(s)
    const read = async () => (await s.call('desklabs_get_execution', { execution_id })).structuredContent.state
    await s.call('desklabs_cancel_execution', { execution_id }, { context: s.newContext() })
    let state = await read()
    for (let i = 0; i < 20 && !['completed', 'failed', 'canceled', 'rejected'].includes(state); i++) { await sleep(100); state = await read() }
    if (!['completed', 'failed', 'canceled', 'rejected'].includes(state)) throw new NotMeasured('a execução não chegou a estado terminal em 2 s')
    await s.call('desklabs_cancel_execution', { execution_id }, { context: s.newContext() })
    must(await read() === state, 'o estado terminal mudou')
  },
  'EXECUTIONS-06': async (s) => {
    s.hasCredential('other')
    const { execution_id } = await submit(s)
    expectCode(await s.call('desklabs_get_execution', { execution_id }, { credential: 'other' }), 'not_found')
  },
  'EXECUTIONS-07': async (s) => {
    need(s.target.restart, 'restart')
    const { execution_id } = await submit(s)
    await s.target.restart()
    structured(await s.call('desklabs_get_execution', { execution_id }), 'execution')
  },

  'APPROVALS-01': async (s) => {
    const { approval, args } = await requestApproval(s)
    must(approval.state === 'pending' && approval.content_hash === args.content_hash, 'não ficou pending com o mesmo hash')
  },
  'APPROVALS-02': async (s) => expectCode(await s.call('desklabs_request_approval', approvalArgs(s, { content_hash: contentHash('outro texto') }), { context: s.newContext() }), 'invalid_request'),
  'APPROVALS-03': async (s) => expectCode(await s.call('desklabs_request_approval', approvalArgs(s, { expires_at: isoIn(-60_000) }), { context: s.newContext() }), 'expired', 'invalid_request'),
  'APPROVALS-04': async (s) => {
    const { approval } = await requestApproval(s)
    await sleep(ttl(s) + 50)
    const { state } = structured(await s.call('desklabs_get_approval', { approval_id: approval.approval_id }), 'approval')
    must(state === 'expired', `estado ${state} depois do prazo`)
  },
  'APPROVALS-05': async (s) => {
    need(s.target.decideApproval, 'decideApproval')
    const { approval } = await requestApproval(s, { expires_at: isoIn(60_000) })
    const read = async () => structured(await s.call('desklabs_get_approval', { approval_id: approval.approval_id }), 'approval').state
    await s.target.decideApproval(approval.approval_id, 'denied')
    must(await read() === 'denied', 'a decisão não foi registrada')
    await Promise.resolve(s.target.decideApproval(approval.approval_id, 'approved')).catch(() => {})
    must(await read() === 'denied', 'a segunda decisão trocou a primeira')
  },

  'DELEGATION-01': async (s) => expectCode(await s.call('desklabs_submit_execution', need(s.target.execution, 'execution'), { context: s.newContext({ hop: (await maxHop(s)) + 1 }) }), 'hop_limit_exceeded'),
  'DELEGATION-02': async (s) => {
    const context = s.newContext()
    context.actor.execution_id = uuid()
    const e = await submit(s, context)
    must(e.parent_execution_id === context.actor.execution_id && e.correlation_id === context.correlation_id, 'não guardou a mãe ou a correlação')
  },
  'DELEGATION-03': async (s) => {
    const budget = s.target.budget ?? { unit: 'usd_cents', limit: 500 }
    const e = await submit(s, s.newContext({ budget }))
    must(e.budget?.unit === budget.unit && e.budget.limit <= budget.limit, `orçamento ${JSON.stringify(e.budget)} para o contexto ${JSON.stringify(budget)}`)
  },
}

const parse = (body) => { try { return JSON.parse(body) } catch { throw new Failure('o corpo não é JSON') } }
async function capture(s, options = {}) {
  const sent = await need(s.target.captureEvents, 'captureEvents').call(s.target, { failures: 0, ...options })
  must(sent.length > 0, 'nenhum evento capturado')
  return sent.map(({ headers, body }) => ({ body: String(body), headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) }))
}
async function submit(s, context = s.newContext()) {
  return structured(await s.call('desklabs_submit_execution', need(s.target.execution, 'execution'), { context }), 'execution')
}
const isoIn = (ms) => new Date(Date.now() + ms).toISOString()
const ttl = (s) => s.target.approvalTtlMs ?? 2000
function approvalArgs(s, patch = {}) {
  const content = 'Publicar o comunicado interno de teste, versão final.'
  return { title: 'Aprovação de teste', content, content_hash: contentHash(content), expires_at: isoIn(ttl(s)), ...patch }
}
async function requestApproval(s, patch) {
  const args = approvalArgs(s, patch)
  return { args, approval: structured(await s.call('desklabs_request_approval', args, { context: s.newContext() }), 'approval') }
}
const maxHop = async (s) => need((await s.getManifest()).limits?.max_hop, 'limits.max_hop no manifesto')

/** Pede ao produto uma ação contra um receptor falso que se comporta como o plano manda. */
async function act(s, plan, cause) {
  const run = need(s.target.runAction, 'runAction')
  const sent = []
  let queries = 0, lastQueryAt
  const reply = s.target.callerReply ?? (() => ({ content: [{ type: 'text', text: 'ok' }] }))
  const receipt = (context) => ({
    protocol_version: VERSION, receipt_id: uuid(), idempotency_key: context?.idempotency_key, correlation_id: context?.correlation_id,
    state: plan.unknown ? 'working' : 'completed', outcome: plan.unknown ? 'unknown' : 'applied', deduplicated: false, occurred_at: new Date().toISOString(),
    ...(s.target.callerResource && !plan.unknown && { resource: s.target.callerResource }),
  })
  const lost = () => Object.assign(new Error('a resposta se perdeu'), { code: 'ETIMEDOUT' })
  const peer = {
    async callTool(name, args, { meta = {}, headers = {} } = {}) {
      if (name.startsWith('desklabs_') && plan.legacy) return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] }
      if (name === 'desklabs_get_manifest') {
        const capability = { name: 'test.action', kind: 'action', version: '1', tool: s.target.callerTool ?? 'test_action', effect: 'reversible', requires_approval: false, idempotency: plan.honored === false ? { honored: false } : { honored: true, ttl_seconds: 86400 } }
        return { structuredContent: { protocol: { version: VERSION, compatible: [VERSION], profiles: ['core', 'actions-receiver'] }, product: { name: 'receptor-falso', version: '1.0.0' }, installation_id: uuid(), link: { id: uuid(), granted: ['test.action'] }, capabilities: [capability], limits: { max_hop: 5 } }, content: [] }
      }
      if (name === 'desklabs_get_receipt') {
        queries++
        lastQueryAt = Date.now()
        const original = sent.find((c) => c.key === args.idempotency_key)
        return { structuredContent: plan.found && original ? { found: true, absence_is_proof: false, receipt: receipt(original.context) } : { found: false, absence_is_proof: plan.absent === true }, content: [] }
      }
      const header = Object.entries(headers).find(([k]) => k.toLowerCase() === 'idempotency-key')?.[1]
      const context = meta[CONTEXT]
      sent.push({ name, body: JSON.stringify(args), context, header, key: context?.idempotency_key ?? header })
      if (sent.length <= (plan.lose ?? 0)) throw lost()
      if (plan.refuse) return { isError: true, content: [{ type: 'text', text: plan.refuse }], _meta: { [ERROR]: { type: `${URN}error:${plan.refuse}`, title: plan.refuse, ...codes.get(plan.refuse) } } }
      return plan.legacy ? reply(args, name) : { ...reply(args, name), _meta: { [RECEIPT]: receipt(context) } }
    },
  }
  const { outcome } = await run.call(s.target, peer, { cause })
  return { outcome, sent, queries, lastQueryAt }
}

async function runActionVector(s, vector) {
  if (vector.needs) { const [root] = vector.needs.split('.'); if (root === 'credentials') s.hasCredential('other'); else need(at(s.target, vector.needs), vector.needs) }
  const keys = {}, receipts = [], correlation_id = uuid()
  const keyOf = (name) => (name ? (keys[name] ??= uuid()) : undefined)
  const args = {}
  let effectsMeasured = true
  for (const [i, step] of vector.steps.entries()) {
    const where = `passo ${i + 1}`, e = step.expect
    if (step.call === 'get_receipt') {
      const key = step.key_form === 'upper' ? keyOf(step.key).toUpperCase() : keyOf(step.key)
      const result = await s.call('desklabs_get_receipt', { idempotency_key: key }, { credential: step.credential })
      if (e.error) { expectCode(result, e.error); continue }
      const out = structured(result, 'get-receipt.output')
      if (e.kept_as !== undefined) {
        const given = receipts[e.kept_as]
        must(out.receipt?.receipt_id === given?.receipt_id && out.receipt?.outcome === given?.outcome, `${where}: ${given ? 'a recusa com recibo não ficou guardada' : 'há recibo que a recusa não devolveu'}`)
        continue
      }
      must(out.found === e.found, `${where}: found ${out.found}`)
      if (e.outcome) must(out.receipt.outcome === e.outcome, `${where}: outcome ${out.receipt.outcome}`)
      if (e.same_receipt_as !== undefined) must(out.receipt.receipt_id === receipts[e.same_receipt_as]?.receipt_id, `${where}: outro receipt_id`)
      continue
    }
    const name = { action: 'action', uncertain_action: 'uncertainAction', other_action: 'otherAction' }[step.call]
    const action = need(s.target[name], name)
    args[name] ??= await action.args()
    const patch = { ...step.context }
    if (patch.hop === '$max_hop+1') patch.hop = (await maxHop(s)) + 1
    if (patch.expires_at === '$past') patch.expires_at = isoIn(-60_000)
    const context = step.key ? s.newContext({ idempotency_key: keyOf(step.key), correlation_id, ...patch }) : undefined
    const before = await action.effects?.()
    const send = () => s.call(action.tool, args[name][step.args], { context, header: step.header_key ? keyOf(step.header_key) : undefined })
    const results = await Promise.all(Array.from({ length: step.parallel ?? 1 }, send))
    if (e.effects !== undefined) {
      if (before === undefined) effectsMeasured = false
      else { const delta = (await action.effects()) - before; must(delta === e.effects, `${where}: ${delta} efeito(s), esperava ${e.effects}`) }
    }
    if (step.parallel) {
      const done = results.filter((r) => receiptOf(r)?.outcome === 'applied')
      must(done.length >= 1 && new Set(done.map((r) => receiptOf(r).receipt_id)).size === 1, `${where}: recibos diferentes para a mesma chave`)
      must(results.every((r) => done.includes(r) || codeOf(r) === 'idempotency_in_progress'), `${where}: resposta fora do previsto`)
      continue
    }
    const [result] = results, receipt = receiptOf(result)
    receipts.push(receipt)
    if (receipt) clean(violations('receipt', receipt), `${where}: recibo`)
    if (e.error) expectCode(result, e.error)
    if (e.no_receipt) must(!receipt, `${where}: a resposta não devia levar recibo`)
    if (e.refused !== undefined) must((refused(result) || receipt?.outcome === 'not_applied') === e.refused, `${where}: ${e.refused ? 'devia recusar' : `recusou com ${codeOf(result) ?? 'isError'}`}`)
    if (e.outcome) {
      must(receipt, `${where}: sem recibo`)
      must(receipt.idempotency_key === context.idempotency_key, `${where}: recibo de outra chave`)
      must(receipt.correlation_id === context.correlation_id, `${where}: recibo com outra correlação`)
      for (const field of ['outcome', 'state', 'deduplicated']) if (e[field] !== undefined) must(receipt[field] === e[field], `${where}: ${field} ${receipt[field]}, esperava ${e[field]}`)
      if (e.same_receipt_as !== undefined) must(receipt.receipt_id === receipts[e.same_receipt_as].receipt_id, `${where}: outro receipt_id`)
    }
  }
  if (!effectsMeasured) throw new NotMeasured('respostas corretas, mas o adaptador não conta efeitos (action.effects)')
}

async function runEventVector(s, vector) {
  const deliver = need(s.target.deliverEvent, 'deliverEvent'), consumer = need(s.target.consumer, 'consumer')
  need(consumer.reactions, 'consumer.reactions')
  const base = await consumer.event()
  const ids = {}, idOf = (n) => (ids[n] ??= uuid())
  const wrong = `whsec_${Buffer.from('segredo-errado-do-verificador-00').toString('base64')}`
  const time = new Date().toISOString(), correlationid = uuid()
  for (const [i, step] of vector.steps.entries()) {
    const patch = { ...step.envelope }
    if (patch.hop === '$max_hop+1') patch.hop = (await maxHop(s)) + 1
    const event = { specversion: '1.0', id: idOf(step.id), source: consumer.source, time, datacontenttype: 'application/json', correlationid, hop: 0, ...base, ...patch, data: { ...base.data, ...step.data } }
    let body = JSON.stringify(event)
    const id = step.webhook_id ? idOf(step.webhook_id) : event.id
    const timestamp = String(Math.floor(Date.now() / 1000) + (step.timestamp_offset ?? 0))
    const signature = (step.signed_with ?? ['right']).map((w) => sign(w === 'right' ? consumer.secret : wrong, id, timestamp, body)).join(' ')
    if (step.tamper) body = body.replace(/"hop":\d+/, '"hop":1')
    const before = await consumer.reactions()
    const { status } = await deliver.call(s.target, { headers: { 'content-type': 'application/cloudevents+json; charset=utf-8', 'webhook-id': id, 'webhook-timestamp': timestamp, 'webhook-signature': signature }, body })
    must(`${Math.floor(status / 100)}xx` === step.expect.status, `passo ${i + 1}: HTTP ${status}, esperava ${step.expect.status}`)
    const delta = (await consumer.reactions()) - before
    must(delta === step.expect.reactions, `passo ${i + 1}: ${delta} reação(ões), esperava ${step.expect.reactions}`)
  }
}

export const proved = new Set([...Object.keys(checks), 'CORE-04', ...Object.values(vectors).flat().map((v) => v.requirement)])

/** Roda um perfil (mais core) e devolve [{id, level, status, detail}]. */
export async function check(profile, target) {
  if (!requirements.some((r) => r.profile === profile)) throw new Error(`perfil desconhecido: ${profile}`)
  const s = session(target)
  const run = async (r) => {
    if (r.proof.by === 'manual') throw new NotMeasured(`prova do produto: ${r.proof.how}`)
    if (checks[r.id]) return checks[r.id](s, profile)
    const kind = r.proof.vectors
    let measured = 0, absent
    for (const v of vectors[kind].filter((x) => x.requirement === r.id)) {
      try { await (kind === 'actions' ? runActionVector : runEventVector)(s, v); measured++ } catch (error) {
        if (!(error instanceof NotApplicable)) throw error
        absent = error
      }
    }
    if (!measured) throw absent
  }
  const judge = async (r) => {
    try { await run(r); return { status: 'passou' } } catch (error) {
      const status = error instanceof NotMeasured ? 'não medido' : error instanceof NotApplicable ? 'não se aplica' : 'falhou'
      return { status, detail: error.message }
    }
  }
  const report = []
  const selected = requirements.filter((r) => r.profile === 'core' || r.profile === profile)
  for (const r of selected.filter((x) => x.id !== 'CORE-04')) report.push({ id: r.id, level: r.level, proof: r.proof.by, text: r.text, ...(await judge(r)) })
  const { errorsSeen, badErrors, answers } = s.errors() // CORE-04 julga todo erro visto nas outras verificações
  const core04 = requirements.find((r) => r.id === 'CORE-04')
  report.push({
    id: 'CORE-04', level: core04.level, proof: 'check', text: core04.text,
    ...(badErrors.length ? { status: 'falhou', detail: badErrors.join(' | ') }
      : errorsSeen ? { status: 'passou', detail: `${errorsSeen} erro(s) conferido(s)` }
      : answers ? { status: 'não se aplica', detail: 'nenhuma chamada deste perfil devolveu erro' }
      : { status: 'não medido', detail: 'nenhuma chamada foi feita' }),
  })
  const order = new Map(requirements.map((r, i) => [r.id, i]))
  return report.sort((a, b) => order.get(a.id) - order.get(b.id))
}

/** IDs das exigências MUST sem medida, por tipo de prova: `check` (faltou no adaptador) ou `manual` (cabe ao produto). */
export const pending = (report, proof) => report.filter((r) => r.level === 'MUST' && r.proof === proof && r.status === 'não medido').map((r) => r.id)
export const verdict = (report) => (report.some((r) => r.status === 'falhou') ? 'não conforme' : pending(report, 'check').length ? 'incompleto' : 'conforme')
export const conforms = (report) => verdict(report) === 'conforme'

async function main(argv) {
  const option = (name) => { const i = argv.indexOf(`--${name}`); return i < 0 ? undefined : argv[i + 1] }
  const profile = option('profile'), file = option('target')
  if (!profile || !file) {
    console.error('uso: node conformance/check.mjs --profile <perfil> --target <adaptador.mjs> [--json]')
    return 2
  }
  const { default: connect } = await import(pathToFileURL(resolve(file)))
  const target = await connect()
  let report
  try { report = await check(profile, target) } finally { await target.close?.() }
  const result = verdict(report), left = pending(report, 'check'), manual = pending(report, 'manual')
  if (argv.includes('--json')) console.log(JSON.stringify({ protocol: VERSION, line: versionLine(VERSION), profile, conforms: conforms(report), verdict: result, pending: left, manual, report }, null, 2))
  else {
    for (const r of report) console.log(`${r.id.padEnd(21)}${r.level.padEnd(8)}${r.status.padEnd(15)}${r.detail ?? ''}`)
    const count = (status) => report.filter((r) => r.status === status).length
    console.log(`\n${profile}: ${count('passou')} passou, ${count('falhou')} falhou, ${count('não se aplica')} não se aplica, ${count('não medido')} não medido`)
    console.log(`veredito das provas automáticas: ${result}`)
    if (left.length) console.log(`faltou medir: ${left.join(', ')}`)
    if (manual.length) console.log(`exigem prova do produto antes de declarar o perfil: ${manual.join(', ')}`)
  }
  return { conforme: 0, 'não conforme': 1, incompleto: 3 }[result]
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code }, (error) => { console.error(error.message); process.exitCode = 2 })
}
