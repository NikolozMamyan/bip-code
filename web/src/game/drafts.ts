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
