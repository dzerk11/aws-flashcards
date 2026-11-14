import { getIdToken } from './auth'

export class AuthError extends Error {}

/** Calls the API behind CloudFront (/api/*) with the user's ID token; retries once after a token refresh on 401. */
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  for (const force of [false, true]) {
    const token = await getIdToken(force)
    if (!token) throw new AuthError('Not signed in')
    const res = await fetch(path, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    })
    if (res.status === 401 && !force) continue
    if (res.status === 401 || res.status === 403) throw new AuthError(`API refused access (${res.status})`)
    return res
  }
  throw new AuthError('Not signed in')
}
