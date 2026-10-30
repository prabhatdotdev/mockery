import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let vite, store, buildCurlRequest, api
const realFetch = globalThis.fetch
const fixture = {
  version: '0.1.0',
  server: { port: 8080, prefix: '/api', cors: { enabled: true, origins: ['*'] }, latency: { min: 0, max: 0 } },
  auth: { enabled: false, header: 'Authorization', scheme: 'Bearer', tokens: [] },
  endpoints: [{ id: 'users', method: 'GET', path: '/users', description: '', cases: [{ id: 'ok', name: 'Success', priority: 1, match: {}, response: { status: 200, body: {} } }] }],
}
const ok = (body = {}) => new Response(JSON.stringify(body), { status: 200 })
before(async () => {
  vite = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false }, appType: 'custom' })
  const module = await vite.ssrLoadModule('/src/store/useStore.ts')
  store = module.useStore
  ;({ buildCurlRequest } = await vite.ssrLoadModule('/src/lib/curl.ts'))
  api = await vite.ssrLoadModule('/src/lib/api.ts')
})
after(async () => { globalThis.fetch = realFetch; await vite?.close() })

test('autosaves keep optimistic text and persist edits in typing order', async () => {
  store.setState({ config: structuredClone(fixture), error: null })
  const writes = []
  let release, firstStarted
  const firstSeen = new Promise((resolve) => { firstStarted = resolve })
  const held = new Promise((resolve) => { release = resolve })
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body)
    writes.push(body.description)
    if (body.description === 'first') { firstStarted(); await held }
    return ok(body)
  }
  const endpoint = fixture.endpoints[0]
  const first = store.getState().editEndpoint('users', { ...endpoint, description: 'first' })
  await firstSeen
  const second = store.getState().editEndpoint('users', { ...endpoint, description: 'second' })
  assert.equal(store.getState().config.endpoints[0].description, 'second')
  assert.deepEqual(writes, ['first'], 'the second request must wait for the first')
  release()
  await Promise.all([first, second])
  assert.deepEqual(writes, ['first', 'second'])
  assert.equal(store.getState().config.endpoints[0].description, 'second')
  assert.equal(store.getState().saving, 0)
})

test('failed saves stay visible and do not block later writes', async () => {
  globalThis.fetch = async () => new Response('validation failed', { status: 400 })
  await store.getState().setServer(fixture.server)
  assert.match(store.getState().error, /Could not save changes.*400/)
  assert.equal(store.getState().saving, 0)
  let saved = false
  globalThis.fetch = async () => { saved = true; return ok() }
  await store.getState().setServer({ ...fixture.server, port: 9090 })
  assert.equal(saved, true)
  assert.equal(store.getState().config.server.port, 9090)
})

test('import replaces editor state even when endpoint IDs are reused', async () => {
  const revision = store.getState().revision
  globalThis.fetch = async () => ok(fixture)
  assert.equal(await store.getState().importConfig('version: 0.1.0'), true)
  assert.equal(store.getState().selectedEndpointId, 'users')
  assert.equal(store.getState().revision, revision + 1)
  assert.equal(store.getState().error, null)
  store.getState().setView('server')
  store.getState().selectEndpoint('users')
  assert.equal(store.getState().view, 'endpoints')
})

test('running edits show pending changes and restart activates the saved port', async () => {
  store.setState({ config: structuredClone(fixture), status: { running: true, port: 8080, pendingChanges: false }, error: null })
  let running = true
  let activePort = 8080
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push(url)
    if (url === '/api/server/stop') running = false
    if (url === '/api/server/start') { running = true; activePort = 9090 }
    if (url === '/api/server/status') return ok({ running, port: activePort, pendingChanges: activePort !== 9090 })
    return ok(options?.body ? JSON.parse(options.body) : {})
  }
  await store.getState().setServer({ ...fixture.server, port: 9090 })
  assert.equal(store.getState().status.port, 8080, 'keep displaying the active port')
  assert.equal(store.getState().status.pendingChanges, true)
  store.setState({ error: 'An earlier startup failed.' })
  await store.getState().restartMockServer()
  assert.equal(store.getState().status.port, 9090)
  assert.equal(store.getState().status.pendingChanges, false)
  assert.equal(store.getState().error, null)
  assert.ok(calls.indexOf('/api/config/server') < calls.indexOf('/api/server/stop'))
  assert.ok(calls.indexOf('/api/server/stop') < calls.indexOf('/api/server/start'))
})

