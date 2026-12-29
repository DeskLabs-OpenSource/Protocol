// Compara duas versões dos schemas da mesma linha. Regra: só acréscimo opcional passa.
// Alargar também reprova: enum ou limite maior quebra quem lê com a versão antiga.
import { isDeepStrictEqual } from 'node:util'
import { files, json } from '../conformance/lib.mjs'

const ANNOTATIONS = new Set(['title', 'description', 'examples', 'default', '$comment', 'deprecated'])
const MAPS = new Set(['properties', '$defs'])

export function breaks(before, after, path = '') {
  if (typeof before !== 'object' || before === null || Array.isArray(before)) return isDeepStrictEqual(before, after) ? [] : [`${path}: mudou`]
  if (typeof after !== 'object' || after === null || Array.isArray(after)) return [`${path}: mudou`]
  const found = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (ANNOTATIONS.has(key)) continue
    const at = `${path}/${key}`
    if (!(key in after)) found.push(`${at}: removido`)
    else if (!(key in before)) { if (key !== '$defs') found.push(`${at}: restrição nova`) }
    else if (key === 'required') found.push(...requiredBreaks(before[key], after[key], at))
    else if (MAPS.has(key)) {
      for (const name of Object.keys(before[key])) {
        if (name in after[key]) found.push(...breaks(before[key][name], after[key][name], `${at}/${name}`))
        else found.push(`${at}/${name}: removido ou renomeado`)
      }
    } else if (key === 'allOf' && before[key].length === after[key]?.length) before[key].forEach((s, i) => found.push(...breaks(s, after[key][i], `${at}/${i}`)))
    else found.push(...breaks(before[key], after[key], at))
  }
  return found
}

const requiredBreaks = (before, after, at) => [
  ...after.filter((n) => !before.includes(n)).map((n) => `${at}: ${n} virou obrigatório`),
  ...before.filter((n) => !after.includes(n)).map((n) => `${at}: ${n} deixou de ser obrigatório`),
]

/** Catálogos: entrada nova passa; entrada removida ou com outro sentido reprova. */
function listBreaks(before, after, key, fields, file) {
  const now = new Map(after.map((x) => [x[key], x]))
  return before.flatMap((old) => {
    const current = now.get(old[key])
    if (!current) return [`${file}: ${old[key]} removido`]
    return fields.filter((f) => old[f] !== current[f]).map((f) => `${file}: ${old[key]} mudou ${f}`)
  })
}

export function compareDirs(before, after) {
  const present = new Set(files(after))
  return files(before).flatMap((file) => {
    if (!present.has(file)) return [`${file}: removido`]
    const [a, b] = [json(new URL(file, before)), json(new URL(file, after))]
    if (file === 'errors/codes.json') return listBreaks(a.codes, b.codes, 'code', ['status', 'retry', 'outcome'], file)
    if (file === 'events/catalog.json') return listBreaks(a.types, b.types, 'type', ['data_schema'], file)
    return breaks(a, b).map((p) => `${file}${p}`)
  })
}
