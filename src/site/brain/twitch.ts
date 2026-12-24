// My Twitch channel, for the cerebellum of /brain (fetched on the server, refreshed every hour).
// Needs a Twitch app (dev.twitch.tv/console): TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in the environment.
// Without them (or if Twitch is down), there is no channel card and the world shows the channel link only.

export type Channel = {
  name: string
  login: string
  avatar: string
  description: string
  /** the category of the last stream */
  game: string
  /** the title of the last stream */
  title: string
  tags: string[]
}

const CHANNEL = 'exiosys'

type TwitchUser = { id: string; login: string; display_name: string; description: string; profile_image_url: string }
type TwitchChannel = { game_name: string; title: string; tags: string[] }

// cached like the rest (a token lasts ~60 days): keeps /brain static, refreshed every hour
const CACHE = { next: { revalidate: 3600 } }

const helix = async <T>(path: string, clientId: string, token: string) => {
  const response = await fetch(`https://api.twitch.tv/helix/${path}`, {
    headers: { 'Client-Id': clientId, Authorization: `Bearer ${token}` },
    ...CACHE
  })
  if (!response.ok) throw new Error(`Twitch ${path}: ${response.status}`)
  return ((await response.json()) as { data: T[] }).data
}

export const getChannel = async (): Promise<Channel | null> => {
  const clientId = process.env.TWITCH_CLIENT_ID
  const clientSecret = process.env.TWITCH_CLIENT_SECRET
  if (!clientId || !clientSecret) return null

  try {
    // app access token (client credentials): no user involved, read-only public data
    const auth = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
      ...CACHE
    })
    if (!auth.ok) return null
    const { access_token: token } = (await auth.json()) as { access_token: string }

    const [user] = await helix<TwitchUser>(`users?login=${CHANNEL}`, clientId, token)
    if (!user) return null
    const [channel] = await helix<TwitchChannel>(`channels?broadcaster_id=${user.id}`, clientId, token)

    return {
      name: user.display_name,
      login: user.login,
      avatar: user.profile_image_url,
      description: user.description,
      game: channel?.game_name ?? '',
      title: channel?.title ?? '',
      tags: (channel?.tags ?? []).slice(0, 4)
    }
  } catch {
    return null
  }
}
