import type { PublicConfig } from './types'
import { createLogger, describeError } from './logger'

const log = createLogger('config')

let configPromise: Promise<PublicConfig> | undefined

export function loadConfig(): Promise<PublicConfig> {
  configPromise ??= (async () => {
    log.info('Loading public configuration from /api/config…')
    let response: Response
    try {
      response = await fetch('/api/config')
    } catch (reason) {
      log.error(`Network failure while loading /api/config: ${describeError(reason)}`)
      throw new Error('AtlasPay configuration could not be loaded.')
    }
    if (!response.ok) {
      log.error(`/api/config responded with HTTP ${response.status} ${response.statusText}.`)
      throw new Error('AtlasPay configuration could not be loaded.')
    }
    const config = (await response.json()) as PublicConfig
    log.info('Public configuration loaded.', {
      authority: config.authority,
      clientId: config.clientId,
      scope: config.scope,
      redirectUrl: config.redirectUrl,
      silentRedirectUrl: config.silentRedirectUrl,
      postLogoutRedirectUrl: config.postLogoutRedirectUrl,
      financeApiUrl: config.financeApiUrl,
      notificationApiUrl: config.notificationApiUrl,
    })
    return config
  })()
  return configPromise
}
