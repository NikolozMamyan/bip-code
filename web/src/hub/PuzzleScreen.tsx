import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { Course, SurvivalState } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { logEvent } from '../events'
import { Modal } from '../components/Modal'
import { TutorialGame } from '../game/TutorialGame'
import type { PuzzleSession } from '../game/useTutorial'
import { useTrans } from '../i18n/useTrans'
import { MAX_HEARTS, readHearts, useOpenPuzzle, usePuzzle, writeHearts } from './usePuzzles'
import { goTo } from './useScreen'

/**
 * Une mission hors parcours : Infinite, défi du jour, duel ou création, jouée avec l'écran de l'aventure.
 * @param from d'où l'on vient : le code d'un duel, « c- » suivi du code d'une collection, ou « review »
 */
export function PuzzleScreen({ code, from }: { code: string; from: string }) {
  const collection = from.startsWith('c-') ? from.slice(2) : ''
  const review = from === 'review'
  const duel = collection || review ? '' : from
  const { t, locale } = useTrans()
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
  const course = puzzle?.course
  useEffect(() => { if (daily) logEvent('daily_challenge_started', { mode: 'daily', ref: code }) }, [daily, code])

  const { mutate: openNext, isPending } = next
  const { mutate: endRun } = end
  /** Mission suivante du parcours ; si l'offre ne l'ouvre pas, retour à la liste, qui l'explique. */
  const nextMission = useCallback(async (code: string | null) => {
    const list = code && await client.fetchQuery({ queryKey: ['courses', user?.id, locale], queryFn: () => api<{ courses: Course[] }>('/courses').then((r) => r.courses) }).catch(() => null)
    const open = list && list.some((c) => c.missions.some((m) => m.code === code && m.open))
    if (open) goTo('puzzle', code, true)
    else goTo('course', '', true)
  }, [client, user?.id, locale])
  const session = useMemo<PuzzleSession | undefined>(() => puzzle && {
    puzzle,
    title: course ? `${course.name} · ${course.num}/${course.total}` : daily ? t('daily.title') : infinite ? t(`infinite.modes.${puzzle.mode}.name`) : duel ? t('arena.duel') : t('creator.by', { name: puzzle.author ?? t('arena.unknown') }),
    nextLabel: course ? t(course.next ? 'overlay.next' : 'course.back') : duel ? t('arena.backToDuel') : collection ? t('collection.back') : review ? t('review.back') : daily ? t('daily.backToList') : !infinite ? t('creator.backToList') : isPending ? t('common.loading') : t('infinite.next'),
    onNext: () => {
      if (course) nextMission(course.next)
      else if (duel) goTo('duel', duel, true)
      else if (collection) {
        client.invalidateQueries({ queryKey: ['collection', collection] })
        goTo('collection', collection, true)
      }
      else if (review) {
        client.invalidateQueries({ queryKey: ['review'] })
        goTo('review', '', true)
      }
      else if (daily) goTo('daily', '', true)
      else if (!infinite) goTo('creator', '', true)
      else if (survival) openNext('survival-next')
      else openNext({ mode: puzzle.mode ?? 'classic', family: puzzle.mode === 'training' ? puzzle.family : null })
    },
    onBack: () => (course ? goTo('course') : duel ? goTo('duel', duel) : collection ? goTo('collection', collection) : goTo(review ? 'review' : daily ? 'daily' : infinite ? 'infinite' : 'creator')),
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
  }, [puzzle, user?.displayName, code, daily, infinite, course, nextMission, duel, collection, review, client, survival, hearts, isPending, openNext, endRun, t])

  if (isError || !code) {
    return (
      <div className="screen-center">
        <p>{error?.message ?? t('common.genericError')}</p>
        <button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button>
        <button className="link-btn" onClick={() => goTo('home')}>{t('hub.back')}</button>
      </div>
    )
  }
  if (!session) return <div className="screen-center"><span className="loader" role="img" aria-label={t('common.loading')} /></div>

  return (
    <>
      <TutorialGame session={session} />
      {survival && hearts === 0 && (
        <Modal className="intro-backdrop" role="alertdialog" aria-labelledby="run-over">
          <div className="intro-card pop">
            <h2 className="intro-title" id="run-over">{t('infinite.runOver')}</h2>
            {end.data && <p className="intro-text">{t('infinite.runScore', { count: end.data.score })}<br />{t('infinite.runBest', { n: end.data.best })}</p>}
            {end.isError && <p className="form-error">{end.error.message} <button className="link-btn" onClick={() => end.mutate()}>{t('common.retry')}</button></p>}
            <div className="intro-actions">
              <button className="hov btn-sec" onClick={() => goTo('infinite', '', true)}>{t('common.back')}</button>
              <button className="hov btn-primary" disabled={!end.isSuccess || next.isPending} onClick={() => next.mutate('survival')}>{t('infinite.again')}</button>
            </div>
          </div>
        </Modal>
      )}
      {next.isError && <div className="toast pop" role="alert">{next.error.message}</div>}
    </>
  )
}
