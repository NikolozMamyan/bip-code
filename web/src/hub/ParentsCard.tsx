import { useState } from 'react'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { goTo } from './useScreen'

const KEY = 'bipcode.parentsCard'
const seen = () => { try { return Number(localStorage.getItem(KEY) ?? 0) } catch { return 0 } }

/** Accueil, après un monde terminé : invite à montrer ses progrès à un parent. Une fois par monde, sans prix ni offre. */
export function ParentsCard({ worlds, avatar }: { worlds: number; avatar: string }) {
  const { t } = useTrans()
  const [last, setLast] = useState(seen)
  if (worlds <= last) return null
  const close = () => {
    play('tap')
    try { localStorage.setItem(KEY, String(worlds)) } catch { /* navigation privée */ }
    setLast(worlds)
  }
  return (
    <section className="home-news" aria-label={t('parents.title')}>
      <BipAvatar avatar={avatar} size={52} />
      <div className="home-news-text">
        <b>{t('parents.cardTitle')}</b>
        <span>{t('parents.cardText')}</span>
        <div className="home-news-btns">
          <button className="hov btn-primary small" onClick={() => { close(); goTo('parents') }}>{t('parents.cardYes')}</button>
          <button className="link-btn" onClick={close}>{t('news.no')}</button>
        </div>
      </div>
    </section>
  )
}
