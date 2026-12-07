const TRACKING_PARAMS = new Set([
  'igshid', 'igsh', 'fbclid', 'gclid', 'si', 'feature', 'ref', 'ref_src', 'is_from_webapp', 'sender_device',
])

const HOST_ALIASES: Record<string, string> = {
  'm.youtube.com': 'youtube.com',
  'music.youtube.com': 'youtube.com',
  'youtu.be': 'youtube.com',
  'vm.tiktok.com': 'tiktok.com',
  'm.facebook.com': 'facebook.com',
  'fb.watch': 'facebook.com',
  'mobile.twitter.com': 'x.com',
  'twitter.com': 'x.com',
}

/**
 * Stable key for a public link, so the same content cannot be submitted twice.
 * Returns null for anything that is not an http(s) URL.
 */
export const normalizeContentUrl = (raw: string): string | null => {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  let host = url.hostname.toLowerCase().replace(/^www\./, '')
  const original = host
  host = HOST_ALIASES[host] ?? host

  let path = url.pathname.replace(/\/+$/, '')
  if (original === 'youtu.be' && path) path = `/watch/${path.slice(1)}`
  if (host === 'youtube.com' && path === '/watch') {
    const id = url.searchParams.get('v')
    if (id) path = `/watch/${id}`
  }
  if (host === 'youtube.com' && path.startsWith('/shorts/')) path = `/watch/${path.slice('/shorts/'.length)}`

  const kept = [...url.searchParams.entries()]
    .filter(([key]) => !key.toLowerCase().startsWith('utm_') && !TRACKING_PARAMS.has(key.toLowerCase()))
    .filter(([key]) => !(host === 'youtube.com' && key === 'v'))
    .sort(([a], [b]) => a.localeCompare(b))
  const query = kept.length ? `?${kept.map(([k, v]) => `${k}=${v}`).join('&')}` : ''

  return `${host}${path}${query}`
}
