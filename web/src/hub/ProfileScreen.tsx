import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Badge } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { LockIcon, Star } from '../components/Icons'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { AVATAR_COLORS, avatarColor, SKINS } from './avatars'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { goTo } from './useScreen'
import { Icon, Tabs } from './ui'
import { useTab } from './useTab'
import { useProfile } from './useProfile'

export function ProfileScreen() {
  const { t, locale } = useTrans()
  const { user, updateAvatar } = useAuth()
  const queryClient = useQueryClient()
  const { data, isError, refetch } = useProfile()
  const [tab, setTab] = useTab<'look' | 'badges'>('profile', 'look')
  const [open, setOpen] = useState<Badge | null>(null)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const avatar = user?.avatar ?? 'lime'
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })

  async function choose(id: string, unlocked: boolean) {
    if (!unlocked) return play('locked')
    if (id === avatar) return
    play('select')
    setError('')
    try {
      await updateAvatar(id)
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] })
    } catch (e) {
      setError(e instanceof Error ? e.message : '')
    }
  }
  function showBadge(b: Badge) {
    play(b.earned ? 'select' : 'tap')
    setOpen(b)
    dialogRef.current?.showModal()
  }

  if (isError) {
    return (
      <div className="hub">
        <HubTop title={t('hub.profile')} />
        <div className="screen-center"><button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button></div>
      </div>
    )
  }
  const s = data?.stats
  const stat = (icon: ReactNode, v: string | number, label: string) => (
    <div className="p-stat" role="img" aria-label={`${v} ${label}`} title={label}>{icon}<b>{v}</b></div>
  )

  return (
    <div className="hub profile" style={{ '--av': avatarColor(avatar) } as CSSProperties}>
      <HubTop title={t('hub.profile')} />
      <div className="hub-scroll">
        <section className="p-card">
          <div className="p-hero">
            <span className="p-glow" aria-hidden="true" />
            <BipAvatar avatar={avatar} size={110} className="home-bip" />
          </div>
          <div className="p-id">
            <h2>{user?.displayName}</h2>
            <span className="p-lvl">{t('hub.level', { n: s?.playerLevel ?? 1 })}</span>
            {user?.guest && <span className="guest-tag">{t('hub.guest')}</span>}
            {user && <span className="p-since">{t('hub.since', { date: date(user.createdAt) })}</span>}
          </div>
        </section>

        {s && (
          <section className="p-stats">
            {stat(<Star on size={22} />, s.stars, t('hub.statStars', { max: s.maxStars }))}
            {stat(<Icon name="flag" />, `${s.levelsDone}/${s.levelsTotal}`, t('hub.statMissions'))}
            {stat(<Icon name="spark" />, s.perfectLevels, t('hub.statPerfect'))}
            {stat(<Icon name="trophy" />, s.rank ? `#${s.rank}` : '–', t('hub.statRank', { n: s.players }))}
          </section>
        )}

        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'look', icon: 'look', label: t('hub.look') }, { id: 'badges', icon: 'medal', label: `${t('hub.badges')} ${s?.badges ?? 0}/${data?.badges.length ?? 0}` }]} />

        {tab === 'look' && [
          { title: t('hub.skins'), list: data?.avatars.filter((a) => SKINS.includes(a.id)) },
          { title: t('hub.colors'), list: data?.avatars.filter((a) => !SKINS.includes(a.id)) },
        ].map((group) => (
          <section className="p-section" key={group.title}>
            <h3>{group.title}</h3>
            <div className="swatches">
              {group.list?.map((a) => {
                const label = a.unlocked ? t(`colors.${a.id}`) : t('hub.colorLocked', { color: t(`colors.${a.id}`), badge: t(`badges.${a.badge}.name`) })
                return (
                  <button
                    key={a.id}
                    className={`tap swatch${a.id === avatar ? ' on' : ''}${a.unlocked ? '' : ' locked'}`}
                    style={{ '--c': AVATAR_COLORS[a.id] } as CSSProperties}
                    onClick={() => choose(a.id, a.unlocked)}
                    aria-label={label}
                    title={label}
                  >
                    <BipAvatar avatar={a.id} size={44} />
                    {!a.unlocked && <span className="swatch-lock"><LockIcon size={14} color="#F3F1FF" /></span>}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
        {error && <p className="form-error">{error}</p>}

        {tab === 'badges' && (
          <div className="badge-grid">
            {data?.badges.map((b) => (
              <button key={b.id} className={`tap badge-cell${b.earned ? ' on' : ''}`} onClick={() => showBadge(b)}>
                <BadgeMedal id={b.id} earned={b.earned} size={58} />
                <span className="badge-name">{t(`badges.${b.id}.name`)}</span>
                {!b.earned && b.progress.target > 1 && (
                  <span className="badge-prog"><i style={{ width: `${(b.progress.current / b.progress.target) * 100}%` }} /></span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <dialog ref={dialogRef} className="badge-dialog" onClose={() => setOpen(null)} onClick={(e) => { if (e.target === e.currentTarget) dialogRef.current?.close() }}>
        {open && (
          <div className="badge-dialog-body pop">
            {open.earned && <span className="bd-rays" aria-hidden="true" />}
            <BadgeMedal id={open.id} earned={open.earned} size={96} />
            <h2>{t(`badges.${open.id}.name`)}</h2>
            <p>{t(`badges.${open.id}.desc`)}</p>
            {open.earned && open.earnedAt && <span className="bd-date">{t('hub.earnedOn', { date: date(open.earnedAt) })}</span>}
            {!open.earned && (
              <span className="bd-prog">
                <span className="badge-prog big"><i style={{ width: `${(open.progress.current / open.progress.target) * 100}%` }} /></span>
                {open.progress.current} / {open.progress.target}
              </span>
            )}
            {open.certificate && (
              <span className="bd-stars"><Star on size={14} /> {open.certificate.stars} / {open.certificate.maxStars}</span>
            )}
            <div className="bd-actions">
              {open.earned && open.kind === 'skill' && (
                <button className="hov tap btn-next" onClick={() => { dialogRef.current?.close(); goTo('certificates') }}>{t('hub.seeCertificate')}</button>
              )}
              <button className="hov tap btn-replay" onClick={() => dialogRef.current?.close()}>{t('common.close')}</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  )
}
