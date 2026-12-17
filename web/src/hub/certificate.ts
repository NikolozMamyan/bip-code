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

/** Le certificat, écrit comme un vrai petit programme Python : une ligne par mission, ou par monde pour le certificat final. */
export function certificateCode(t: T, o: { badge: Badge; userId: string; player: string; date: string; names: Record<string, string> }) {
  const cert = o.badge.certificate
  if (!cert) return ''
  const k = (key: string) => t(`cert.py.${key}`)
  const row = (stars: number, max: number) => STAR.repeat(stars) + EMPTY.repeat(max - stars)
  const rows = cert.worlds?.map((w) => ({ id: w.id, stars: w.stars, note: `${w.stars}/${w.maxStars}` })) ?? cert.levels.map((l) => ({ id: l.slug, stars: l.stars, note: row(l.stars, 3) }))
  const width = Math.max(...rows.map((r) => str(o.names[r.id] ?? r.id).length))
  const missions = rows.map((r) => {
    const name = str(o.names[r.id] ?? r.id)
    return `    (${name},${' '.repeat(width - name.length)} ${r.stars}),  # ${r.note}`
  })
  const line = '# ' + '='.repeat(46)

  return [
    line,
    `#   Bip·Code · ${k(cert.worlds ? 'finalTitle' : 'title')}`,
    `#   ${k('number')} ${certNumber(o.userId, o.badge.id)}`,
    line,
    '',
    `${k('cert')} = {`,
    `    ${str(k('player'))}: ${str(o.player)},`,
    `    ${str(k('skill'))}: ${str(t(`badges.${o.badge.id}.name`))},`,
    `    ${str(k('date'))}: ${str(o.date)},`,
    `    ${str(k('stars'))}: ${str(`${cert.worlds ? STAR : row(cert.stars, cert.maxStars)}  ${cert.stars}/${cert.maxStars}`)},`,
    '}',
    '',
    `${k(cert.worlds ? 'worlds' : 'missions')} = [`,
    ...missions,
    ']',
    '',
    `# ${k('learned')}`,
    t(`badges.${o.badge.id}.py`),
    '',
    `print(f"{${k('cert')}['${k('player')}']} ${k('print')} {${k('cert')}['${k('skill')}']} ✔")`,
  ].join('\n')
}

/** Les commandes de Bip, ajoutées au fichier téléchargé : il s'exécute pour de vrai et raconte ce que Bip ferait. */
const PRELUDE = `# Bip's commands, so this file really runs
_turns, light = 0, "green"
def arrived():
    global _turns
    _turns += 1
    return _turns > 4
def ahead(): return "empty"
def on_left(): return "empty"
def beam_ahead(): return _turns == 2
def read_terminal(): return 42
def read_list(): return [2, 1, 3]
def distance(): return 4
# The same commands in French
feu, arrive, devant, a_gauche, lire_terminal = "vert", arrived, ahead, on_left, read_terminal
def _say(name): return lambda *a: print("  Bip:", name, *a)
for _n in "{names}".split(): globals()[_n] = _say(_n)
`
const KNOWN = ['arrived', 'ahead', 'on_left', 'beam_ahead', 'read_terminal', 'read_list', 'distance', 'arrive', 'devant', 'a_gauche', 'lire_terminal', 'range', 'print', 'helper']

/** @param learned code de la compétence, tel qu'affiché dans le certificat */
export function runnableCertificate(code: string, learned: string) {
  const names = [...new Set([...learned.matchAll(/(\w+)\(/g)].map((m) => m[1]))].filter((n) => !KNOWN.includes(n))
  return code.replace(learned, () => `${PRELUDE.replace('{names}', names.join(' '))}\n${learned}`) + '\n'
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
