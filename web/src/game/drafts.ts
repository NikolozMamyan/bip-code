import type { Program } from './types'

/** Programmes en cours, gardés sur l'appareil : fermer l'onglet ne fait rien perdre. Ils ne sont jamais envoyés au serveur. */

const KEEP = 40
const keyOf = (userId: string) => `bipcode.drafts.${userId}`

export function readDrafts(userId: string): Record<string, Program> {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '{}') as Record<string, Program>
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

/** Texte Python d'une mission écrite : noms et commentaires du joueur, que les blocs ne gardent pas. Reste après la réussite. */
const codeKey = (userId: string) => `bipcode.code.${userId}`
export function readCode(userId: string, slug: string): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem(codeKey(userId)) ?? '{}') as Record<string, string>)[slug]
  } catch {
    return undefined
  }
}
export function writeCode(userId: string, slug: string, text: string) {
  try {
    const all = JSON.parse(localStorage.getItem(codeKey(userId)) ?? '{}') as Record<string, string>
    localStorage.setItem(codeKey(userId), JSON.stringify({ ...all, [slug]: text }))
  } catch {
    // stockage plein ou indisponible : le texte repart du programme
  }
}

/** null : oublie le brouillon (mission réussie). */
export function writeDraft(userId: string, slug: string, prog: Program | null) {
  const all = readDrafts(userId)
  delete all[slug]
  if (prog) all[slug] = prog
  try {
    // Les plus anciens partent en premier (les clés d'un objet gardent leur ordre d'ajout)
    localStorage.setItem(keyOf(userId), JSON.stringify(Object.fromEntries(Object.entries(all).slice(-KEEP))))
  } catch {
    // stockage plein ou indisponible : on joue sans brouillon
  }
}
