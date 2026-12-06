/* Central UI logger: every critical flow (config, auth, routing, gateway calls) logs through here. */

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

function write(level: LogLevel, scope: string, message: string, detail?: unknown) {
  const line = `[AtlasPay ${new Date().toISOString()}] [${scope}] ${message}`
  if (detail !== undefined) {
    console[level](line, detail)
  } else {
    console[level](line)
  }
}

export interface ScopedLogger {
  debug: (message: string, detail?: unknown) => void
  info: (message: string, detail?: unknown) => void
  warn: (message: string, detail?: unknown) => void
  error: (message: string, detail?: unknown) => void
}

export function createLogger(scope: string): ScopedLogger {
  return {
    debug: (message, detail) => write('debug', scope, message, detail),
    info: (message, detail) => write('info', scope, message, detail),
    warn: (message, detail) => write('warn', scope, message, detail),
    error: (message, detail) => write('error', scope, message, detail),
  }
}

export function describeError(reason: unknown): string {
  if (reason instanceof Error) return `${reason.name}: ${reason.message}`
  return String(reason)
}
