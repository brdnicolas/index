import { EXPERIENCES, type Experience } from '@/data/projects'

export const LINKS = {
  email: 'brdnicolas.pro@gmail.com',
  cal: 'https://cal.com/brdnicolas',
  resume: '/resume/NICOLAS BROUARD CV.pdf',
  linkedin: 'https://www.linkedin.com/in/brdnicolas/',
  malt: 'https://www.malt.fr/profile/brdnicolas',
  devto: 'https://dev.to/brdnicolas',
  x: 'https://x.com/_brdnicolas',
  whatsapp: 'https://wa.me/0767939258',
  handmade: '/gluten-free'
} as const

export type TimelineItem = {
  period: string
  role: string
  company: string
  link: string
  tags?: string[]
  current?: boolean
}

export const TIMELINE: TimelineItem[] = [
  {
    period: '2026 — Now',
    role: 'Software Engineer',
    company: 'Shotgun',
    link: 'https://shotgun.live',
    tags: ['New gig'],
    current: true
  },
  {
    period: '2022 — Now',
    role: 'Instructor & Mentor',
    company: 'ETNA',
    link: 'https://etna.io',
    tags: ['Freelance', 'Side quest'],
    current: true
  },
  { period: '2024 — 2026', role: 'Front-End Engineer', company: 'Ornikar', link: 'https://ornikar.com' },
  {
    period: '2024',
    role: 'FullStack Engineer',
    company: 'Big Mamma',
    link: 'https://www.bigmammagroup.com/',
    tags: ['Freelance']
  },
  { period: '2021 — 2023', role: 'FullStack Engineer', company: 'Free', link: 'https://free.fr' },
  {
    period: '2021',
    role: 'Front-End Engineer',
    company: 'Bell Intone',
    link: 'https://bellintone.com/',
    tags: ['Freelance']
  },
  { period: '2021 — 2022', role: 'Front-End Engineer', company: 'Mentor Goal', link: 'https://mentorgoal.com/' }
]

export const EDUCATION = [
  {
    period: '2019 — 2023',
    title: 'Master Software Architect & Application Developer',
    school: 'ETNA',
    honor: 'Major'
  },
  {
    period: '2016 — 2019',
    title: 'Scientific Baccalaureate',
    school: 'Sully',
    honor: 'Mention Bien'
  }
] as const

export const STACK = [
  { name: 'Next.js', icon: '/icons/next.svg' },
  { name: 'React & React Native', icon: '/icons/react.svg' },
  { name: 'TypeScript', icon: '/icons/ts.svg' },
  { name: 'JavaScript', icon: '/icons/js.svg' },
  { name: 'NestJS', icon: '/icons/nest.svg' },
  { name: 'Figma', icon: '/icons/figma.svg' },
  { name: 'GitHub', icon: '/icons/github.svg' },
  { name: 'Docker', icon: '/icons/docker.svg' },
  { name: 'Fastlane', icon: '/icons/fastlane.svg' }
] as const

export const SONGS = [
  { id: '4gE7KmvipFX7w8MAEUwhq2', title: 'Passé chaos', artist: 'samayusi' },
  { id: '7wZnwgGkwpJ8EYJ6VEJD2A', title: 'GARÇON', artist: 'Luther' },
  { id: '2KOvNaMJcuaYTciDe2TmCP', title: 'Big Jet Plane', artist: 'Angus & Julia Stone' }
]

export const MARQUEE_WORDS = ['Software', 'React', 'Engineer', 'Creative', 'Teacher', 'Mobile', 'Design']

export const HERO_WORDS = ['Software', 'React', 'Front-End', 'Mobile', 'Goat-tier']

// Displayed dates for the new site (the hand-made version keeps its own data untouched)
const DATE_OVERRIDES: Record<string, string> = {
  ornikar: '2024 — 2026',
  envly: '2026 — Now'
}

// Ambient color radiating from each project on hover (rgb)
const AMBIENT: Record<string, [number, number, number]> = {
  envly: [176, 180, 196], // silver
  free: [227, 6, 19], // red
  'iliad-group': [255, 79, 154], // pink
  pepiswap: [255, 106, 0], // orange
  ornikar: [142, 68, 255], // violet
  'design-systems': [255, 255, 255], // white
  bellintone: [208, 2, 27], // red
  'mentor-goal': [36, 59, 85] // dark navy
}

// My own product: only on this site, the hand-made version keeps its own list
const ENVLY: Experience = {
  company: 'Envly',
  slug: 'envly',
  date: '2026.03.05 - Now',
  job: 'Creator & FullStack Engineer',
  preview: '/projects/envly/thumbnail.jpg',
  thumbnail: '/projects/envly/thumbnail.jpg',
  description:
    'Envly is my own product: shared wishlists that keep the surprise. Save gift ideas from any online shop, share your lists with friends and family, and let them reserve gifts anonymously. You never know who offers what, and nobody gives the same thing twice. It also runs Secret Santa draws. I designed and built all of it: the website, the iOS app and the browser extension, on top of a single API.',
  techs: [
    'NextJS',
    'React Native',
    'Expo',
    'Typescript',
    'Prisma',
    'Postgres',
    'Tailwind',
    'Reanimated',
    'Chrome extension'
  ],
  subProjects: [
    {
      title: 'The iOS app',
      description:
        'Your lists in your pocket, built with Expo and React Native. Share a product from any app and it lands in your list, follow your friends’ wishes, and draw a Secret Santa without the paper slips.',
      url: 'https://apps.apple.com/fr/app/id6833811160',
      images: [1, 2, 3, 4].map((n) => `/projects/envly/mobile/envly${n}.jpg`),
      device: 'mobile'
    },
    {
      title: 'The website',
      description:
        'The website and the API behind every client, in one Next.js app. Paste a link and the photo, title and price fill themselves in; friends can reserve a gift without an account.',
      url: 'https://www.envly.fr',
      images: [1, 2, 3].map((n) => `/projects/envly/web/envly${n}.jpg`),
      device: 'desktop'
    },
    {
      title: 'The browser extension',
      description:
        'An “Add to Envly” button on product pages. One click and the wish is saved with its photo, title and price, without leaving the shop.',
      url: 'https://chromewebstore.google.com/detail/nfchfkcbbiedjgiebgfhlkondnekfdjp',
      images: [1, 2, 3].map((n) => `/projects/envly/extension/envly${n}.jpg`),
      device: 'desktop'
    }
  ]
}

export const PROJECTS = [ENVLY, ...EXPERIENCES].map((experience) => ({
  ...experience,
  displayDate: DATE_OVERRIDES[experience.slug] ?? experience.date.slice(0, 4),
  ambient: AMBIENT[experience.slug] ?? [255, 255, 255]
}))

export const COLLABS = [
  { name: 'Shotgun', logo: null },
  { name: 'Ornikar', logo: '/logos/ornikar.svg', height: 18, width: 96 },
  { name: 'Free', logo: '/logos/free.svg', height: 22, width: 60 },
  { name: 'ETNA', logo: '/logos/etna.png', height: 24, width: 76 },
  { name: 'Big Mamma', logo: '/logos/big-mamma.svg', height: 16, width: 116 },
  { name: 'Iliad', logo: null },
  { name: 'Mentor Goal', logo: null },
  { name: 'Bell Intone', logo: null }
] as const
