import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api/client'
import type { AdminMissions as Board } from '../api/types'
import { useTrans } from '../i18n/useTrans'

/** Toutes les missions, monde par monde : qui est dessus (pas encore réussie d'abord), combien d'essais, et la main guide à couper ou rallumer. */
export function AdminMissions({ days }: { days: number }) {
  const { t, locale } = useTrans()
  const client = useQueryClient()
  const [open, setOpen] = useState<string[]>([])
  const { data, isError, refetch } = useQuery({ queryKey: ['admin-missions', days], queryFn: () => api<Board>(`/admin/missions?days=${days}`) })
  const guide = useMutation({
    mutationFn: (g: { slug: string; enabled: boolean }) => api<{ slug: string; guide: boolean }>(`/admin/missions/${g.slug}/guide`, { method: 'PATCH', body: { enabled: g.enabled } }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-missions'] })
      client.invalidateQueries({ queryKey: ['admin-flags'] })
    },
  })
  const when = (d: string) => new Date(d.replace(' ', 'T')).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const toggle = (slug: string) => setOpen((o) => (o.includes(slug) ? o.filter((s) => s !== slug) : [...o, slug]))

  if (isError) return <div className="screen-center"><button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button></div>
  if (!data) return <div className="screen-center"><span className="loader" role="img" aria-label={t('common.loading')} /></div>

  return (
    <>
      <p className="adm-hint">{t('admin.board.hint')}</p>
      {guide.isError && <p className="form-error">{guide.error.message}</p>}
      {data.tracks.map((tr) => (
        <section key={tr.track} className="adm-card">
          <h2>{tr.name}</h2>
          {tr.levels.map((l) => {
            const shown = open.includes(l.slug)
            return (
              <div key={l.slug} className={`adm-mission${l.playing ? ' stuck' : ''}`}>
                <div className="adm-mission-row">
                  <button className="tap adm-mission-head" aria-expanded={shown} onClick={() => toggle(l.slug)}>
                    <span className="adm-mission-num">{l.num}</span>
                    <span className="adm-mission-name">{l.name}</span>
                    <span className="adm-mission-count">
                      <b>{t('admin.board.playing', { count: l.playing })}</b> · {t('admin.board.won', { count: l.won })}
                    </span>
                    <span className="adm-mission-arrow" aria-hidden="true">{shown ? '▴' : '▾'}</span>
                  </button>
                  {l.guide === null ? <span className="adm-mission-noguide" aria-hidden="true" /> : (
                    <button role="switch" aria-checked={l.guide} className={`tap adm-chip${l.guide ? ' on' : ''}`} disabled={guide.isPending} onClick={() => guide.mutate({ slug: l.slug, enabled: !l.guide })}>
                      {t(l.guide ? 'admin.board.guideOn' : 'admin.board.guideOff')}
                    </button>
                  )}
                </div>
                {shown && (l.players.length === 0 ? <p className="adm-empty">{t('admin.board.nobody')}</p> : (
                  <div className="adm-table-wrap" role="region" tabIndex={0} aria-label={l.name}>
                    <table className="adm-table">
                      <thead><tr><th>{t('admin.board.player')}</th><th>{t('admin.board.state')}</th><th>{t('admin.board.runs')}</th><th>{t('admin.board.fails')}</th><th>{t('admin.board.stars')}</th><th>{t('admin.board.last')}</th></tr></thead>
                      <tbody>
                        {l.players.map((p, i) => (
                          <tr key={i}>
                            <td>{p.name}{p.registered && <small>{t('admin.board.registered')}</small>}</td>
                            <td><span className={`adm-status ${p.won ? 's-registered' : 's-player'}`}>{t(p.won ? 'admin.board.done' : 'admin.board.onIt')}</span></td>
                            <td>{p.runs}</td>
                            <td>{p.fails}</td>
                            <td>{p.won ? '★'.repeat(p.stars) : '–'}</td>
                            <td>{p.last ? when(p.last) : '–'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )
          })}
        </section>
      ))}
    </>
  )
}
