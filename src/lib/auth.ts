import { ref } from 'vue'
import { UserManager, WebStorageStateStore } from 'oidc-client-ts'

// Cognito user pool with Google as the only identity provider (same pattern as nestboard).
// Authorization code flow with PKCE: no client secret lives in the browser.
// Auth is on only when the build has the Cognito settings (production); local dev runs without it.
const authority = import.meta.env.VITE_COGNITO_AUTHORITY ?? '' // https://cognito-idp.<region>.amazonaws.com/<poolId>
const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID ?? ''
const cognitoDomain = import.meta.env.VITE_COGNITO_DOMAIN ?? '' // https://<prefix>.auth.<region>.amazoncognito.com

export const authEnabled = !!(authority && clientId && cognitoDomain)
export const userEmail = ref('')

const userManager = authEnabled
  ? new UserManager({
      authority,
      client_id: clientId,
      redirect_uri: `${location.origin}/`,
      response_type: 'code',
      scope: 'openid email',
      // Go straight to Google instead of Cognito's provider picker
      extraQueryParams: { identity_provider: 'Google' },
      // Keep the session across tabs and reloads; renewed with the refresh token
      userStore: new WebStorageStateStore({ store: localStorage }),
      automaticSilentRenew: true,
    })
  : null

/** Finishes a sign-in redirect if there is one, then reports whether a valid session exists. */
export async function initAuth(): Promise<boolean> {
  if (!userManager) return true
  const params = new URLSearchParams(location.search)
  if (params.has('code') && params.has('state')) {
    try {
      await userManager.signinRedirectCallback()
    } finally {
      // Drop ?code=&state= from the address bar either way
      history.replaceState(null, '', `${location.pathname}${location.hash}`)
    }
  }
  if (params.has('error')) {
    history.replaceState(null, '', `${location.pathname}${location.hash}`)
    throw new Error(params.get('error_description') || params.get('error') || 'Sign-in failed')
  }
  let user = await userManager.getUser()
  if (user?.expired) {
    try {
      user = await userManager.signinSilent()
    } catch {
      user = null
    }
  }
  userEmail.value = (user?.profile.email as string) ?? ''
  return !!user && !user.expired
}

export function login() {
  return userManager?.signinRedirect()
}

export async function logout() {
  if (!userManager) return
  await userManager.removeUser()
  // Cognito's logout endpoint isn't in its OIDC metadata, so build it by hand
  location.href =
    `${cognitoDomain}/logout?client_id=${encodeURIComponent(clientId)}` +
    `&logout_uri=${encodeURIComponent(`${location.origin}/`)}`
}

/** The API's JWT authorizer checks the ID token: unlike the access token it carries the email. */
export async function getIdToken(forceRefresh = false): Promise<string | undefined> {
  if (!userManager) return undefined
  let user = await userManager.getUser()
  if (!user) return undefined
  if (forceRefresh || user.expired) {
    try {
      user = await userManager.signinSilent()
    } catch {
      return undefined
    }
  }
  return user?.id_token
}
