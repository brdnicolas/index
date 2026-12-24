import type { Article } from './devto'
import { PHOTOS, type Photo } from './photos'
import { REGIONS } from './regions'
import type { Channel } from './twitch'
import type { RailItem } from './worldView'

/*
 * What sits along the rail of each world, in order: an intro, the region's content, a link out,
 * then the synapses (the way to the other regions, or back to the brain).
 * Depths are in world units from the start of the rail; x / y place each card left / right of the path.
 */

export type WorldItem =
  | { kind: 'intro'; key: string }
  | { kind: 'article'; key: string; article: Article; rank: number }
  | { kind: 'photo'; key: string; photo: Photo }
  | { kind: 'channel'; key: string; channel: Channel }
  | { kind: 'game'; key: string }
  | { kind: 'note'; key: string; lines: string[] }
  | { kind: 'link'; key: string }
  | { kind: 'synapses'; key: string }

const NOTES: Record<string, string[]> = {
  cooking: ['plates still in the oven…', 'soon: the dishes, the recipes, the flops'],
  writing: []
}

// space before each kind of item (world units), and the ones that sit in the middle of the path
const GAP: Record<WorldItem['kind'], number> = {
  intro: 0,
  article: 2.8,
  channel: 3.6,
  photo: 3.2,
  note: 3.6,
  link: 3.6,
  game: 4.2,
  synapses: 4.2
}
const CENTERED = new Set<WorldItem['kind']>(['channel', 'link', 'game', 'synapses'])

export const buildWorld = (regionIndex: number, articles: Article[], channel: Channel | null) => {
  const region = REGIONS[regionIndex]
  const items: WorldItem[] = [{ kind: 'intro', key: 'intro' }]

  if (region.slug === 'writing' && articles.length) {
    ;[...articles]
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((article, rank) => items.push({ kind: 'article', key: `article-${article.id}`, article, rank }))
  } else if (region.slug === 'photography') {
    PHOTOS.forEach((photo) => items.push({ kind: 'photo', key: `photo-${photo.src}`, photo }))
  } else if (region.slug === 'streaming') {
    if (channel) items.push({ kind: 'channel', key: 'channel', channel })
    items.push({ kind: 'game', key: 'game' })
  } else {
    items.push({ kind: 'note', key: 'note', lines: NOTES[region.slug] ?? [] })
  }
  items.push({ kind: 'link', key: 'link' }, { kind: 'synapses', key: 'synapses' })

  // positions: the intro straight ahead, then the cards on alternating sides, the synapses at the end
  let depth = 5
  const rail: RailItem[] = items.map((item, index) => {
    if (item.kind === 'intro') return { depth, x: 0, y: 0.15 }
    depth += index === 1 ? 4.5 : GAP[item.kind]
    if (CENTERED.has(item.kind)) return { depth, x: 0, y: 0 }
    const side = index % 2 === 0 ? 1 : -1
    return { depth, x: side * 1.45, y: ((index * 37) % 5) * 0.1 - 0.2 }
  })

  // stop with the synapses comfortably in view
  const length = rail[rail.length - 1].depth - 3.2
  return { items, rail, length }
}
