import { useState } from 'react'
import { shareText } from '../components/share'
import type { Rewards } from '../api/types'
import { useCreateDuel, type Mission } from '../hub/useArena'
import { useTrans } from '../i18n/useTrans'

export interface WinInfo {
  objectives: string
  /** tirages sur lesquels le programme a été vérifié */
  scenarios: number
  /** actions faites par Bip, tous tirages compris */
  actions: number
  best: number
  shareName: string
  /** mission sur laquelle défier un ami (null : impossible) */
  challenge: Mission | null
  rewards: Rewards | null
}

/** Bilan d'une victoire : ce qui a été vérifié, le coût, le record, puis l'XP gagnée. */
export function WinDetails({ info, stars, blockCount }: { info: WinInfo; stars: number; blockCount: number }) {
  const { t } = useTrans()
  const [shared, setShared] = useState(false)
  const r = info.rewards
  const duel = useCreateDuel()
  const facts = [
    { k: 'objectives', v: info.objectives },
    { k: 'actions', v: info.actions },
    ...(info.scenarios > 1 ? [{ k: 'scenarios', v: `${info.scenarios}/${info.scenarios}` }] : []),
    { k: 'best', v: t('overlay.blocks', { count: info.best }) },
  ]
  const share = async () => {
    const text = t('overlay.shareText', { name: info.shareName, stars: '⭐'.repeat(stars), blocks: t('overlay.blocks', { count: blockCount }) })
    if ((await shareText(text, window.location.origin)) === 'copied') {
      setShared(true)
      setTimeout(() => setShared(false), 2000)
    }
  }

  return (
    <div className="win-details">
      <dl className="win-facts">
        {facts.map((f) => <div key={f.k}><dt>{t(`overlay.fact.${f.k}`)}</dt><dd>{f.v}</dd></div>)}
      </dl>
      {r && (
        <div className="win-xp">
          <div className="win-xp-head">
            <b>{r.xp.gained ? t('overlay.xpGained', { n: r.xp.gained }) : t('overlay.xpNone')}</b>
            <span>{r.xp.levelUp ? t('overlay.levelUp', { n: r.xp.level }) : t('hub.level', { n: r.xp.level })}</span>
          </div>
          <span className="win-xp-bar" aria-hidden="true"><i style={{ width: `${(r.xp.into / r.xp.needed) * 100}%` }} /></span>
          {r.items.length > 0 && (
            <div className="win-xp-items">
              {r.items.map((i) => <span key={i.kind}>{t(`xp.${i.kind}`)} +{i.amount}</span>)}
            </div>
          )}
          {r.streak.current > 1 && <span className="win-streak">{t('overlay.streak', { count: r.streak.current })}</span>}
          {r.expedition?.justCompleted && <span className="win-streak">{t('overlay.expeditionDone')}</span>}
        </div>
      )}
      <div className="win-links">
        <button className="link-btn win-share" onClick={share}>{shared ? t('hub.copied') : t('overlay.share')}</button>
        {info.challenge && <button className="link-btn" disabled={duel.isPending} onClick={() => duel.mutate([info.challenge!])}>{t('arena.challenge')}</button>}
      </div>
      {duel.isError && <p className="form-error" role="alert">{duel.error.message}</p>}
    </div>
  )
}
