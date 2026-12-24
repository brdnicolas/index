'use client'

import { KeyboardEvent, useEffect, useRef, useState } from 'react'
import styles from './Brain.module.scss'

/*
 * The cerebellum's mini-game: wait for the signal, hit as fast as you can, beat my time.
 * The walls of the tunnel flash with the signal (onSignal); a hit before it is a false start.
 */

/** my own best time, the one to beat (ms) */
export const MY_BEST = 176

const BEST_KEY = 'brd:brain-reflex'

type State =
  | { step: 'idle' }
  | { step: 'waiting' }
  | { step: 'go' }
  | { step: 'early' }
  | { step: 'result'; time: number; best: number; record: boolean }

type Props = {
  /** the signal: flash the tunnel, play a sound */
  onSignal: () => void
  /** small feedback on each hit */
  onHit: () => void
}

const readBest = () => {
  try {
    const value = Number(window.localStorage.getItem(BEST_KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

const verdict = (time: number) => {
  if (time < MY_BEST) return 'Faster than me. Respect.'
  if (time < MY_BEST + 40) return 'So close. One more?'
  if (time < 400) return 'Not bad. My cerebellum is still ahead.'
  return 'Were you reading chat?'
}

export const ReflexTest = ({ onSignal, onHit }: Props) => {
  const [state, setState] = useState<State>({ step: 'idle' })
  const [best, setBest] = useState<number | null>(null)
  const timer = useRef(0)
  const signalAt = useRef(0)

  useEffect(() => {
    setBest(readBest())
    return () => window.clearTimeout(timer.current)
  }, [])

  const arm = () => {
    window.clearTimeout(timer.current)
    setState({ step: 'waiting' })
    timer.current = window.setTimeout(
      () => {
        signalAt.current = performance.now()
        setState({ step: 'go' })
        onSignal()
      },
      1400 + Math.random() * 2600
    )
  }

  const hit = () => {
    onHit()
    if (state.step === 'waiting') {
      window.clearTimeout(timer.current)
      setState({ step: 'early' })
      return
    }
    if (state.step === 'go') {
      const time = Math.round(performance.now() - signalAt.current)
      const record = best === null || time < best
      const next = record ? time : best
      setBest(next)
      try {
        window.localStorage.setItem(BEST_KEY, String(next))
      } catch {}
      setState({ step: 'result', time, best: next, record })
      return
    }
    arm()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    // the space bar also moves along the rail: keep it for the game here
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) hit()
  }

  return (
    <button
      type="button"
      className={styles.reflex}
      data-step={state.step}
      // pointerdown, not click: every millisecond counts
      onPointerDown={(event) => {
        if (event.button === 0) hit()
      }}
      onKeyDown={onKeyDown}
      aria-live="polite"
    >
      <span className={styles.itemEyebrow}>Reflex test · cerebellum</span>
      {state.step === 'idle' ? (
        <>
          <span className={styles.reflexBig}>Beat my reflexes</span>
          <span className={styles.reflexText}>Hit when the tunnel flashes. Click or press space to start.</span>
        </>
      ) : null}
      {state.step === 'waiting' ? (
        <>
          <span className={styles.reflexBig}>Wait for it…</span>
          <span className={styles.reflexText}>Not yet.</span>
        </>
      ) : null}
      {state.step === 'go' ? <span className={styles.reflexBig}>NOW!</span> : null}
      {state.step === 'early' ? (
        <>
          <span className={styles.reflexBig}>Too soon</span>
          <span className={styles.reflexText}>False start. Hit to try again.</span>
        </>
      ) : null}
      {state.step === 'result' ? (
        <>
          <span className={styles.reflexBig}>{state.time} ms</span>
          <span className={styles.reflexText}>{verdict(state.time)}</span>
          <span className={styles.reflexScores}>
            <span>
              you {state.record ? '★ ' : ''}
              {state.best} ms
            </span>
            <span>me {MY_BEST} ms</span>
          </span>
          <span className={styles.reflexText}>Hit to try again.</span>
        </>
      ) : null}
      {state.step === 'idle' && best ? (
        <span className={styles.reflexScores}>
          <span>your best {best} ms</span>
          <span>me {MY_BEST} ms</span>
        </span>
      ) : null}
    </button>
  )
}
