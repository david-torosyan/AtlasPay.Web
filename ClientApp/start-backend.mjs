import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const secretKey = 'ONBOARDING_CLIENT_SECRET'
const secret = process.env.AtlasPay__Keycloak__OnboardingClientSecret ||
  process.env[secretKey] ||
  (existsSync('../.env') && parseEnv(readFileSync('../.env', 'utf8'))[secretKey])

if (!secret) {
  throw new Error('Set AtlasPay__Keycloak__OnboardingClientSecret or define ' + secretKey + ' in ../.env.')
}

const result = spawnSync('dotnet', ['run', '--project', 'AtlasPay.WebApplication.csproj', '--no-launch-profile'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ASPNETCORE_ENVIRONMENT: 'Development',
    DOTNET_ENVIRONMENT: 'Development',
    AtlasPay__Keycloak__OnboardingClientSecret: secret
  }
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
