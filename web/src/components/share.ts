/** Partage natif du téléphone, sinon copie dans le presse-papiers. Retourne ce qui s'est passé, pour l'afficher. */
export async function shareText(text: string, url: string): Promise<'shared' | 'copied' | 'none'> {
  if (navigator.share) {
    try {
      await navigator.share({ text, url })
      return 'shared'
    } catch (e) {
      // Fenêtre de partage refermée par le joueur : on ne copie rien à sa place
      if (e instanceof DOMException && e.name === 'AbortError') return 'none'
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`)
    return 'copied'
  } catch {
    return 'none'
  }
}
