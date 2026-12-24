import { JsonLd } from '@/site/components/JsonLd'
import { REGIONS } from '@/site/brain/regions'
import { BRAIN_DESCRIPTION, brainMetadata, brainStructuredData } from '@/site/brain/seo'

export const metadata = brainMetadata('Inside my brain', BRAIN_DESCRIPTION, '/brain')

// The experience itself is in the layout; this is what screen readers and search engines read.
export default function BrainPage() {
  return (
    <>
      <JsonLd data={brainStructuredData(null)} />
      <p>{BRAIN_DESCRIPTION}</p>
      <ul>
        {REGIONS.map((region) => (
          <li key={region.slug}>
            <a href={`/brain/${region.slug}`}>
              {region.title} ({region.area})
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
