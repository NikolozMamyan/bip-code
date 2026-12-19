import type { ReviewReason } from '../api/types'
import { Stars } from '../components/Icons'
import { useConfig } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { HubTop } from './HubTop'
import { Empty, Icon } from './ui'
import { useLevelNames, useReview } from './useProfile'
import { useOpenPuzzle } from './usePuzzles'
import { goTo } from './useScreen'

/** Révision : jusqu'à trois missions à refaire, chacune avec la raison. Les règles sont côté serveur (ReviewService). */
export function ReviewScreen() {
  const { t, locale } = useTrans()
  const { data, isError, error, refetch } = useReview()
  const names = useLevelNames()
  const open = useOpenPuzzle(false, 'review')
  const infinite = !!useConfig().data?.features.infinite
  const why = (r: ReviewReason, skill: string | null) =>
    t(`review.why.${r.id}`, { count: r.n, name: r.for ? names[r.for] ?? '' : '', skill: skill ? t(`badges.${skill}.name`) : '' })
  const date = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="hub review">
      <HubTop title={t('review.title')} info={t('review.info')} />
      <div className="hub-scroll">
        {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => refetch()}>{t('common.retry')}</button></p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data && !data.done && (
          <Empty icon="repeat" text={t('review.none')}>
            <button className="hov btn-primary ui-wide" onClick={() => goTo('play')}><Icon name="play" size={20} />{t('hub.play')}</button>
          </Empty>
        )}
        {data && data.done > 0 && !data.items.length && (
          <Empty icon="check" text={data.next ? t('review.next', { date: date(data.next) }) : t('review.fresh')}>
            {infinite
              ? <button className="hov btn-primary ui-wide" onClick={() => goTo('infinite')}><Icon name="infinite" size={20} />{t('infinite.title')}</button>
              : <button className="hov btn-primary ui-wide" onClick={() => goTo('play')}><Icon name="play" size={20} />{t('hub.continue')}</button>}
          </Empty>
        )}
        {open.isError && <p className="form-error" role="alert">{open.error.message}</p>}
        {!!data?.items.length && (
          <ul className="ui-rows review-list">
            {data.items.map((i) => (
              <li key={i.level}>
                <button className="tap ui-row" onClick={() => goTo('play', `${i.level}/review`)}>
                  {i.skill ? <BadgeMedal id={i.skill} earned size={48} /> : <span className="ui-ico"><Icon name="repeat" /></span>}
                  <span className="ui-row-text">
                    <b>{names[i.level] ?? '…'}</b>
                    {i.reasons.map((r) => <small key={r.id}>{why(r, i.skill)}</small>)}
                  </span>
                  <span className="ui-stars" role="img" aria-label={`${i.stars}/3`}><Stars count={i.stars} size={15} /></span>
                </button>
                {i.exercise && <button className="tap adm-chip review-new" disabled={open.isPending} onClick={() => open.mutate({ mode: 'training', family: i.exercise })} aria-label={t('review.exerciseAria', { name: t(`badges.${i.skill}.name`) })}><Icon name="spark" size={16} />{t('review.exercise')}</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
