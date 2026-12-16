import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { SurvivalState } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { logEvent } from '../events'
import { TutorialGame } from '../game/TutorialGame'
import type { PuzzleSession } from '../game/useTutorial'
import { useTrans } from '../i18n/useTrans'
import { MAX_HEARTS, readHearts, useOpenPuzzle, usePuzzle, writeHearts } from './usePuzzles'
import { goTo } from './useScreen'

/** Une mission hors parcours : Infinite, défi du jour, duel ou création, jouée avec l'écran de l'aventure. */
export function PuzzleScreen({ code, duel }: { code: string; duel: string }) {
  const { t } = useTrans()
  const client = useQueryClient()
  const { user } = useAuth()
  const { data, isError, error, refetch } = usePuzzle(code)
  // La mission reste celle de l'ouverture : la relire après une réussite ne doit pas remonter l'écran
  const [puzzle, setPuzzle] = useState(data)
  if (!puzzle && data) setPuzzle(data)
  const next = useOpenPuzzle(true)
  const survival = puzzle?.mode === 'survival'
  const [hearts, setHearts] = useState(readHearts)
  const end = useMutation({
    mutationFn: () => api<SurvivalState>('/infinite/survival', { method: 'DELETE' }),
    onSuccess: () => {
      writeHearts(MAX_HEARTS)
      client.invalidateQueries({ queryKey: ['infinite'] })
    },
  })

  const daily = puzzle?.source === 'daily'
  const infinite = puzzle?.source === 'infinite' && !duel
  useEffect(() => { if (daily) logEvent('daily_challenge_started', { mode: 'daily', ref: code }) }, [daily, code])

  const { mutate: openNext, isPending } = next
  const { mutate: endRun } = end
  const session = useMemo<PuzzleSession | undefined>(() => puzzle && {
    puzzle,
    title: daily ? t('daily.title') : infinite ? t(`infinite.modes.${puzzle.mode}.name`) : duel ? t('arena.duel') : t('creator.by', { name: puzzle.author ?? t('arena.unknown') }),
    nextLabel: duel ? t('arena.backToDuel') : daily ? t('daily.backToList') : !infinite ? t('creator.backToList') : isPending ? t('common.loading') : t('infinite.next'),
    onNext: () => {
      if (duel) goTo('duel', duel, true)
      else if (daily) goTo('daily', '', true)
      else if (!infinite) goTo('creator', '', true)
      else if (survival) openNext('survival-next')
      else openNext({ mode: puzzle.mode ?? 'classic', family: puzzle.mode === 'training' ? puzzle.family : null })
    },
    onBack: () => (duel ? goTo('duel', duel) : goTo(daily ? 'daily' : infinite ? 'infinite' : 'creator')),
    ...(puzzle.source === 'creator' && puzzle.author !== user?.displayName && {
      onReport: () => api(`/puzzles/${code}/report`, { method: 'POST', body: { reason: 'other' } }),
    }),
    ...(survival && {
      hearts,
      onFail: () => {
        const left = Math.max(0, hearts - 1)
        writeHearts(left)
        setHearts(left)
        if (!left) endRun()
      },
    }),
  }, [puzzle, user?.displayName, code, daily, infinite, duel, survival, hearts, isPending, openNext, endRun, t])

  if (isError || !code) {
    return (
      <div className="screen-center">
        <p>{error?.message ?? t('common.genericError')}</p>
        <button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button>
        <button className="link-btn" onClick={() => goTo('home')}>{t('hub.back')}</button>
      </div>
    )
  }
  if (!session) return <div className="screen-center"><span className="loader" aria-label={t('common.loading')} /></div>

  return (
    <>
      <TutorialGame session={session} />
      {survival && hearts === 0 && (
        <div className="intro-backdrop">
          <div className="intro-card pop" role="alertdialog" aria-labelledby="run-over">
            <h2 className="intro-title" id="run-over">{t('infinite.runOver')}</h2>
            {end.data && <p className="intro-text">{t('infinite.runScore', { count: end.data.score })}<br />{t('infinite.runBest', { n: end.data.best })}</p>}
            {end.isError && <p className="form-error">{end.error.message} <button className="link-btn" onClick={() => end.mutate()}>{t('common.retry')}</button></p>}
            <div className="intro-actions">
              <button className="hov btn-sec" onClick={() => goTo('infinite', '', true)}>{t('common.back')}</button>
              <button className="hov btn-primary" disabled={!end.isSuccess || next.isPending} onClick={() => next.mutate('survival')}>{t('infinite.again')}</button>
            </div>
          </div>
        </div>
      )}
      {next.isError && <div className="toast pop" role="alert">{next.error.message}</div>}
    </>
  )
}
