import type { AuthContextProps } from 'react-oidc-context'
import { createLogger, describeError } from './logger'

const log = createLogger('session')

export const oidcStatePrefix = 'atlaspay.oidc.'
const signedOutKey = 'atlaspay.signed-out'

export function isWorkspacePath(pathname: string) {
  return ['/dashboard', '/accounts', '/payments', '/notifications'].includes(pathname.replace(/\/+$/, ''))
}

export function returnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/dashboard'
  const url = new URL(value, window.location.origin)
  return url.origin === window.location.origin && isWorkspacePath(url.pathname)
    ? `${url.pathname}${url.search}${url.hash}` : '/dashboard'
}

export function currentPath() {
  return returnPath(`${window.location.pathname}${window.location.search}${window.location.hash}`)
}

export function wasSignedOut() {
  return window.sessionStorage.getItem(signedOutKey) === 'true'
}

export async function signIn(auth: AuthContextProps, path = currentPath()) {
  const returnUrl = returnPath(path)
  log.info(`Sign-in requested. returnUrl=${returnUrl}`)
  try {
    window.sessionStorage.removeItem(signedOutKey)
    await auth.clearStaleState()
    log.info('Stale OIDC state cleared; redirecting to the identity provider…')
    await auth.signinRedirect({ prompt: 'login', max_age: 0, state: { returnUrl } })
    log.info('signinRedirect initiated; the browser should now navigate to Keycloak.')
  } catch (reason) {
    log.error(`Sign-in redirect failed before leaving the app: ${describeError(reason)}`, reason)
    throw reason
  }
}

export async function signOut(auth: AuthContextProps, redirectUrl: string) {
  log.info(`Sign-out requested. postLogoutRedirectUrl=${redirectUrl}`)
  try {
    const idToken = auth.user?.id_token
    window.sessionStorage.setItem(signedOutKey, 'true')
    auth.stopSilentRenew()
    await auth.removeUser()
    // Only transient AtlasPay OAuth state is stored; credentials and banking data stay in memory.
    Object.keys(window.sessionStorage).filter((key) => key.startsWith(oidcStatePrefix))
      .forEach((key) => window.sessionStorage.removeItem(key))
    log.info('Local session cleared; redirecting to the identity provider for logout…')
    await auth.signoutRedirect({ id_token_hint: idToken, post_logout_redirect_uri: redirectUrl })
  } catch (reason) {
    log.error(`Sign-out redirect failed: ${describeError(reason)}`, reason)
    throw reason
  }
}
