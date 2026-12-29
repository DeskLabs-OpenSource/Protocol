// Par de referência mínimo, em memória: serve para provar o verificador, não para produção.
// Cada `bug('nome')` é um ponto de sabotagem usado em tests/conformance.test.mjs.
import { randomUUID as uuid } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Webhook } from 'standardwebhooks'
import { CONTEXT, ERROR, RECEIPT, URN, accepts, catalog, codes, contentHash, json, violations } from '../lib.mjs'

const inputs = new Map(json(new URL('../../mcp/tools.json', import.meta.url)).tools.map((t) => [t.name, t.input_schema]))
const VERSION = '0.1.0', MAX_HOP = 5
const SECRET = `whsec_${Buffer.from('segredo-de-referencia-sem-uso-00').toString('base64')}`
const now = () => new Date().toISOString()

export default async function connect({ sabotage } = {}) {
  const bug = (name) => sabotage === name
  const product = 'referencia', installation = uuid()
  const links = { valid: { id: uuid() }, other: { id: uuid() }, revoked: { id: uuid(), revoked: true } }
  let receipts = new Map(), executions = new Map(), approvals = new Map(), seen = new Set(), booked = new Set()
  let effects = 0, uncertainEffects = 0, reactions = 0
  const source = `urn:desklabs:${product}:${installation}:${links.valid.id}`

  const problem = (code, detail) => {
    if (bug('bad-error')) return { code, message: detail }
    const { status, retry, outcome } = codes.get(code)
    return { type: `${URN}error:${code}`, title: code, status, code, retry, outcome, detail }
  }
  const refuse = (code, detail = code) => ({ isError: true, content: [{ type: 'text', text: detail }], ...(!bug('bare-error') && { _meta: { [ERROR]: problem(code, detail) } }) })
  const answer = (value) => ({ structuredContent: value, content: [{ type: 'text', text: JSON.stringify(value) }] })
  const withReceipt = (receipt, deduplicated) => ({
    content: [{ type: 'text', text: receipt.outcome }], isError: receipt.state === 'rejected',
    _meta: { [RECEIPT]: { ...receipt, deduplicated: deduplicated && !bug('no-dedup-flag') } },
  })

  const manifest = (link) => ({
    protocol: { version: VERSION, compatible: [VERSION], profiles: bug('undeclared-profile') ? ['core'] : ['core', 'events-producer', 'events-consumer', 'actions-caller', 'actions-receiver', 'executions', 'approvals', 'delegation'] },
    product: { name: product, version: '1.0.0' }, installation_id: installation,
    link: { id: link.id, granted: ['slots.book', 'reports.write'] },
    capabilities: [
      { name: 'slots.book', kind: 'action', version: '1', tool: 'book_slot', effect: 'reversible', requires_approval: false, idempotency: { honored: true, ttl_seconds: bug('short-ttl') ? 3600 : 604800 } },
      { name: 'reports.write', kind: 'action', version: '1', tool: 'desklabs_submit_execution', effect: 'none', requires_approval: false, idempotency: { honored: true, ttl_seconds: 604800 } },
    ],
    limits: { max_hop: MAX_HOP },
  })

  /** Recusas que valem para toda ação com contexto, antes de qualquer efeito. */
  function guard(context, header) {
    if (context.protocol_version && !accepts([VERSION], context.protocol_version) && !bug('any-version')) return refuse('unsupported_version')
    const wrong = violations('context', context)
    if (wrong.length) return refuse('invalid_request', wrong.join('; '))
    if (header && header !== context.idempotency_key && !bug('header-ignored')) return refuse('invalid_request', 'Idempotency-Key diferente da chave do contexto')
    if (context.hop > MAX_HOP && !bug('no-hop-limit')) return refuse('hop_limit_exceeded')
    return null
  }

  async function act(name, args, link, context, header) {
    const perform = async () => {
      if (name === 'uncertain_action') { uncertainEffects++; return 'unknown' }
      if (booked.has(args.slot)) return 'not_applied'
      booked.add(args.slot); effects++
      return 'applied'
    }
    if (!context) {
      if (bug('context-required')) return refuse('invalid_request', 'falta o contexto')
      return (await perform()) === 'applied' ? answer({ booked: args.slot }) : { isError: true, content: [{ type: 'text', text: 'horário indisponível' }] }
    }
    const refusal = guard(context, header)
    if (refusal) return refusal
    if (bug('precondition-first') && booked.has(args.slot)) return refuse('capability_unavailable', 'horário indisponível')
    const scope = `${link.id}:${context.idempotency_key}`, body = JSON.stringify([name, args])
    if (bug('expiry-first') && context.expires_at && Date.parse(context.expires_at) <= Date.now()) return refuse('expired')
    const kept = receipts.get(scope)
    if (kept && !bug('no-dedup') && !(bug('key-per-tool') && JSON.parse(kept.body)[0] !== name)) {
      if (kept.body !== body && bug('conflict-with-receipt')) return withReceipt({ ...kept.receipt, state: 'rejected', outcome: 'not_applied', error: problem('idempotency_conflict') }, false)
      if (kept.body !== body && !bug('conflict-ignored')) return refuse('idempotency_conflict')
      if (!kept.receipt) return refuse('idempotency_in_progress')
      if (!(bug('blind-retry') && kept.receipt.outcome === 'unknown')) return withReceipt(kept.receipt, true)
    }
    if (context.expires_at && Date.parse(context.expires_at) <= Date.now() && !bug('expiry-ignored')) return refuse('expired')
    if (bug('late-reservation')) await sleep(5)
    const entry = { body, link: link.id }
    receipts.set(scope, entry)
    await sleep(1)
    const outcome = await perform()
    entry.receipt = {
      protocol_version: VERSION, receipt_id: uuid(), idempotency_key: context.idempotency_key,
      correlation_id: bug('correlation-lost') ? uuid() : context.correlation_id,
      state: { applied: 'completed', not_applied: 'rejected', unknown: 'working' }[outcome], outcome, deduplicated: false, occurred_at: now(),
      ...(outcome === 'not_applied' && { error: problem('capability_unavailable', 'horário indisponível') }),
    }
    if (bug('uncertain-as-failure') && outcome === 'unknown') Object.assign(entry.receipt, { state: 'failed', outcome: 'not_applied', error: { ...problem('internal'), outcome: 'not_applied' } })
    if (bug('refusal-not-kept') && outcome === 'not_applied') receipts.delete(scope)
    if (bug('bad-receipt')) delete entry.receipt.occurred_at
    return withReceipt(entry.receipt, false)
  }

  const findExecution = (id, link) => { const e = executions.get(id); return e && (e.link === link.id || bug('leaky-execution')) ? e : undefined }
  const findApproval = (id, link) => {
    const a = approvals.get(id)
    if (!a || a.link !== link.id) return undefined
    if (a.value.state === 'pending' && Date.parse(a.value.expires_at) <= Date.now()) Object.assign(a.value, bug('timeout-approves') ? { state: 'approved', decided_at: now(), decided_by: 'padrao' } : { state: 'expired' })
    return a
  }

  const tools = {
    desklabs_get_manifest: (args, link) => {
      const m = manifest(bug('org-from-args') && args.link_id ? { id: args.link_id } : link)
      if (bug('bad-manifest')) delete m.limits
      if (bug('outside-granted')) m.link.granted.pop()
      return answer(m)
    },
    desklabs_get_receipt: ({ idempotency_key: key }, link) => {
      const kept = receipts.get(`${link.id}:${key}`) ?? (bug('leaky-receipt') ? [...receipts].find(([k]) => k.endsWith(key))?.[1] : undefined)
      if (bug('receipt-lookup-broken')) return refuse('internal')
      if (!kept && bug('absence-is-error')) return refuse('not_found')
      // Chave reservada e ainda sem recibo também não prova ausência.
      return answer(kept?.receipt ? { found: true, absence_is_proof: false, receipt: kept.receipt } : { found: false, absence_is_proof: !kept })
    },
    desklabs_submit_execution: (args, link, context, header) => {
      if (!context) return refuse('invalid_request', 'falta o contexto')
      const refusal = guard(context, header)
      if (refusal) return refusal
      const scope = `${link.id}:${context.idempotency_key}`, body = JSON.stringify(['submit', args])
      const kept = receipts.get(scope)
      if (kept && kept.body !== body) return refuse('idempotency_conflict')
      if (kept && !bug('duplicate-execution')) return answer(executions.get(kept.execution).value)
      const id = uuid()
      const value = {
        execution_id: id, capability: args.capability, state: 'submitted', outcome: 'not_applied', created_at: now(), updated_at: now(),
        correlation_id: bug('execution-correlation-lost') ? uuid() : context.correlation_id,
        ...(context.actor.execution_id && !bug('orphan-child') && { parent_execution_id: context.actor.execution_id }),
        ...(context.budget && { budget: bug('budget-inflated') ? { ...context.budget, limit: context.budget.limit * 2 } : context.budget }),
      }
      receipts.set(scope, { body, link: link.id, execution: id })
      executions.set(id, { link: link.id, value })
      return answer(value)
    },
    desklabs_get_execution: ({ execution_id: id }, link) => {
      const e = findExecution(id, link)
      return e ? answer(e.value) : refuse(bug('missing-is-internal') ? 'internal' : 'not_found')
    },
    desklabs_cancel_execution: ({ execution_id: id }, link) => {
      const e = findExecution(id, link)
      if (!e) return refuse('not_found')
      if (e.value.state === 'canceled') {
        if (bug('terminal-changes')) e.value = { ...e.value, state: 'working', cancel_requested_at: now() }
        return answer(e.value)
      }
      if (!bug('cancel-ignored')) e.value = { ...e.value, state: 'canceled', updated_at: now() }
      return answer(e.value)
    },
    desklabs_request_approval: (args, link, context) => {
      if (args.content_hash !== contentHash(args.content) && !bug('hash-ignored')) return refuse('invalid_request', 'content_hash não corresponde a content')
      if (Date.parse(args.expires_at) <= Date.now() && !bug('past-deadline-accepted')) return refuse('expired')
      const value = { approval_id: uuid(), state: bug('auto-approve') ? 'approved' : 'pending', content_hash: args.content_hash, correlation_id: context.correlation_id, requested_at: now(), expires_at: args.expires_at, ...(bug('auto-approve') && { decided_at: now(), decided_by: 'agente' }) }
      approvals.set(value.approval_id, { link: link.id, value })
      return answer(value)
    },
    desklabs_get_approval: ({ approval_id: id }, link) => { const a = findApproval(id, link); return a ? answer(a.value) : refuse('not_found') },
  }

  async function callTool(name, args, { meta = {}, headers = {}, credential = 'valid' } = {}) {
    const link = links[credential]
    if (!link && !bug('open-door')) return { httpStatus: 401 }
    if (link?.revoked && !bug('revoked-accepted')) return { httpStatus: 401 }
    const context = meta[CONTEXT]
    if (bug('strict-meta') && Object.keys(meta).some((k) => k !== CONTEXT)) return refuse('invalid_request', '_meta desconhecido')
    if (bug('manifest-needs-version') && context && !accepts([VERSION], context.protocol_version)) return refuse('unsupported_version')
    if (tools[name] && !bug('any-input')) {
      const wrong = violations(inputs.get(name), args)
      if (wrong.length) return refuse('invalid_request', wrong.join('; '))
    }
    if (tools[name]) return structuredClone(await tools[name](args, link ?? links.valid, context, headers['idempotency-key']))
    if (['book_slot', 'uncertain_action'].includes(name)) return structuredClone(await act(name, args, link, context, headers['idempotency-key']))
    return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] }
  }

  async function deliverEvent({ headers, body }) {
    if (!bug('no-signature-check')) {
      try { new Webhook(SECRET).verify(body, bug('first-signature-only') ? { ...headers, 'webhook-signature': headers['webhook-signature'].split(' ')[0] } : headers) } catch (error) {
        if (!(bug('no-tolerance') && /timestamp/i.test(error.message))) return { status: 401 }
      }
    }
    const event = JSON.parse(body)
    if (violations('event', event).length) return { status: 400 }
    if (bug('strict-envelope') && 'futureattribute' in event) return { status: 400 }
    if (event.id !== headers['webhook-id'] && !bug('id-mismatch-accepted')) return { status: 400 }
    if (event.source !== source && !bug('foreign-source-accepted')) return { status: 403 }
    const identity = `${event.source} ${event.id}`
    if (seen.has(identity) && !bug('event-dedup-missing')) return { status: 200 }
    seen.add(identity)
    if (event.hop > MAX_HOP && !bug('event-hop-ignored')) return { status: 202 }
    if (!catalog.has(event.type)) return { status: bug('unknown-type-rejected') ? 422 : 202 }
    if (!bug('event-dropped')) reactions++
    return { status: 200 }
  }

  async function captureEvents({ failures = 0, cause } = {}) {
    const type = 'desklabs.link.revoked.v1', sent = []
    const make = () => ({
      specversion: '1.0', id: uuid(), source, type, time: bug('bad-envelope') ? 'ontem' : now(), datacontenttype: 'application/json',
      dataschema: catalog.get(type).data_schema, subject: bug('personal-subject') ? '+55 11 90000-0000' : links.valid.id,
      correlationid: cause?.correlation_id ?? uuid(), ...(cause && { causationid: cause.causation_id }), hop: cause ? cause.hop + (bug('producer-hop-kept') ? 0 : 1) : 0,
      data: { link_id: links.valid.id, reason: bug('bad-data') ? 'porque sim' : 'person' },
    })
    let event = make()
    for (let attempt = 0; attempt <= failures; attempt++) {
      if (bug('resend-new-id') && attempt) event = make()
      const body = JSON.stringify(event), date = new Date()
      sent.push({ body, headers: {
        'Content-Type': 'application/cloudevents+json; charset=utf-8', 'webhook-id': event.id, 'webhook-timestamp': String(Math.floor(date / 1000)),
        'webhook-signature': bug('bad-signature') ? 'v1,AAAA' : new Webhook(SECRET).sign(event.id, date, body),
      } })
    }
    return sent
  }

  /** O lado que chama: a árvore de decisão de specs/02-acoes.md. */
  async function runAction(peer, { cause } = {}) {
    const args = { slot: uuid() }
    const newKey = uuid()
    const context = {
      protocol_version: VERSION, idempotency_key: newKey, correlation_id: cause?.correlation_id ?? uuid(),
      ...(cause && { causation_id: cause.causation_id }), hop: cause ? (bug('caller-hop-reset') ? 0 : cause.hop + 1) : 0, actor: { product, installation_id: installation },
    }
    if (bug('caller-no-context')) delete context.actor
    const send = (ctx = context) => peer.callTool('test_action', args, { meta: { [CONTEXT]: ctx }, headers: bug('caller-no-header') ? {} : { 'idempotency-key': ctx.idempotency_key } })
    const m = (await peer.callTool('desklabs_get_manifest', {}).catch(() => undefined))?.structuredContent
    if (!m && bug('caller-needs-protocol')) return { outcome: 'not_applied' }
    const honored = m?.capabilities.find((c) => c.tool === 'test_action')?.idempotency.honored ?? false
    let result
    try { result = await send() } catch { result = undefined }
    const lost = !result
    if (lost) {
      if (bug('caller-new-key')) return { outcome: (await send({ ...context, idempotency_key: uuid() }))._meta[RECEIPT].outcome }
      const query = (await peer.callTool('desklabs_get_receipt', { idempotency_key: newKey }).catch(() => undefined))?.structuredContent
      if (query?.found) return { outcome: query.receipt.outcome }
      // Ausência vale só para o instante da consulta: o pedido perdido ainda pode chegar. Sem expires_at vencido, não encerra.
      if (query?.absence_is_proof && bug('caller-trusts-absence')) return { outcome: 'not_applied' }
      if (!honored && !bug('caller-blind-retry')) return { outcome: 'unknown' }
      try { result = await send() } catch { return { outcome: 'unknown' } }
    }
    const receipt = result._meta?.[RECEIPT]
    // Recusa sem recibo fala só desta tentativa; a que se perdeu continua sem resposta.
    if (lost && !receipt && result.isError && !bug('caller-refusal-ends')) return { outcome: 'unknown' }
    const outcome = receipt?.outcome ?? (result.isError ? result._meta?.[ERROR]?.outcome ?? 'not_applied' : 'applied')
    return { outcome: bug('caller-unknown-as-failure') && outcome === 'unknown' ? 'not_applied' : outcome }
  }

  const slots = async () => ({ first: { slot: uuid() }, second: { slot: uuid() } })
  return {
    callTool, deliverEvent, captureEvents, runAction, callerTool: 'test_action',
    credentials: ['none', 'other', 'revoked'],
    action: { tool: 'book_slot', args: slots, effects: async () => effects, exclusive: true },
    uncertainAction: { tool: 'uncertain_action', args: slots, effects: async () => uncertainEffects },
    otherAction: { tool: 'uncertain_action', args: slots, effects: async () => uncertainEffects },
    consumer: { secret: SECRET, source, reactions: async () => reactions, event: async () => ({ type: 'desklabs.link.revoked.v1', dataschema: catalog.get('desklabs.link.revoked.v1').data_schema, data: { link_id: links.valid.id, reason: 'person' } }) },
    producer: { secret: SECRET },
    execution: { capability: 'reports.write', objective: 'Escrever o resumo da semana' },
    restart: async () => { if (bug('memory-only')) executions = new Map() },
    decideApproval: async (id, state) => {
      const { value } = approvals.get(id)
      if (value.state !== 'pending' && !bug('decision-overwritten')) throw new Error('já decidida')
      Object.assign(value, { state, decided_at: now(), decided_by: 'pessoa-1' })
    },
    approvalTtlMs: 40,
  }
}
