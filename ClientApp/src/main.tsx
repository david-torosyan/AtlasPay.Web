import { Logo } from './components/Logo'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider, type AuthProviderProps } from 'react-oidc-context'
import { InMemoryWebStorage, Log, WebStorageStateStore } from 'oidc-client-ts'
import App from './App'
import { loadConfig } from './config'
import type { PublicConfig } from './types'
import './styles.css'
import './studio.css'
import './workspace.css'
import './controls.css'
import { oidcStatePrefix, returnPath } from './session'
import { AppearanceProvider } from './appearance'
import { createLogger, describeError } from './logger'

const log = createLogger('bootstrap')

// Surface every oidc-client-ts internal step (metadata discovery, redirects, token exchange).
Log.setLogger(console)
Log.setLevel(Log.INFO)

// Sign-in buttons fire async redirects; a swallowed rejection must still reach the console.
window.addEventListener('unhandledrejection', (event) => {
  log.error(`Unhandled promise rejection: ${describeError(event.reason)}`, event.reason)
})
window.addEventListener('error', (event) => {
  log.error(`Uncaught error: ${event.message} (${event.filename}:${event.lineno})`)
})

function Bootstrap() {
  const [config, setConfig] = useState<PublicConfig>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    loadConfig().then(setConfig).catch((reason: Error) => {
      log.error(`Bootstrap aborted: ${reason.message}`)
      setError(reason.message)
    })
  }, [])

  if (error) return <div className="boot-error"><Logo /><h1>AtlasPay is unavailable</h1><p>{error}</p><button className="button primary" onClick={()=>window.location.reload()}>Try again</button></div>
  if (!config) return <div className="app-loader" role="status"><Logo /><p>Opening AtlasPay…</p></div>

  const oidcConfig: AuthProviderProps = {
    authority: config.authority,
    client_id: config.clientId,
    redirect_uri: config.redirectUrl,
    silent_redirect_uri: config.silentRedirectUrl,
    post_logout_redirect_uri: config.postLogoutRedirectUrl,
    response_type: 'code',
    scope: config.scope,
    automaticSilentRenew: false,
    accessTokenExpiringNotificationTimeInSeconds: 60,
    silentRequestTimeoutInSeconds: 10,
    monitorSession: true,
    stateStore: new WebStorageStateStore({ store: window.sessionStorage, prefix: oidcStatePrefix }),
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    onSigninCallback: (user) => {
      const state = user?.state as { returnUrl?: unknown } | undefined
      const target = returnPath(state?.returnUrl)
      log.info(`Sign-in callback completed. authenticated=${Boolean(user)} returnUrl=${target}`)
      window.history.replaceState({}, document.title, target)
    },
  }

  log.info('Mounting AuthProvider.', {
    authority: oidcConfig.authority,
    clientId: oidcConfig.client_id,
    redirectUri: oidcConfig.redirect_uri,
    silentRedirectUri: oidcConfig.silent_redirect_uri,
    scope: oidcConfig.scope,
  })
  if (!(config.scope ?? '').split(' ').includes('openid')) {
    log.error(
      `Keycloak scope configuration is invalid: "${config.scope}". Sign-in cannot complete without the 'openid' scope. ` +
      `Set AtlasPay__Keycloak__Scopes (e.g. "openid profile email") on the web server.`)
  }

  return (
    <AuthProvider {...oidcConfig}>
      <BrowserRouter>
        <App config={config} />
      </BrowserRouter>
    </AuthProvider>
  )
}

createRoot(document.getElementById('root')!).render(<AppearanceProvider><Bootstrap /></AppearanceProvider>)
