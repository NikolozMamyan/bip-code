import { useEffect, useState, type CSSProperties } from 'react'
import type { WorldInfo } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Modal } from '../components/Modal'
import { WorldArt } from '../components/WorldArt'
import { BipAvatar } from '../hub/BipAvatar'
import { useTrans } from '../i18n/useTrans'
import { play } from './sfx'

/** Bip raconte pourquoi il va dans ce monde : quelques phrases, qu'on peut passer. */
export function WorldStory({ world, onClose }: { world: WorldInfo; onClose: () => void }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const [i, setI] = useState(0)
  const last = i >= world.story.length - 1

  useEffect(() => play('whoosh'), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Sur la carte, Échap ferme l'histoire, pas la fiche du monde derrière elle
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const go = (n: number) => {
    play('tap')
    setI(n)
  }

  return (
    <Modal className="intro-backdrop" aria-labelledby="story-title" aria-describedby="story-text">
      <div className="intro-card story pop" style={{ '--c': world.color } as CSSProperties}>
        <h2 id="story-title" className="intro-kicker">{world.name}</h2>
        <span className="story-scene">
          <WorldArt id={world.id} size={150} live />
          <BipAvatar avatar={user?.avatar ?? 'lime'} size={72} className="story-bip" />
        </span>
        {/* Bulle à la taille de la plus longue phrase : elle ne change plus de hauteur d'une phrase à l'autre */}
        <p id="story-text" className="story-text" aria-live="polite">
          <span>{world.story[i]}</span>
          {world.story.map((s) => <span key={s} className="story-ghost" aria-hidden="true">{s}</span>)}
        </p>
        <div className="intro-dots" aria-hidden="true">{world.story.map((s, k) => <span key={s} className={k === i ? 'on' : ''} />)}</div>
        <div className="intro-actions">
          {i > 0
            ? <button className="hov tap btn-replay" onClick={() => go(i - 1)}>{t('intro.prev')}</button>
            : <button className="hov tap btn-replay" onClick={onClose}>{t('story.skip')}</button>}
          <button className="hov tap btn-next" onClick={() => (last ? onClose() : go(i + 1))} autoFocus>{t(last ? 'story.go' : 'intro.next')}</button>
        </div>
      </div>
    </Modal>
  )
}
