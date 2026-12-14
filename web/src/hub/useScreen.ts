import { useSyncExternalStore } from 'react'
import { play } from '../game/sfx'

/** Écrans de l'app, gardés dans l'adresse (#profile…) : le bouton « retour » du téléphone fonctionne. */
export type Screen = 'home' | 'play' | 'profile' | 'certificates' | 'community' | 'admin'
const SCREENS: Screen[] = ['home', 'play', 'profile', 'certificates', 'community', 'admin']

const read = (): Screen => {
  const h = window.location.hash.slice(1) as Screen
  return SCREENS.includes(h) ? h : 'home'
}
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useScreen() {
  return useSyncExternalStore(subscribe, read)
}

export function goTo(screen: Screen) {
  play('tap')
  window.location.hash = screen
}
