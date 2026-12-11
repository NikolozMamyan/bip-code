/** Lien d'invitation : ?invite=CODE est gardé sur l'appareil jusqu'à la création du compte. */
const KEY = 'bipcode.invite'

export function captureInvite() {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('invite')
  if (!code) return
  try {
    localStorage.setItem(KEY, code.trim().toUpperCase().slice(0, 12))
  } catch {
    // stockage indisponible : l'invitation est simplement ignorée
  }
  url.searchParams.delete('invite')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

export function pendingInvite(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined
  } catch {
    return undefined
  }
}

export function clearInvite() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignoré
  }
}

export const inviteLink = (code: string) => `${window.location.origin}/?invite=${code}`
