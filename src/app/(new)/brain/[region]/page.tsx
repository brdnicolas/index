import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/site/components/JsonLd'
import { REGIONS } from '@/site/brain/regions'
import { getArticles } from '@/site/brain/devto'
import { brainMetadata, brainStructuredData } from '@/site/brain/seo'

type Params = { params: Promise<{ region: string }> }

export const dynamicParams = false

export function generateStaticParams() {
  return REGIONS.map((region) => ({ region: region.slug }))
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { region: slug } = await params
  const region = REGIONS.find((item) => item.slug === slug)
  if (!region) return {}
  return brainMetadata(`${region.title} · Inside my brain`, `${region.area}. ${region.text}`, `/brain/${region.slug}`)
}

// The world itself is drawn by the layout; this is what screen readers and search engines read.
export default async function RegionPage({ params }: Params) {
  const { region: slug } = await params
  const region = REGIONS.find((item) => item.slug === slug)
  if (!region) notFound()
  const articles = region.slug === 'writing' ? await getArticles() : []

  return (
    <>
      <JsonLd data={brainStructuredData(region)} />
      <h2>
        {region.title} — {region.area}
      </h2>
      <p>{region.text}</p>
      {articles.length ? (
        <ul>
          {articles.map((article) => (
            <li key={article.id}>
              <a href={article.url}>{article.title}</a>
            </li>
          ))}
        </ul>
      ) : null}
      <p>
        <a href={region.href}>
          {region.cta} ({region.handle})
        </a>
      </p>
    </>
  )
}
