import { useSyncExternalStore } from 'react'
import { play } from '../game/sfx'

/** Écrans de l'app, gardés dans l'adresse (#profile, #puzzle/CODE…) : le bouton « retour » du téléphone fonctionne. */
const SCREENS = ['home', 'play', 'profile', 'certificates', 'community', 'admin', 'infinite', 'daily', 'puzzle', 'arena', 'duel', 'versus', 'creator', 'collection', 'lab', 'ship', 'offers', 'course', 'parents', 'class', 'certificate', 'portfolio', 'map', 'review', 'verify', 'reset', 'forgot', 'unsubscribe', 'nudge'] as const
export type Screen = (typeof SCREENS)[number]

const read = () => window.location.hash.slice(1)
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

/** Écran affiché, son paramètre éventuel (le code d'un puzzle) et l'écran d'où l'on vient (duel, collection, révision). */
export function useScreen(): { screen: Screen; param: string; from: string } {
  const [name, param = '', from = ''] = useSyncExternalStore(subscribe, read).split('/')
  return { screen: SCREENS.includes(name as Screen) ? (name as Screen) : 'home', param, from }
}

/** @param replace remplace la page courante dans l'historique (mission suivante : « retour » ne repasse pas par toutes les missions) */
export function goTo(screen: Screen, param = '', replace = false) {
  play('tap')
  const hash = `#${screen}${param && `/${param}`}`
  if (replace) window.location.replace(hash)
  else window.location.hash = hash
}
