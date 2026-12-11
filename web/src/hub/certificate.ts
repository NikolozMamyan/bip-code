import type { Badge } from '../api/types'

type T = (key: string, params?: Record<string, string | number>) => string

const STAR = '★'
const EMPTY = '☆'

/** Numéro lisible du certificat (repère visuel, pas une preuve cryptographique). */
function certNumber(userId: string, badgeId: string) {
  let h = 2166136261
  for (const ch of userId + badgeId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return `BC-${(h >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4)}-${badgeId.replace(/_/g, '-').toUpperCase()}`
}

const str = (v: string) => JSON.stringify(v)

/** Le certificat d'une compétence, écrit comme un vrai petit programme Python. */
export function certificateCode(t: T, o: { badge: Badge; userId: string; player: string; date: string; names: Record<string, string> }) {
  const cert = o.badge.certificate
  if (!cert) return ''
  const k = (key: string) => t(`cert.py.${key}`)
  const stars = STAR.repeat(cert.stars) + EMPTY.repeat(cert.maxStars - cert.stars)
  const width = Math.max(...cert.levels.map((l) => str(o.names[l.slug] ?? l.slug).length))
  const missions = cert.levels.map((l) => {
    const name = str(o.names[l.slug] ?? l.slug)
    return `    (${name},${' '.repeat(width - name.length)} ${l.stars}),  # ${STAR.repeat(l.stars) + EMPTY.repeat(3 - l.stars)}`
  })
  const line = '# ' + '='.repeat(46)

  return [
    line,
    `#   Bip·Code · ${k('title')}`,
    `#   ${k('number')} ${certNumber(o.userId, o.badge.id)}`,
    line,
    '',
    `${k('cert')} = {`,
    `    ${str(k('player'))}: ${str(o.player)},`,
    `    ${str(k('skill'))}: ${str(t(`badges.${o.badge.id}.name`))},`,
    `    ${str(k('date'))}: ${str(o.date)},`,
    `    ${str(k('stars'))}: ${str(`${stars}  ${cert.stars}/${cert.maxStars}`)},`,
    '}',
    '',
    `${k('missions')} = [`,
    ...missions,
    ']',
    '',
    `# ${k('learned')}`,
    t(`badges.${o.badge.id}.py`),
    '',
    `print(f"{${k('cert')}['${k('player')}']} ${k('print')} {${k('cert')}['${k('skill')}']} ✔")`,
  ].join('\n')
}

const KEYWORDS = new Set(['if', 'elif', 'else', 'for', 'in', 'while', 'not', 'def', 'return', 'print', 'range', 'and', 'or', 'si', 'sinon', 'tant', 'que'])

/** Coloration très simple : commentaires, chaînes, nombres, mots-clés. */
export function tokenize(line: string): { cls: string; text: string }[] {
  const out: { cls: string; text: string }[] = []
  const re = /(#.*$)|(f?"(?:[^"\\]|\\.)*")|(\b\d+\b)|([A-Za-z_À-ÿ][\wÀ-ÿ]*)|([^#"\w]+|.)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(line))) {
    if (m[1]) out.push({ cls: 'py-com', text: m[1] })
    else if (m[2]) out.push({ cls: 'py-str', text: m[2] })
    else if (m[3]) out.push({ cls: 'py-num', text: m[3] })
    else if (m[4]) out.push({ cls: KEYWORDS.has(m[4]) ? 'py-kw' : line.slice(re.lastIndex).startsWith('(') ? 'py-fn' : '', text: m[4] })
    else out.push({ cls: '', text: m[5] })
  }
  return out
}
