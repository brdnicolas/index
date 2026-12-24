import type { Metadata } from 'next'
import { PERSON, SITE_URL, absolute, breadcrumb, graph } from '../lib/seo'
import type { Region } from './regions'

// Metadata and schema.org data of /brain and its regions.

export const BRAIN_DESCRIPTION =
  'A 3D trip inside Nicolas Brouard’s brain, drawn in ASCII: dive into the regions behind his writing, cooking, photography and streams.'

export const brainMetadata = (title: string, description: string, path: string): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: { title: `${title} — Nicolas Brouard`, description, url: path },
  twitter: { title: `${title} — Nicolas Brouard`, description }
})

export const brainStructuredData = (region: Region | null) => {
  const crumbs = [
    { name: 'Nicolas Brouard', path: '/' },
    { name: 'Inside my brain', path: '/brain' }
  ]
  if (region) crumbs.push({ name: region.title, path: `/brain/${region.slug}` })
  const path = region ? `/brain/${region.slug}` : '/brain'
  return graph(
    PERSON,
    {
      '@type': 'WebPage',
      '@id': `${SITE_URL}${path}#page`,
      url: absolute(path),
      name: region ? `${region.title} — Inside my brain` : 'Inside my brain',
      description: region ? region.text : BRAIN_DESCRIPTION,
      inLanguage: 'en',
      isPartOf: { '@id': `${SITE_URL}/#website` },
      about: { '@id': `${SITE_URL}/#person` }
    },
    breadcrumb(crumbs)
  )
}
