import { useState } from 'react'
import { shareText } from '../components/share'
import type { Rewards } from '../api/types'
import { useCreateDuel, type Mission } from '../hub/useArena'
import { Crystal } from '../hub/Crystal'
import { Icon, type IconName } from '../hub/ui'
import { useTrans } from '../i18n/useTrans'

export interface WinInfo {
  objectives: string
  /** tirages sur lesquels le programme a été vérifié */
  scenarios: number
  /** actions faites par Bip, tous tirages compris */
  actions: number
  best: number
  /** Mission écrite en Python : on compte des instructions, pas des blocs. */
  written: boolean
  shareName: string
  /** mission sur laquelle défier un ami (null : impossible) */
  challenge: Mission | null
  rewards: Rewards | null
}

/** Bilan d'une victoire : ce qui a été vérifié, le coût, le record, puis l'XP gagnée. */
export function WinDetails({ info, saving }: { info: WinInfo; saving: boolean }) {
  const { t } = useTrans()
  const r = info.rewards
  const facts: { k: string; icon: IconName; v: string | number }[] = [
    { k: 'objectives', icon: 'flag', v: info.objectives },
    { k: 'actions', icon: 'steps', v: info.actions },
    ...(info.scenarios > 1 ? [{ k: 'scenarios', icon: 'maps' as const, v: `${info.scenarios}/${info.scenarios}` }] : []),
    { k: 'best', icon: 'trophy', v: info.written ? info.best : t('overlay.blocks', { count: info.best }) },
  ]

  return (
    <div className="win-details">
      <dl className="win-facts">
        {facts.map((f) => <div key={f.k} title={t(`overlay.fact.${f.k}`)}><dt><Icon name={f.icon} size={18} /><span className="sr-only">{t(`overlay.fact.${f.k}`)}</span></dt><dd>{f.v}</dd></div>)}
      </dl>
      {/* Même place que l'XP à venir : la carte ne saute pas quand la réponse arrive */}
      {saving && !r && <div className="win-xp"><div className="win-xp-head"><span className="save-note">{t('overlay.saving')}</span></div><span className="win-xp-bar" aria-hidden="true" /></div>}
      {r && (
        <div className="win-xp">
          <div className="win-xp-head">
            <b>{r.xp.gained ? t('overlay.xpGained', { n: r.xp.gained }) : t('overlay.xpNone')}</b>
            <span>{r.xp.levelUp ? t('overlay.levelUp', { n: r.xp.level }) : t('hub.level', { n: r.xp.level })}</span>
          </div>
          <span className="win-xp-bar" aria-hidden="true"><i style={{ width: `${(r.xp.into / r.xp.needed) * 100}%` }} /></span>
          {r.items.length > 1 && (
            <div className="win-xp-items">
              {r.items.map((i) => <span key={i.kind}>{t(`xp.${i.kind}`)} +{i.amount}</span>)}
            </div>
          )}
          {r.crystals > 0 && <span className="win-crystals"><Crystal />{t('shop.gained', { count: r.crystals })}</span>}
          {r.streak.current > 1 && <span className="win-streak">{t('overlay.streak', { count: r.streak.current })}</span>}
          {r.expedition?.justCompleted && <span className="win-streak">{t('overlay.expeditionDone')}</span>}
        </div>
      )}
    </div>
  )
}

/** Partager son résultat ou défier un ami, à côté des boutons de fin. */
export function WinLinks({ info, stars, blockCount }: { info: WinInfo; stars: number; blockCount: number }) {
  const { t } = useTrans()
  const [shared, setShared] = useState(false)
  const duel = useCreateDuel()
  const share = async () => {
    const text = t('overlay.shareText', { name: info.shareName, stars: '⭐'.repeat(stars), blocks: t(info.written ? 'game.lines' : 'overlay.blocks', { count: blockCount }) })
    if ((await shareText(text, window.location.origin)) === 'copied') {
      setShared(true)
      setTimeout(() => setShared(false), 2000)
    }
  }
  return (
    <>
      {duel.isError && <p className="form-error" role="alert">{duel.error.message}</p>}
      <button className="tap win-act" onClick={share} aria-label={t('overlay.share')}><Icon name={shared ? 'check' : 'share'} size={20} /><span role="status">{t(shared ? 'hub.copied' : 'invite.share')}</span></button>
      {info.challenge && <button className="tap win-act" disabled={duel.isPending} onClick={() => duel.mutate([info.challenge!])} aria-label={t('arena.challenge')}><Icon name="arena" size={20} />{t('overlay.duel')}</button>}
    </>
  )
}
