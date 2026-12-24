// My Dev.to articles, for the language area of /brain (fetched on the server, refreshed once a day).

export type Article = {
  id: number
  title: string
  description: string
  url: string
  date: string
  reactions: number
  minutes: number
  tags: string[]
}

type DevtoArticle = {
  id: number
  title: string
  description: string
  url: string
  published_at: string
  public_reactions_count: number
  reading_time_minutes: number
  tag_list: string[]
}

export const getArticles = async (): Promise<Article[]> => {
  try {
    const response = await fetch('https://dev.to/api/articles?username=brdnicolas&per_page=30', {
      next: { revalidate: 86400 }
    })
    if (!response.ok) return []
    const articles = (await response.json()) as DevtoArticle[]
    return articles.map((article) => ({
      id: article.id,
      title: article.title,
      description: article.description,
      url: article.url,
      date: article.published_at,
      reactions: article.public_reactions_count,
      minutes: article.reading_time_minutes,
      tags: article.tag_list.slice(0, 3)
    }))
  } catch {
    return []
  }
}
