import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'

test('Kestrel proxies bodyless and streamed responses without application errors', { timeout: 20000 }, async t => {
  const upstream = createServer((req, res) => {
    if (req.url === '/interrupted') {
      res.setHeader('Content-Length', '100')
      res.write('partial')
      setTimeout(() => res.destroy(), 250)
      return
    }
    res.statusCode = Number(req.url.slice(1))
    res.setHeader('Connection', 'X-Upstream')
    res.setHeader('X-Upstream', 'private')
    if (res.statusCode === 200) {
      res.setHeader('Content-Type', 'text/plain')
      res.write('hello ')
      res.end('world')
    } else if (res.statusCode === 422) {
      res.setHeader('Content-Type', 'application/problem+json')
      res.end('{"status":422}')
    } else res.end()
  }).listen(0, '127.0.0.1')
  t.after(() => upstream.close())
  await once(upstream, 'listening')
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const origin = 'http://127.0.0.1:' + probe.address().port
  probe.close()
  const app = spawn('dotnet', ['bin/Debug/net10.0/AtlasPay.WebApplication.dll'], {
    cwd: new URL('../', import.meta.url),
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      Kestrel__Endpoints__Http__Url: origin,
      AtlasPay__Keycloak__OnboardingClientSecret: 'test',
      AtlasPay__Apis__FinanceBaseUrl: 'http://127.0.0.1:' + upstream.address().port
    }
  })
  t.after(() => app.kill())
  let logs = ''
  app.stderr.on('data', data => { logs += data })
  app.stdout.on('data', data => { logs += data })
  for (let i = 0; i < 100; i++) {
    if (i === 99 || app.exitCode !== null) throw new Error(logs)
    if (await fetch(origin + '/health').catch(() => null)) break
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  logs = ''
  for (const status of [204, 205, 304, 200, 422]) {
    const response = await fetch(origin + '/gateway/finance/' + status)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('x-upstream'), null)
    if (status === 422) {
      assert.equal(response.headers.get('content-type'), 'application/problem+json')
      assert.deepEqual(await response.json(), { status: 422 })
    } else {
      assert.equal(await response.text(), status === 200 ? 'hello world' : '')
    }
  }
  const interrupted = await fetch(origin + '/gateway/finance/interrupted')
  assert.equal(interrupted.status, 200)
  await assert.rejects(interrupted.text())
  for (let i = 0; i < 50 && !logs.includes('Gateway transfer failed'); i++)
    await new Promise(resolve => setTimeout(resolve, 20))
  assert.match(logs, /Gateway transfer failed/)
  assert.doesNotMatch(logs, /ResponseStarted|UnhandledException|ApplicationError|InvalidOperationException/)
})

