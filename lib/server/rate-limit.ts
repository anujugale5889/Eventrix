type WindowEntry = {
  count: number
  resetAt: number
}

const WINDOW_MS = 60_000
const MAX_REQUESTS = 10
const MAX_CLIENTS = 10_000
const windows = new Map<string, WindowEntry>()

function getClientKey(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for')
  const address = forwardedFor?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')?.trim()
  return address ? address.slice(0, 128) : 'unknown'
}

function cleanExpired(now: number): void {
  for (const [client, entry] of windows) {
    if (entry.resetAt <= now) windows.delete(client)
  }
}

export function checkPlanRateLimit(request: Request): {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
} {
  const now = Date.now()
  cleanExpired(now)

  const client = getClientKey(request)
  let entry = windows.get(client)

  if (!entry || entry.resetAt <= now) {
    if (windows.size >= MAX_CLIENTS) {
      const oldestClient = windows.keys().next().value
      if (oldestClient) windows.delete(oldestClient)
    }
    entry = { count: 0, resetAt: now + WINDOW_MS }
    windows.set(client, entry)
  }

  entry.count++
  return {
    allowed: entry.count <= MAX_REQUESTS,
    remaining: Math.max(0, MAX_REQUESTS - entry.count),
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  }
}
