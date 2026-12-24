// The regions of /brain: each one is a real area of the brain, wired to one of my passions,
// with its own world inside (/brain/<slug>), its own characters and its own chord.
// `target` is a rough spot (x right, y up, z front) snapped onto the generated surface.

export type GlyphSet = 'letters' | 'steam' | 'lens' | 'glitch'

export type Region = {
  slug: string
  index: string
  area: string
  title: string
  text: string
  handle: string
  cta: string
  href: string
  target: [number, number, number]
  /** characters the walls of its world are made of */
  glyphs: GlyphSet
  /** the colour its world is painted in (the hub brain stays white, with a trace of it) */
  color: string
  /** the drone playing inside (Hz) */
  chord: number[]
  /** what the terminal prints when you arrive */
  arrival: string
}

export const REGIONS: Region[] = [
  {
    slug: 'writing',
    index: '01',
    area: 'Broca’s area · language',
    title: 'Writing',
    text: 'Where words get assembled. I write about front-end, React and the small things I learn on the job.',
    handle: 'dev.to/brdnicolas',
    cta: 'Read on Dev.to',
    href: 'https://dev.to/brdnicolas',
    target: [-0.62, -0.08, 0.42],
    glyphs: 'letters',
    color: '#6EA8FF',
    chord: [73.42, 110, 146.83, 220],
    arrival: 'entering Broca’s area… words loaded'
  },
  {
    slug: 'cooking',
    index: '02',
    area: 'Gustatory cortex · taste',
    title: 'Cooking',
    text: 'The lobe that keeps asking what’s for dinner. What I cook, plated or not, on Instagram.',
    handle: '@brdnicolas.flop',
    cta: 'Open Instagram',
    href: 'https://www.instagram.com/brdnicolas.flop/',
    target: [0.7, -0.2, 0.08],
    glyphs: 'steam',
    color: '#FF7A2F',
    chord: [87.31, 130.81, 174.61, 261.63],
    arrival: 'entering the gustatory cortex… something smells good'
  },
  {
    slug: 'photography',
    index: '03',
    area: 'Visual cortex · vision',
    title: 'Photography',
    text: 'Everything the eyes bring back. Raw shots, mostly unedited, on Instagram.',
    handle: '@brdnicolas.raw',
    cta: 'See more on Instagram',
    href: 'https://www.instagram.com/brdnicolas.raw/',
    target: [0.22, 0.22, -0.9],
    glyphs: 'lens',
    color: '#FF2E3A',
    chord: [65.41, 98, 130.81, 196],
    arrival: 'entering the visual cortex… developing memories'
  },
  {
    slug: 'streaming',
    index: '04',
    area: 'Cerebellum · reflexes',
    title: 'Streaming',
    text: 'Coordination, timing, reflexes. The part that runs the show when I’m live on Twitch.',
    handle: 'twitch.tv/exiosys',
    cta: 'Watch on Twitch',
    href: 'https://www.twitch.tv/exiosys',
    target: [-0.25, -0.5, -0.72],
    glyphs: 'glitch',
    color: '#A970FF',
    chord: [82.41, 123.47, 164.81, 246.94],
    arrival: 'entering the cerebellum… reflexes warming up'
  }
]

export const HUB_CHORD = [55, 82.41, 110, 164.81]

export const regionIndexFromPath = (pathname: string | null) => {
  const slug = pathname?.match(/^\/brain\/([^/]+)/)?.[1]
  const index = REGIONS.findIndex((region) => region.slug === slug)
  return index === -1 ? null : index
}

export const regionPath = (index: number | null) => (index === null ? '/brain' : `/brain/${REGIONS[index].slug}`)
