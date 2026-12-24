'use client'

import { CSSProperties, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { prefersReducedMotion } from '../lib/intro'
import { HUB_CHORD, REGIONS, regionIndexFromPath, regionPath } from './regions'
import { buildWorld, type WorldItem } from './worldContent'
import type { Article } from './devto'
import type { Channel } from './twitch'
import { ReflexTest } from './ReflexTest'
import type { BrainAudio } from './audio'
import type { BrainView, LabelFrame } from './brainView'
import type { Engine } from './engine'
import type { ItemFrame, WorldView } from './worldView'
import styles from './Brain.module.scss'

/*
 * /brain — a trip inside my head. Lives in the /brain layout, so it stays alive from region to region.
 * Boot screen → "Enter" → characters gather into a brain. Open a region (label, list, click on the brain):
 * the camera dives through its surface into the region's world, a tunnel you travel on a rail.
 * At the end of each world, synapses lead to the other regions or back to the brain.
 * The URL follows (/brain/writing…), so the back button and shared links work.
 */

type Mode = 'boot' | 'hub' | 'transit' | 'world'

const SOUND_KEY = 'brd:brain-sound'

const BOOT = (neurons: string) => [
  'nicolas.brain v0.2',
  'mounting 4 regions…',
  `${neurons} neurons online`,
  'caffeine level: nominal',
  'ready.'
]

const formatCount = (value: number) => value.toLocaleString('en-US').replace(/,/g, ' ')
const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase()

// '2026-06' → 'JUN 2026', without going through a timezone
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const formatMonth = (date: string) => {
  const [year, month] = date.split('-')
  return `${MONTHS[Number(month) - 1]} ${year}`
}

const readSoundPreference = () => {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

type Props = { articles: Article[]; channel: Channel | null; children: ReactNode }

export const BrainExperience = ({ articles, channel, children }: Props) => {
  const pathname = usePathname()
  const router = useRouter()
  const urlRegion = regionIndexFromPath(pathname)

  const stageRef = useRef<HTMLDivElement>(null)
  const minimapRef = useRef<HTMLButtonElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const labelRefs = useRef<(HTMLButtonElement | null)[]>([])
  const itemRefs = useRef<(HTMLElement | null)[]>([])

  const engineRef = useRef<Engine | null>(null)
  const brainRef = useRef<BrainView | null>(null)
  const worldRef = useRef<WorldView | null>(null)
  const audioRef = useRef<BrainAudio | null>(null)

  const [mode, setMode] = useState<Mode>('boot')
  const [neurons, setNeurons] = useState(0)
  const [bootLines, setBootLines] = useState(0)
  const [failed, setFailed] = useState(false)
  const [sound, setSound] = useState(true)
  const [shown, setShown] = useState<number | null>(null) // the world on screen
  const [terminal, setTerminal] = useState('')

  const modeRef = useRef<Mode>('boot')
  const shownRef = useRef<number | null>(null)
  const viewRef = useRef<'brain' | 'world'>('brain')
  const busyRef = useRef(false)
  const wantedRef = useRef<number | null>(urlRegion)
  const minimapRect = useRef({ x: 0, y: 0, width: 0, height: 0 })

  const world = useMemo(
    () => (shown === null ? null : buildWorld(shown, articles, channel)),
    [shown, articles, channel]
  )

  const changeMode = (value: Mode) => {
    modeRef.current = value
    setMode(value)
  }

  // ---------- the engine, the brain, the worlds, the sound
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    let disposed = false
    setSound(readSoundPreference())

    const placeLabels = (frames: LabelFrame[]) => {
      frames.forEach((frame, index) => {
        const label = labelRefs.current[index]
        if (!label) return
        label.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0)`
        label.dataset.visible = String(frame.visible)
      })
    }

    let lastProgress = 0
    const placeItems = (frames: ItemFrame[], progress: number) => {
      frames.forEach((frame, index) => {
        const item = itemRefs.current[index]
        if (!item) return
        item.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0) translate(-50%, -50%) scale(${frame.scale})`
        item.style.opacity = String(frame.opacity)
        // the closest card on top, whatever its place in the DOM
        item.style.zIndex = String(Math.round(frame.scale * 100))
        // photos develop from characters into the picture as they come closer
        item.style.setProperty('--develop', String(Math.min(1, Math.max(0, (frame.scale - 0.75) / 0.6))))
        item.dataset.visible = String(frame.opacity > 0.35)
        item.style.visibility = frame.opacity < 0.01 ? 'hidden' : 'visible'
      })
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`
      audioRef.current?.setEnergy(Math.min(1, Math.abs(progress - lastProgress) * 60))
      lastProgress = progress
    }

    const start = async () => {
      await document.fonts?.ready
      if (disposed) return
      const [{ createEngine }, { createBrainView }, { createWorldView }, { createAtlas }, { createBrainAudio }] =
        await Promise.all([
          import('./engine'),
          import('./brainView'),
          import('./worldView'),
          import('./ascii'),
          import('./audio')
        ])
      if (disposed) return
      try {
        const reducedMotion = prefersReducedMotion()
        const engine = createEngine(stage)
        const fontFamily = getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace'
        const atlas = createAtlas(fontFamily)
        const brain = createBrainView(engine, {
          atlas,
          reducedMotion,
          onFrame: placeLabels,
          onPick: (index) => {
            audioRef.current?.blip()
            router.push(regionPath(index), { scroll: false })
          }
        })
        const worldView = createWorldView(engine, { atlas, reducedMotion, onFrame: placeItems })
        const audio = createBrainAudio()
        audio.setChord(HUB_CHORD, 0)

        engine.onResize(() => {
          const rect = minimapRef.current?.getBoundingClientRect()
          const stageRect = stage.getBoundingClientRect()
          if (rect) {
            minimapRect.current = {
              x: rect.left - stageRect.left,
              y: rect.top - stageRect.top,
              width: rect.width,
              height: rect.height
            }
          }
        })
        engine.onFrame((delta) => {
          brain.tick(delta)
          if (viewRef.current === 'world') {
            worldView.render(delta)
            if (minimapRect.current.width) brain.renderMini(delta, minimapRect.current)
          } else {
            brain.renderMain(delta)
          }
        })
        engine.start()

        engineRef.current = engine
        brainRef.current = brain
        worldRef.current = worldView
        audioRef.current = audio
        setNeurons(brain.count)
        disposeAtlas = () => atlas.dispose()
      } catch {
        setFailed(true)
      }
    }
    let disposeAtlas = () => {}
    start()

    return () => {
      disposed = true
      worldRef.current?.dispose()
      brainRef.current?.dispose()
      engineRef.current?.dispose()
      audioRef.current?.dispose()
      disposeAtlas()
      worldRef.current = null
      brainRef.current = null
      engineRef.current = null
      audioRef.current = null
    }
    // the scene is created once for the whole visit
  }, [])

  // ---------- boot lines, one after the other
  useEffect(() => {
    if (!neurons || bootLines >= 5) return
    const timer = setTimeout(
      () => {
        audioRef.current?.tick()
        setBootLines((value) => value + 1)
      },
      bootLines === 0 ? 300 : 380
    )
    return () => clearTimeout(timer)
  }, [neurons, bootLines])

  // ---------- the terminal line typed when arriving somewhere
  const typingRef = useRef(0)
  const type = useCallback((text: string) => {
    let index = 0
    setTerminal('')
    window.clearInterval(typingRef.current)
    typingRef.current = window.setInterval(() => {
      index += 1
      setTerminal(text.slice(0, index))
      if (index % 3 === 0) audioRef.current?.tick()
      if (index >= text.length) window.clearInterval(typingRef.current)
    }, 28)
  }, [])
  useEffect(() => () => window.clearInterval(typingRef.current), [])

  // ---------- moving around: hub ⇄ world, world → world (serialized, the last wish wins)
  const travel = useCallback(async () => {
    const brain = brainRef.current
    const worldView = worldRef.current
    const audio = audioRef.current
    if (!brain || !worldView || busyRef.current || modeRef.current === 'boot') return
    const from = shownRef.current
    const to = wantedRef.current
    if (from === to) return
    busyRef.current = true
    changeMode('transit')
    audio?.whoosh(to === null ? 1.4 : 2.2)
    audio?.setChord(to === null ? HUB_CHORD : REGIONS[to].chord, 2.4)

    // leave where we are
    if (from === null) {
      brain.setActive(false)
      await brain.dive(to!)
    } else {
      worldView.setActive(false)
      await worldView.leave()
    }

    // arrive
    if (to === null) {
      viewRef.current = 'brain'
      shownRef.current = null
      setShown(null)
      type('back to the overview')
      await brain.emerge(from!)
      brain.setActive(true)
      changeMode('hub')
    } else {
      const next = buildWorld(to, articles, channel)
      worldView.load(REGIONS[to].glyphs, REGIONS[to].color, next.rail, next.length)
      brain.setMiniFocus(to)
      shownRef.current = to
      setShown(to)
      viewRef.current = 'world'
      type(REGIONS[to].arrival)
      await worldView.arrive()
      worldView.setActive(true)
      changeMode('world')
    }

    busyRef.current = false
    // the URL may have changed during the trip
    if (wantedRef.current !== shownRef.current) travel()
  }, [articles, channel, type])

  useEffect(() => {
    wantedRef.current = urlRegion
    travel()
  }, [urlRegion, travel])

  const go = (index: number | null) => {
    audioRef.current?.blip()
    router.push(regionPath(index), { scroll: false })
  }

  const enter = async () => {
    const audio = audioRef.current
    audio?.setEnabled(sound)
    changeMode('transit')
    type('neurons connecting…')
    await brainRef.current?.enter()
    brainRef.current?.setActive(true)
    changeMode('hub')
    travel()
  }

  const toggleSound = () => {
    const value = !sound
    setSound(value)
    try {
      window.localStorage.setItem(SOUND_KEY, value ? 'on' : 'off')
    } catch {}
    if (modeRef.current !== 'boot') audioRef.current?.setEnabled(value)
  }

  // ---------- Esc: back to the brain
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && shownRef.current !== null) router.push('/brain', { scroll: false })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router])

  const region = shown === null ? null : REGIONS[shown]
  const lines = BOOT(formatCount(neurons))
  const inWorld = shown !== null

  // ---------- one card of the rail
  const renderItem = (item: WorldItem, index: number) => {
    if (!region || !world) return null
    const ref = (element: HTMLElement | null) => {
      itemRefs.current[index] = element
    }
    const onFocus = () => worldRef.current?.goTo(world.rail[index].depth - 3)

    switch (item.kind) {
      case 'intro':
        return (
          <div key={item.key} ref={ref} className={`${styles.item} ${styles.intro}`}>
            <p className={styles.itemEyebrow}>
              {region.index} — {region.area}
            </p>
            <h2 className={styles.introTitle}>{region.title}</h2>
            <p className={styles.introText}>{region.text}</p>
            <p className={styles.scrollCue}>Scroll to go deeper ↓</p>
          </div>
        )
      case 'article':
        return (
          <a
            key={item.key}
            ref={ref}
            href={item.article.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.item} ${styles.card}`}
            onFocus={onFocus}
            onPointerEnter={() => audioRef.current?.tick()}
          >
            <span className={styles.cardMeta}>
              <span>{formatDate(item.article.date)}</span>
              <span>
                {item.article.minutes} min · ♥ {item.article.reactions}
              </span>
            </span>
            <span className={styles.cardTitle}>{item.article.title}</span>
            {item.article.tags.length ? (
              <span className={styles.cardTags}>{item.article.tags.map((tag) => `#${tag}`).join('  ')}</span>
            ) : null}
          </a>
        )
      case 'photo': {
        const { photo } = item
        const rows = photo.ascii.split('\n')
        return (
          <figure
            key={item.key}
            ref={ref}
            className={`${styles.item} ${styles.photo}`}
            data-orientation={photo.width > photo.height ? 'landscape' : 'portrait'}
            style={
              {
                '--ratio': `${photo.width} / ${photo.height}`,
                '--cols': Math.max(...rows.map((row) => row.length), 1),
                '--rows': rows.length
              } as CSSProperties
            }
          >
            <span className={styles.photoFrame}>
              <pre className={styles.photoAscii} aria-hidden="true">
                {photo.ascii}
              </pre>
              <img
                src={photo.src}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                loading="lazy"
                decoding="async"
              />
            </span>
            {photo.date ? (
              <figcaption className={styles.photoCaption}>
                <time dateTime={photo.date}>{formatMonth(photo.date)}</time>
              </figcaption>
            ) : null}
          </figure>
        )
      }
      case 'channel':
        return (
          <a
            key={item.key}
            ref={ref}
            href={region.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.item} ${styles.card} ${styles.channel}`}
            onFocus={onFocus}
            onPointerEnter={() => audioRef.current?.tick()}
          >
            <span className={styles.channelHead}>
              <img src={item.channel.avatar} alt="" width={300} height={300} loading="lazy" decoding="async" />
              <span>
                <span className={styles.channelName}>{item.channel.name}</span>
                <span className={styles.cardMeta}>twitch.tv/{item.channel.login}</span>
              </span>
            </span>
            {item.channel.description ? <span className={styles.channelBio}>{item.channel.description}</span> : null}
            {item.channel.game ? (
              <span className={styles.cardMeta}>
                <span>Last stream</span>
                <span>{item.channel.game}</span>
              </span>
            ) : null}
            {item.channel.tags.length ? (
              <span className={styles.cardTags}>{item.channel.tags.map((tag) => `#${tag}`).join('  ')}</span>
            ) : null}
          </a>
        )
      case 'game':
        return (
          <div key={item.key} ref={ref} className={`${styles.item} ${styles.game}`} onFocus={onFocus}>
            <ReflexTest
              onSignal={() => {
                worldRef.current?.pulse()
                audioRef.current?.blip()
              }}
              onHit={() => audioRef.current?.tick()}
            />
          </div>
        )
      case 'note':
        return (
          <div key={item.key} ref={ref} className={`${styles.item} ${styles.note}`}>
            {item.lines.map((line) => (
              <p key={line}>
                <span aria-hidden="true">&gt;</span> {line}
              </p>
            ))}
          </div>
        )
      case 'link':
        return (
          <a
            key={item.key}
            ref={ref}
            href={region.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.item} ${styles.cta}`}
            onFocus={onFocus}
          >
            <span>{region.cta}</span>
            <span className={styles.handle}>{region.handle} ↗</span>
          </a>
        )
      case 'synapses':
        return (
          <nav
            key={item.key}
            ref={ref}
            className={`${styles.item} ${styles.synapses}`}
            aria-label="Synapses: go to another region"
          >
            <p className={styles.itemEyebrow}>Synapses</p>
            <ul>
              {REGIONS.map((other, otherIndex) =>
                otherIndex === shown ? null : (
                  <li key={other.slug}>
                    <button
                      type="button"
                      style={{ '--accent': other.color } as CSSProperties}
                      onClick={() => go(otherIndex)}
                      onFocus={onFocus}
                      onPointerEnter={() => audioRef.current?.tick()}
                    >
                      <span className={styles.synapseIndex}>{other.index}</span>
                      <span className={styles.synapseTitle}>{other.title}</span>
                      <span className={styles.synapseArea}>{other.area}</span>
                    </button>
                  </li>
                )
              )}
            </ul>
            <button type="button" className={styles.back} onClick={() => go(null)} onFocus={onFocus}>
              ← Back to the brain
            </button>
          </nav>
        )
    }
  }

  return (
    <main
      className={styles.page}
      data-mode={mode}
      data-world={inWorld}
      style={region ? ({ '--accent': region.color } as CSSProperties) : undefined}
    >
      {/* the content of the current route, for screen readers and search engines */}
      <div className="sr-only">{children}</div>

      <div
        ref={stageRef}
        className={styles.stage}
        data-lenis-prevent
        data-cursor={mode === 'hub' ? 'Drag' : undefined}
      />

      {/* ---------- region labels, following the brain */}
      <div className={styles.labels} aria-hidden={mode !== 'hub'}>
        {REGIONS.map((item, index) => (
          <button
            key={item.slug}
            ref={(element) => {
              labelRefs.current[index] = element
            }}
            type="button"
            className={styles.label}
            style={{ '--accent': item.color } as CSSProperties}
            tabIndex={mode === 'hub' ? 0 : -1}
            onPointerEnter={() => {
              brainRef.current?.setHover(index)
              audioRef.current?.tick()
            }}
            onPointerLeave={() => brainRef.current?.setHover(null)}
            onFocus={() => brainRef.current?.setHover(index)}
            onBlur={() => brainRef.current?.setHover(null)}
            onClick={() => go(index)}
          >
            <span className={styles.labelDot} />
            <span className={styles.labelText}>
              <span className={styles.labelIndex}>{item.index}</span> {item.title}
            </span>
          </button>
        ))}
      </div>

      {/* ---------- the world's cards, along the rail */}
      <div className={styles.items} aria-hidden={mode !== 'world'}>
        {world ? world.items.map(renderItem) : null}
      </div>

      {/* ---------- boot screen */}
      <section className={styles.boot} aria-hidden={mode !== 'boot'}>
        <p className={styles.eyebrow}>Experiment · v0.2</p>
        <h1 className={styles.title}>
          Inside my <em>brain</em>
        </h1>
        <ol className={styles.terminal} aria-live="polite">
          {lines.slice(0, bootLines).map((line) => (
            <li key={line}>
              <span aria-hidden="true">&gt;</span> {line}
            </li>
          ))}
          {bootLines < 5 && !failed ? <li className={styles.caret} aria-hidden="true" /> : null}
        </ol>
        {failed ? (
          <p className={styles.error}>Your browser can’t run WebGL, so the brain stays offline.</p>
        ) : (
          <div className={styles.enterRow} data-ready={bootLines >= 5}>
            <button
              type="button"
              className={styles.enter}
              onClick={enter}
              disabled={bootLines < 5}
              tabIndex={mode === 'boot' ? 0 : -1}
            >
              Enter <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className={styles.soundChoice}
              onClick={toggleSound}
              aria-pressed={sound}
              tabIndex={mode === 'boot' ? 0 : -1}
            >
              Sound {sound ? 'on' : 'off'} <span className={styles.soundHint}>· best with headphones</span>
            </button>
          </div>
        )}
      </section>

      {/* ---------- HUD */}
      <p className={styles.terminalLine} aria-live="polite">
        {terminal ? (
          <>
            <span aria-hidden="true">&gt;</span> {terminal}
            <span className={styles.cursorBlock} aria-hidden="true" />
          </>
        ) : null}
      </p>

      <nav className={styles.regions} aria-label="Regions of the brain">
        <p className={styles.hudLabel}>nicolas.brain · {formatCount(neurons)} neurons</p>
        <ul>
          {REGIONS.map((item, index) => (
            <li key={item.slug}>
              <button
                type="button"
                style={{ '--accent': item.color } as CSSProperties}
                data-active={shown === index}
                onClick={() => {
                  if (mode === 'boot') wantedRef.current = index
                  go(index)
                }}
                onPointerEnter={() => mode === 'hub' && brainRef.current?.setHover(index)}
                onPointerLeave={() => brainRef.current?.setHover(null)}
              >
                <span>{item.index}</span> {item.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <button
        ref={minimapRef}
        type="button"
        className={styles.minimap}
        onClick={() => go(null)}
        aria-label="Back to the brain"
        tabIndex={inWorld ? 0 : -1}
      >
        <span className={styles.minimapLabel}>{region ? `${region.index} ${region.title}` : ''} · back ↩</span>
      </button>

      <div className={styles.progress} aria-hidden="true">
        <span ref={progressRef} />
      </div>

      <button type="button" className={styles.sound} onClick={toggleSound} aria-pressed={sound}>
        <span className={styles.bars} data-on={sound} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        Sound {sound ? 'on' : 'off'}
      </button>

      <p className={styles.hint} aria-hidden="true">
        {inWorld
          ? 'Scroll to move · Mouse to look around · Esc to leave'
          : 'Drag to rotate · Scroll to zoom · Click a region'}
      </p>
    </main>
  )
}