test('an older status poll cannot overwrite a completed lifecycle action', async () => {
  store.setState({ status: { running: true, port: 8080, pendingChanges: true } })
  let release, notify
  const held = new Promise((resolve) => { release = resolve })
  const started = new Promise((resolve) => { notify = resolve })
  let firstStatus = true
  let running = true
  globalThis.fetch = async (url) => {
    if (url === '/api/server/status' && firstStatus) { firstStatus = false; notify(); await held; return ok({ running: false, port: 8080, pendingChanges: false }) }
    if (url === '/api/server/stop') running = false
    if (url === '/api/server/start') running = true
    return ok({ running, port: 9090, pendingChanges: false })
  }
  const poll = store.getState().refreshStatus()
  await started
  await store.getState().restartMockServer()
  release()
  await poll
  assert.equal(store.getState().status.running, true)
  assert.equal(store.getState().status.port, 9090)
})

test('rejected optimistic edits block activation until that configuration is saved', async () => {
  store.setState({ config: structuredClone(fixture), status: { running: true, port: 8080, pendingChanges: false }, error: null, saveErrors: {} })
  const calls = []
  globalThis.fetch = async (url) => { calls.push(url); return new Response('cases must not be empty', { status: 400 }) }
  await store.getState().editEndpoint('users', { ...fixture.endpoints[0], cases: [] })
  store.getState().clearError()
  await store.getState().restartMockServer()
  assert.equal(calls.includes('/api/server/stop'), false, 'do not stop a working server for rejected edits')
  assert.equal(calls.includes('/api/server/start'), false)
  assert.match(store.getState().error, /unsaved changes/)
  globalThis.fetch = async () => ok()
  await store.getState().setServer(fixture.server)
  assert.ok(store.getState().saveErrors['endpoint:users'], 'saving a different section must not hide the rejected endpoint')
  await store.getState().editEndpoint('users', fixture.endpoints[0])
  assert.deepEqual(store.getState().saveErrors, {})
  assert.equal(store.getState().error, null)
})

test('retry preserves the latest failed draft and cannot enqueue duplicate retries', async () => {
  store.setState({ config: structuredClone(fixture), error: null, saveErrors: {}, saveRetries: {} })
  globalThis.fetch = async () => new Response('temporarily unavailable', { status: 503 })
  await store.getState().editEndpoint('users', { ...fixture.endpoints[0], description: 'first draft' })
  await store.getState().editEndpoint('users', { ...fixture.endpoints[0], description: 'latest draft' })
  assert.equal(store.getState().config.endpoints[0].description, 'latest draft')
  store.getState().clearError()

  let release, notify
  const held = new Promise((resolve) => { release = resolve })
  const started = new Promise((resolve) => { notify = resolve })
  const writes = []
  globalThis.fetch = async (_url, options) => {
    writes.push(JSON.parse(options.body))
    notify()
    await held
    return ok()
  }
  const retry = store.getState().retrySaves()
  await started
  assert.equal(store.getState().saving, 1)
  await store.getState().retrySaves()
  assert.equal(writes.length, 1)
  assert.equal(writes[0].description, 'latest draft')
  assert.equal(store.getState().config.endpoints[0].description, 'latest draft')
  release()
  await retry
  assert.equal(store.getState().saving, 0)
  assert.deepEqual(store.getState().saveErrors, {})
  assert.deepEqual(store.getState().saveRetries, {})
  assert.equal(store.getState().error, null)
})

