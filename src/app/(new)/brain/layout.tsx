import { BrainExperience } from '@/site/brain/BrainExperience'
import { getArticles } from '@/site/brain/devto'
import { getChannel } from '@/site/brain/twitch'

// The 3D scene lives here, so it stays alive (and keeps its state) while moving from region to region.
export const revalidate = 86400

export default async function BrainLayout({ children }: { children: React.ReactNode }) {
  const [articles, channel] = await Promise.all([getArticles(), getChannel()])
  return (
    <BrainExperience articles={articles} channel={channel}>
      {children}
    </BrainExperience>
  )
}
