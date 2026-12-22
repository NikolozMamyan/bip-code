import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { play } from '../game/sfx'
import { BipAvatar } from './BipAvatar'

const key = (id: string) => `bipcode.newsAsked.${id}`
const asked = (id: string) => { try { return localStorage.getItem(key(id)) !== null } catch { return false } }

/** Propose une seule fois les e-mails de Bip aux comptes qui ne les ont jamais acceptés (inscrits avant la case, ou case laissée vide). */
export function NewsInvite() {
  const { t } = useTrans()
  const { user, updateMailOptIn } = useAuth()
  const [show] = useState(() => !!user?.newsAsk && !asked(user.id))
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'error' | 'closed'>('ask')
  if (!show || !user || state === 'closed') return null

  const remember = () => { try { localStorage.setItem(key(user.id), '1') } catch { /* navigation privée */ } }
  async function accept() {
    play('tap')
    setState('busy')
    try {
      await updateMailOptIn({ newsOptIn: true, alertsOptIn: true })
      remember()
      setState('done')
    } catch {
      setState('error')
    }
  }

  return (
    <section className="home-news" aria-label={t('news.title')}>
      <BipAvatar avatar={user.avatar} size={52} />
      <div className="home-news-text">
        <div role="status">
          <b>{t(state === 'done' ? 'news.doneTitle' : 'news.title')}</b>
          <span>{t(state === 'done' ? 'news.done' : state === 'error' ? 'common.genericError' : 'news.text', { email: user.email ?? '' })}</span>
        </div>
        {state !== 'done' && (
          <div className="home-news-btns">
            <button className="hov btn-primary small" disabled={state === 'busy'} onClick={accept}>{t('news.yes')}</button>
            <button className="link-btn" disabled={state === 'busy'} onClick={() => { play('tap'); remember(); setState('closed') }}>{t('news.no')}</button>
          </div>
        )}
      </div>
    </section>
  )
}