test('a partial retry keeps only unresolved saves and retains edits across sections', async () => {
  store.setState({ config: structuredClone(fixture), error: null, saveErrors: {}, saveRetries: {} })
  globalThis.fetch = async () => new Response('offline', { status: 503 })
  await store.getState().setServer({ ...fixture.server, port: 9090 })
  await store.getState().setAuth({ ...fixture.auth, enabled: true })

  globalThis.fetch = async (url) => url.endsWith('/auth') ? new Response('still offline', { status: 503 }) : ok()
  await store.getState().retrySaves()
  assert.deepEqual(Object.keys(store.getState().saveErrors), ['auth'])
  assert.deepEqual(Object.keys(store.getState().saveRetries), ['auth'])
  assert.equal(store.getState().config.server.port, 9090)
  assert.equal(store.getState().config.auth.enabled, true)

  const calls = []
  globalThis.fetch = async (url) => { calls.push(url); return ok() }
  await store.getState().retrySaves()
  assert.deepEqual(calls, ['/api/config/auth'])
  assert.deepEqual(store.getState().saveErrors, {})
  assert.equal(store.getState().error, null)
})

test('retry uses a corrected draft rather than replaying an older failed edit', async () => {
  store.setState({ config: structuredClone(fixture), error: null, saveErrors: {}, saveRetries: {} })
  globalThis.fetch = async () => new Response('invalid port', { status: 400 })
  await store.getState().setServer({ ...fixture.server, port: 99999 })
  globalThis.fetch = async () => ok()
  await store.getState().setServer({ ...fixture.server, port: 9090 })
  globalThis.fetch = async () => assert.fail('the corrected section must not be retried')
  await store.getState().retrySaves()
  assert.equal(store.getState().config.server.port, 9090)
  assert.deepEqual(store.getState().saveErrors, {})
})

test('failed endpoint actions and imports retain their requests for retry', async () => {
  store.setState({ config: structuredClone(fixture), error: null, saveErrors: {}, saveRetries: {} })
  const endpoint = { ...fixture.endpoints[0], id: 'new', path: '/new' }
  globalThis.fetch = async () => new Response('offline', { status: 503 })
  await store.getState().addEndpoint(endpoint)
  assert.equal(store.getState().config.endpoints.length, 1)
  globalThis.fetch = async (_url, options) => { assert.deepEqual(JSON.parse(options.body), endpoint); return ok(endpoint) }
  await store.getState().retrySaves()
  assert.equal(store.getState().config.endpoints.length, 2)

  globalThis.fetch = async () => new Response('offline', { status: 503 })
  await store.getState().removeEndpoint('new')
  assert.equal(store.getState().config.endpoints.length, 2)
  globalThis.fetch = async (url, options) => { assert.equal(url, '/api/endpoints/new'); assert.equal(options.method, 'DELETE'); return ok() }
  await store.getState().retrySaves()
  assert.equal(store.getState().config.endpoints.length, 1)

  const yaml = 'version: 0.1.0\n# retained import'
  globalThis.fetch = async () => new Response('offline', { status: 503 })
  assert.equal(await store.getState().importConfig(yaml), false)
  assert.equal(store.getState().config.endpoints[0].id, 'users')
  globalThis.fetch = async (_url, options) => { assert.equal(options.body, yaml); return ok(fixture) }
  await store.getState().retrySaves()
  assert.deepEqual(store.getState().saveErrors, {})
  assert.deepEqual(store.getState().saveRetries, {})
})

test('the example project preserves settings, selects a successful GET, and loads once', async () => {
  const config = structuredClone(fixture)
  config.endpoints = []
  config.server.port = 9090
  config.server.prefix = '/custom'
  config.auth = { ...config.auth, enabled: true, tokens: [{ label: 'admin', value: 'secret' }] }
  store.setState({ config, status: { running: false, port: 9090, pendingChanges: false }, error: null, saveErrors: {}, saveRetries: {}, busy: false })
  const writes = []
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/endpoints')
    writes.push(JSON.parse(options.body))
    return ok()
  }
  await Promise.all([store.getState().loadExampleProject(), store.getState().loadExampleProject()])
  await store.getState().loadExampleProject()
  assert.equal(writes.length, 2, 'repeated activation must not duplicate the example')
  assert.deepEqual(store.getState().config.server, config.server)
  assert.deepEqual(store.getState().config.auth, config.auth)
  assert.deepEqual(writes.map((endpoint) => [endpoint.method, endpoint.path, endpoint.cases[0].response.status]), [['GET', '/tasks', 200], ['POST', '/tasks', 201]])
  assert.equal(store.getState().selectedEndpointId, writes[0].id)
  assert.equal(store.getState().view, 'endpoints')
  assert.deepEqual(writes[0].cases[0].match, {})
  assert.equal(writes[0].cases[0].response.body.tasks.length, 1)
})

