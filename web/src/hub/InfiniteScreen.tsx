import { useState, type CSSProperties } from 'react'
import { LockIcon } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'
import { MAX_HEARTS, useInfinite, useOpenPuzzle, writeHearts } from './usePuzzles'
import { goTo } from './useScreen'
import { Icon, Tabs } from './ui'
import { useTab } from './useTab'

const MODES = [{ id: 'classic', icon: 'spark' }, { id: 'optimize', icon: 'short' }, { id: 'debug', icon: 'bug' }, { id: 'autonomy', icon: 'maps' }] as const
const LEVELS = [1, 2, 3, 4, 5]
/** Familles nécessaires à un mode (les mêmes que côté serveur) : sans elles, le mode reste fermé. */
const NEEDS: Partial<Record<(typeof MODES)[number]['id'], string[]>> = { autonomy: ['traps', 'maze', 'code', 'drones', 'lists'] }

/** Bip Infinite : des missions fabriquées à la demande, à la difficulté du joueur. */
export function InfiniteScreen() {
  const { t } = useTrans()
  const { data, isError, error, refetch } = useInfinite()
  const open = useOpenPuzzle()
  const [tab, setTab] = useTab<'play' | 'training'>('infinite', 'play')
  const [family, setFamily] = useState<string | null>(null)
  const [difficulty, setDifficulty] = useState(0)
  const learned = data?.families.filter((f) => f.learned) ?? []
  const picked = learned.find((f) => f.id === family) ?? learned[0]

  return (
    <div className="hub infinite">
      <HubTop title={t('infinite.title')} info={t('infinite.intro')} />
      <div className="hub-scroll">
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'play', icon: 'play', label: t('infinite.tabPlay') }, { id: 'training', icon: 'repeat', label: t('infinite.modes.training.name') }]} />
        {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => refetch()}>{t('common.retry')}</button></p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data && (
          <>
            {open.isError && <p className="form-error" role="alert">{open.error.message}</p>}
            {tab === 'play' && (
              <>
                {data.unfinished && <button className="hov btn-primary ui-wide" onClick={() => goTo('puzzle', data.unfinished!)}><Icon name="play" size={20} />{t('infinite.resume')}</button>}
                <div className="ui-tiles bento">
                  {MODES.map(({ id, icon }) => {
                    const locked = !!NEEDS[id] && !learned.some((f) => NEEDS[id]!.includes(f.id))
                    return (
                      <button key={id} className={`tap ui-tile i-${id}`} disabled={locked || open.isPending} onClick={() => open.mutate({ mode: id })}>
                        <span className="ui-ico"><Icon name={icon} size={28} /></span>
                        <b>{t(`infinite.modes.${id}.name`)}</b>
                        <small>{locked ? t('infinite.modeLocked') : t(`infinite.modes.${id}.text`)}</small>
                      </button>
                    )
                  })}
                  <button className="tap ui-tile i-survival" disabled={open.isPending} onClick={() => { if (!data.survival.active) writeHearts(MAX_HEARTS); open.mutate('survival') }}>
                    <span className="ui-ico"><Icon name="heart" size={28} /></span>
                    <b>{t('infinite.modes.survival.name')}</b>
                    <small>{data.survival.active ? t('infinite.survivalResume', { n: data.survival.active.score }) : t('infinite.modes.survival.text')}{data.survival.best > 0 && ` · ${t('infinite.runBest', { n: data.survival.best })}`}</small>
                  </button>
                </div>
              </>
            )}
            {tab === 'training' && (
              <>
                <div className="ui-tiles small">
                  {data.families.map((f) => (
                    <button key={f.id} className={`tap ui-tile flat${picked?.id === f.id ? ' on' : ''}`} style={{ '--c': f.color } as CSSProperties} disabled={!f.learned} aria-pressed={picked?.id === f.id} onClick={() => setFamily(f.id)}>
                      <b>{f.concept}</b>
                      {f.learned
                        ? <span className="ui-dots" role="img" aria-label={t('infinite.familyLevel', { n: f.difficulty, count: f.solved })}>{LEVELS.map((n) => <i key={n} className={n <= f.difficulty ? 'on' : ''} />)}</span>
                        : <span role="img" aria-label={t('infinite.familyLocked')}><LockIcon size={16} /></span>}
                    </button>
                  ))}
                </div>
                <div className="ui-level" role="group" aria-label={t('infinite.difficulty')}>
                  <span>{t('infinite.difficulty')}</span>
                  {[0, ...LEVELS].map((n) => (
                    <button key={n} className={`tap adm-chip${difficulty === n ? ' on' : ''}`} aria-pressed={difficulty === n} onClick={() => setDifficulty(n)}>{n || t('infinite.auto')}</button>
                  ))}
                </div>
                <button className="hov btn-primary ui-wide" disabled={!picked || open.isPending} onClick={() => picked && open.mutate({ mode: 'training', family: picked.id, difficulty })}><Icon name="play" size={20} />{t('infinite.train')}</button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
