import { useQuery } from '@tanstack/react-query'
import type { CSSProperties } from 'react'
import { api } from '../api/client'
import type { Course } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { LockIcon, Stars } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { Icon } from './ui'
import { goTo } from './useScreen'

/** Parcours de l'offre Famille : « Vrai Python » et les saisons. Les premières missions sont gratuites. */
export function CourseScreen() {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const { data, isError, error, refetch } = useQuery({ queryKey: ['courses', user?.id, locale], queryFn: () => api<{ courses: Course[] }>('/courses').then((r) => r.courses) })
  return (
    <div className="hub">
      <HubTop title={t('course.title')} />
      <div className="hub-scroll course-list">
        {isError && <p className="form-error" role="alert">{error.message} <button className="link-btn" onClick={() => refetch()}>{t('common.retry')}</button></p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data?.map((c) => <CourseCard key={c.id} course={c} avatar={user?.avatar ?? 'lime'} />)}
      </div>
    </div>
  )
}

function CourseCard({ course: c, avatar }: { course: Course; avatar: string }) {
  const { t } = useTrans()
  const done = c.missions.filter((m) => m.stars).length
  const finished = done === c.missions.length
  const next = c.missions.find((m) => m.open && !m.stars)
  return (
    <section className="v2-panel course" style={{ '--c': c.color } as CSSProperties} aria-labelledby={`course-${c.id}`}>
      <header>
        <span className="course-art" aria-hidden="true">{c.written ? <code>{'>_'}</code> : <BipAvatar avatar={c.avatar ?? avatar} size={64} />}</span>
        <div>
          <h2 id={`course-${c.id}`}>{c.name}</h2>
          <p>{finished ? c.done : c.text}</p>
          <span className="course-bar" role="img" aria-label={t('course.progress', { done, total: c.missions.length })}><i style={{ width: `${(done / c.missions.length) * 100}%` }} /></span>
        </div>
      </header>
      {c.avatar && <p className="course-gift"><Icon name={finished ? 'check' : 'spark'} size={18} />{t(finished ? 'course.giftWon' : 'course.gift', { name: t(`colors.${c.avatar}`) })}</p>}
      {next && <button className="hov btn-primary" onClick={() => goTo('puzzle', next.code)}><Icon name="play" size={18} />{t(done ? 'course.go' : 'course.start')}</button>}
      <ol>
        {c.missions.map((m, i) => (
          <li key={m.code}>
            <button className={`tap course-mission${m.stars ? ' done' : m.open ? '' : ' locked'}`} disabled={!m.open && (c.access || !m.paid)} onClick={() => (m.open ? goTo('puzzle', m.code) : goTo('offers'))}>
              <span className="course-num">{m.open ? i + 1 : <LockIcon size={16} color="#A9A3D9" />}</span>
              <span className="course-name"><b>{m.name}</b><small>{m.concept}</small></span>
              {m.stars ? <Stars count={m.stars} size={16} /> : !c.access && <small className="course-tag">{t(m.paid ? 'course.family' : 'course.free')}</small>}
            </button>
          </li>
        ))}
      </ol>
      {!c.access && (
        <div className="course-offer">
          <p>{t('course.offer', { count: c.free })}</p>
          <button className="hov btn-primary" onClick={() => goTo('offers')}>{t('course.seeOffer')}</button>
        </div>
      )}
    </section>
  )
}