test('a partially failed example load preserves successful endpoints and can be retried', async () => {
  store.setState({ config: { ...structuredClone(fixture), endpoints: [] }, error: null, saveErrors: {}, saveRetries: {} })
  let attempt = 0
  globalThis.fetch = async () => ++attempt === 1 ? new Response('offline', { status: 503 }) : ok()
  await store.getState().loadExampleProject()
  assert.equal(store.getState().config.endpoints.length, 1)
  assert.equal(store.getState().config.endpoints[0].method, 'POST')
  assert.equal(Object.keys(store.getState().saveErrors).length, 1)
  globalThis.fetch = async () => ok()
  await store.getState().retrySaves()
  assert.equal(store.getState().config.endpoints.length, 2)
  assert.equal(new Set(store.getState().config.endpoints.map((endpoint) => endpoint.id)).size, 2)
  assert.deepEqual(store.getState().saveErrors, {})
})

test('example loading waits for a healthy empty workspace', async () => {
  globalThis.fetch = async () => assert.fail('must not write into an unavailable or unsaved workspace')
  const empty = { ...structuredClone(fixture), endpoints: [] }
  for (const overrides of [{ config: null }, { busy: true }, { saving: 1 }, { saveErrors: { server: 'offline' } }]) {
    store.setState({ config: empty, busy: false, saving: 0, saveErrors: {}, ...overrides })
    await store.getState().loadExampleProject()
  }
  store.setState({ saving: 0, saveErrors: {}, busy: false })
})

test('copyable requests use the configured port, prefix and method with safe shell quoting', () => {
  const endpoint = { ...fixture.endpoints[0], path: "/it's?name=$(whoami)&role=admin" }
  const server = { ...fixture.server, port: 9090, prefix: '/custom/' }
  const request = buildCurlRequest(endpoint, server)
  assert.equal(request, "curl -i --globoff --request 'GET' 'http://localhost:9090/custom//it'\\''s?name=$(whoami)&role=admin'")
  assert.match(buildCurlRequest({ ...endpoint, method: 'POST' }, server), /--header 'Content-Type: application\/json' --data '\{\}'$/)
  assert.match(buildCurlRequest({ ...endpoint, method: 'HEAD' }, server), /--head /)
})

test('API errors display the validation message without JSON or HTTP wrappers', async () => {
  const message = 'Endpoint #1 (GET /users), case #1 "Admin users" — Status code (response.status): enter a whole number from 100 to 599'
  globalThis.fetch = async () => new Response(JSON.stringify({ error: message }), { status: 400 })
  for (const action of [() => api.updateEndpoint('users', fixture.endpoints[0]), () => api.deleteEndpoint('users'), api.exportYAML, () => api.importYAML('invalid'), api.clearLogs]) {
    await assert.rejects(action, { message })
  }
  store.setState({ config: structuredClone(fixture), error: null, saveErrors: {}, saveRetries: {} })
  await store.getState().editEndpoint('users', { ...fixture.endpoints[0], cases: [{ ...fixture.endpoints[0].cases[0], response: { status: 999 } }] })
  assert.equal(store.getState().error, `Could not save changes. ${message}`)
  assert.equal(store.getState().config.endpoints[0].cases[0].response.status, 999, 'retain the draft for correction')
  globalThis.fetch = async () => ok()
  await store.getState().editEndpoint('users', fixture.endpoints[0])
  assert.deepEqual(store.getState().saveErrors, {})
})

test('plain-text and empty error responses keep a useful HTTP fallback', async () => {
  globalThis.fetch = async () => new Response('upstream unavailable', { status: 503 })
  await assert.rejects(api.getConfig, { message: 'HTTP 503: upstream unavailable' })
  globalThis.fetch = async () => new Response('', { status: 502 })
  await assert.rejects(api.getConfig, { message: 'HTTP 502: Request failed. Please try again.' })
  globalThis.fetch = async () => new Response('{"error":42}', { status: 400 })
  await assert.rejects(api.getConfig, /HTTP 400/)
})
