import { useState, type CSSProperties } from 'react'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'
import { MAX_HEARTS, useInfinite, useOpenPuzzle, writeHearts } from './usePuzzles'
import { goTo } from './useScreen'

const MODES = ['classic', 'optimize', 'debug', 'autonomy'] as const
/** Familles nécessaires à un mode (les mêmes que côté serveur) : sans elles, le mode reste fermé. */
const NEEDS: Partial<Record<(typeof MODES)[number], string[]>> = { autonomy: ['traps', 'maze', 'code', 'drones'] }

/** Bip Infinite : des missions fabriquées à la demande, à la difficulté du joueur. */
export function InfiniteScreen() {
  const { t } = useTrans()
  const { data, isError, error, refetch } = useInfinite()
  const open = useOpenPuzzle()
  const [family, setFamily] = useState<string | null>(null)
  const [difficulty, setDifficulty] = useState(0)
  const learned = data?.families.filter((f) => f.learned) ?? []
  const picked = learned.find((f) => f.id === family) ?? learned[0]

  return (
    <div className="hub infinite">
      <HubTop title={t('infinite.title')} />
      <div className="hub-scroll">
        <p className="certs-intro">{t('infinite.intro')}</p>
        {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => refetch()}>{t('common.retry')}</button></p>}
        {!data && !isError && <span className="loader" aria-label={t('common.loading')} />}
        {data && (
          <>
            {data.unfinished && (
              <button className="tap v2-resume" onClick={() => goTo('puzzle', data.unfinished!)}>
                <b>{t('infinite.resume')}</b><span>{t('infinite.resumeHint')}</span>
              </button>
            )}
            <div className="v2-grid">
              {MODES.map((m) => {
                const locked = !!NEEDS[m] && !learned.some((f) => NEEDS[m]!.includes(f.id))
                return (
                  <button key={m} className="tap v2-card" disabled={locked || open.isPending} onClick={() => open.mutate({ mode: m })}>
                    <b>{t(`infinite.modes.${m}.name`)}</b>
                    <span>{locked ? t('infinite.modeLocked') : t(`infinite.modes.${m}.text`)}</span>
                  </button>
                )
              })}
              <button className="tap v2-card survival" disabled={open.isPending} onClick={() => { if (!data.survival.active) writeHearts(MAX_HEARTS); open.mutate('survival') }}>
                <b>{t('infinite.modes.survival.name')}</b>
                <span>{data.survival.active ? t('infinite.survivalResume', { n: data.survival.active.score }) : t('infinite.modes.survival.text')}</span>
                {data.survival.best > 0 && <em>{t('infinite.runBest', { n: data.survival.best })}</em>}
              </button>
            </div>
            {open.isError && <p className="form-error" role="alert">{open.error.message}</p>}

            <section className="v2-panel">
              <h2>{t('infinite.modes.training.name')}</h2>
              <p>{t('infinite.modes.training.text')}</p>
              <div className="v2-families">
                {data.families.map((f) => (
                  <button key={f.id} className={`tap v2-family${picked?.id === f.id ? ' on' : ''}`} style={{ '--c': f.color } as CSSProperties} disabled={!f.learned} aria-pressed={picked?.id === f.id} onClick={() => setFamily(f.id)}>
                    <b>{f.concept}</b>
                    <span>{f.learned ? t('infinite.familyLevel', { n: f.difficulty, count: f.solved }) : t('infinite.familyLocked')}</span>
                  </button>
                ))}
              </div>
              <div className="v2-row" role="group" aria-label={t('infinite.difficulty')}>
                <span>{t('infinite.difficulty')}</span>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className={`tap adm-chip${difficulty === n ? ' on' : ''}`} aria-pressed={difficulty === n} onClick={() => setDifficulty(n)}>{n || t('infinite.auto')}</button>
                ))}
              </div>
              <button className="hov btn-primary" disabled={!picked || open.isPending} onClick={() => picked && open.mutate({ mode: 'training', family: picked.id, difficulty })}>{t('infinite.train')}</button>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
