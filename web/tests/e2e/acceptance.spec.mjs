import { test, expect } from 'playwright/test'
import { createServer } from 'node:net'
import { auditReadability } from './readability.mjs'

async function freePort() {
  const listener = createServer()
  await new Promise((resolve, reject) => {
    listener.once('error', reject)
    listener.listen(0, '127.0.0.1', resolve)
  })
  const port = listener.address().port
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()))
  return port
}

const savedConfig = async (request) => {
  const response = await request.get('/api/config')
  await expect(response).toBeOK()
  return response.json()
}
const saved = (page) => expect(page.locator('.save-status')).toHaveText('Saved')
let browserErrors

test.beforeEach(async ({ page, request }) => {
  browserErrors = []
  page.on('pageerror', (error) => browserErrors.push(error.message))
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type()) && !/Failed to load resource:.*(?:400|503) \(/.test(message.text())) browserErrors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400 && ![400, 503].includes(response.status())) browserErrors.push(`${response.status()} ${response.url()}`)
  })
  const status = await request.get('/api/server/status')
  await expect(status).toBeOK()
  if ((await status.json()).running) await expect(await request.post('/api/server/stop')).toBeOK()
  await expect(await request.delete('/api/logs')).toBeOK()
  const config = {
    version: '0.1.0',
    server: { port: await freePort(), prefix: '/api', cors: { enabled: true, origins: ['*'] }, latency: { min: 0, max: 0 } },
    auth: { enabled: false, header: 'Authorization', scheme: 'Bearer', tokens: [] },
    endpoints: ['/users', '/health'].map((path) => ({
      id: path.slice(1), method: 'GET', path, description: '',
      cases: [{ id: 'success', name: 'Success', priority: 1, match: {}, response: { status: 200, body: { message: 'Original response' } } }],
    })),
  }
  await expect(await request.post('/api/config/import', { headers: { 'Content-Type': 'text/yaml' }, data: JSON.stringify(config) })).toBeOK()
  await page.goto('/')
  await expect(page).toHaveTitle('Mockery — API workspace')
  await expect(page).toHaveURL('http://127.0.0.1:14576/')
  await expect(page.getByRole('textbox', { name: 'Endpoint path', exact: true })).toHaveValue('/users')
  await saved(page)
})

test.afterEach(async ({ page, request }, testInfo) => {
  try {
    if (testInfo.status === 'passed') {
      expect(browserErrors).toEqual([])
      await expect(page.locator('vite-error-overlay')).toHaveCount(0)
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const screenshot = testInfo.outputPath('acceptance.png')
      await page.screenshot({ path: screenshot })
      await testInfo.attach('Final screen', { path: screenshot, contentType: 'image/png' })
    }
  } finally {
    const status = await request.get('/api/server/status')
    await expect(status).toBeOK()
    if ((await status.json()).running) await expect(await request.post('/api/server/stop')).toBeOK()
  }
})

test('settings navigation preserves selection and saved configuration', async ({ page, request }) => {
  await page.getByRole('button', { name: 'GET /health', exact: true }).click()
  await page.getByRole('button', { name: 'Server settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Server settings', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: /^API prefix/ }).fill('/v2')
  await saved(page)
  await page.getByRole('checkbox', { name: 'Enable CORS', exact: true }).uncheck()
  await saved(page)
  await page.getByRole('button', { name: 'Authentication', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Authentication', exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Enable token matching', exact: true }).check()
  await saved(page)
  await page.getByRole('textbox', { name: 'Header name', exact: true }).fill('X-Api-Key')
  await saved(page)
  await page.getByRole('button', { name: 'Request logs', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No requests yet', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Endpoints', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Endpoint path', exact: true })).toHaveValue('/health')
  const config = await savedConfig(request)
  expect(config.server.prefix).toBe('/v2')
  expect(config.server.cors.enabled).toBe(false)
  expect(config.auth.enabled).toBe(true)
  expect(config.auth.header).toBe('X-Api-Key')
  await page.reload()
  await page.getByRole('button', { name: 'Server settings', exact: true }).click()
  await expect(page.getByRole('textbox', { name: /^API prefix/ })).toHaveValue('/v2')
  await expect(page.getByRole('checkbox', { name: 'Enable CORS', exact: true })).not.toBeChecked()
  await page.getByRole('button', { name: 'Authentication', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Enable token matching', exact: true })).toBeChecked()
  await expect(page.getByRole('textbox', { name: 'Header name', exact: true })).toHaveValue('X-Api-Key')
})

test('editing and restarting activates the saved response, port and prefix', async ({ page, request }) => {
  const initial = await savedConfig(request)
  const originalURL = `http://127.0.0.1:${initial.server.port}/api/users`
  await page.getByRole('button', { name: 'Start server', exact: true }).click()
  await expect(page.getByText(`Running on :${initial.server.port}`, { exact: true })).toBeVisible()
  expect(await (await request.get(originalURL)).json()).toEqual({ message: 'Original response' })
  await page.getByRole('textbox', { name: 'Endpoint description', exact: true }).fill('Updated users endpoint')
  await page.getByRole('textbox', { name: 'Endpoint path', exact: true }).fill('/people')
  await page.getByRole('textbox', { name: 'Case name', exact: true }).fill('Updated response')
  await page.getByRole('spinbutton', { name: 'Status code', exact: true }).fill('201')
  await page.getByRole('textbox', { name: 'Response body (JSON)', exact: true }).fill('{"message":"Updated response"}')
  await saved(page)
  const nextPort = await freePort()
  await page.getByRole('button', { name: 'Server settings', exact: true }).click()
  await page.getByRole('spinbutton', { name: /^Port/ }).fill(String(nextPort))
  await page.getByRole('textbox', { name: /^API prefix/ }).fill('/v2')
  await saved(page)
  await expect(page.getByText('Restart required', { exact: true })).toBeVisible()
  await expect(page.getByText(`Running on :${initial.server.port}`, { exact: true })).toBeVisible()
  const oldResponse = await request.get(originalURL)
  expect(oldResponse.status()).toBe(200)
  expect(await oldResponse.json()).toEqual({ message: 'Original response' })
  await page.getByRole('button', { name: 'Restart server', exact: true }).click()
  await expect(page.getByText(`Running on :${nextPort}`, { exact: true })).toBeVisible()
  await expect(page.getByText('Restart required', { exact: true })).toHaveCount(0)
  const updated = await request.get(`http://127.0.0.1:${nextPort}/v2/people`)
  expect(updated.status()).toBe(201)
  expect(await updated.json()).toEqual({ message: 'Updated response' })
  await page.getByRole('button', { name: 'Request logs', exact: true }).click()
  await expect(page.getByRole('cell', { name: '/v2/people', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: '201', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Updated response', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Stop server', exact: true }).click()
  await expect(page.getByText('Stopped', { exact: true })).toBeVisible()
})

test('saving and failed saves keep the latest draft and offer a working retry', async ({ page, request }) => {
  const writes = []
  let release
  const held = new Promise((resolve) => { release = resolve })
  await page.route('**/api/endpoints/users', async (route) => {
    if (route.request().method() !== 'PUT') return route.continue()
    writes.push(route.request().postDataJSON().description)
    if (writes.length <= 2) {
      if (writes.length === 1) await held
      return route.fulfill({ status: 503, json: { error: 'Temporarily unavailable. Retry saving.' } })
    }
    return route.continue()
  })
  const description = page.getByRole('textbox', { name: 'Endpoint description', exact: true })
  try {
    await description.fill('First draft')
    await expect(page.locator('.save-status')).toHaveText('Saving…')
    await description.fill('Latest retained draft')
    await expect(description).toHaveValue('Latest retained draft')
    await expect(page.getByRole('button', { name: 'Start server', exact: true })).toBeDisabled()
  } finally { release() }
  await expect(page.locator('.save-status')).toHaveText('Save failed')
  await expect(page.getByRole('alert')).toContainText('Temporarily unavailable. Retry saving.')
  await expect(description).toHaveValue('Latest retained draft')
  expect((await savedConfig(request)).endpoints[0].description).toBe('')
  await expect(page.getByRole('button', { name: 'Start server', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Retry save', exact: true }).click()
  await saved(page)
  expect(writes).toEqual(['First draft', 'Latest retained draft', 'Latest retained draft'])
  expect((await savedConfig(request)).endpoints[0].description).toBe('Latest retained draft')
  await expect(page.getByRole('button', { name: 'Start server', exact: true })).toBeEnabled()
  await page.reload()
  await expect(description).toHaveValue('Latest retained draft')
})

test('validation identifies the field and preserves invalid JSON for correction', async ({ page, request }) => {
  const status = page.getByRole('spinbutton', { name: 'Status code', exact: true })
  await status.fill('999')
  await expect(page.locator('.save-status')).toHaveText('Save failed')
  await expect(page.getByRole('alert')).toContainText('Endpoint #1 (GET /users), case #1 "Success"')
  await expect(page.getByRole('alert')).toContainText('100 to 599')
  await expect(status).toHaveValue('999')
  expect((await savedConfig(request)).endpoints[0].cases[0].response.status).toBe(200)
  await status.fill('200')
  await saved(page)
  const body = page.getByRole('textbox', { name: 'Response body (JSON)', exact: true })
  const draft = '{\n  "message": "Kept draft",\n}'
  await body.fill(draft)
  await expect(body).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('alert')).toContainText('remove trailing commas')
  await page.getByRole('tab', { name: 'Match rules', exact: true }).click()
  await page.getByRole('tab', { name: 'Response', exact: true }).click()
  await expect(body).toHaveValue(draft)
  expect((await savedConfig(request)).endpoints[0].cases[0].response.body).toEqual({ message: 'Original response' })
  await body.fill('{"message":"Corrected response"}')
  await saved(page)
  await expect(body).toHaveAttribute('aria-invalid', 'false')
  expect((await savedConfig(request)).endpoints[0].cases[0].response.body).toEqual({ message: 'Corrected response' })
})

test('keyboard navigation shows focus and returns it after closing case actions', async ({ page }) => {
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to main content', exact: true })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await skip.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: 'HTTP method', exact: true })).toBeFocused()
  const actions = page.getByRole('button', { name: 'Case actions', exact: true })
  for (let steps = 0; steps < 25; steps++) {
    const focus = await page.evaluate(auditReadability)
    expect(focus.focusStyle).toBe('solid')
    expect(focus.focusWidth).toBeGreaterThanOrEqual(2)
    expect(focus.focusContrast).toBeGreaterThanOrEqual(3)
    if (await actions.evaluate((element) => element === document.activeElement)) break
    await page.keyboard.press('Tab')
  }
  await expect(actions).toBeFocused()
  await actions.press('Enter')
  await expect(actions).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Tab')
  const remove = page.getByRole('button', { name: 'Delete case', exact: true })
  await expect(remove).toBeFocused()
  await remove.press('Escape')
  await expect(actions).toBeFocused()
  await expect(actions).toHaveAttribute('aria-expanded', 'false')
  await actions.press('Enter')
  await page.keyboard.press('Tab')
  page.once('dialog', (dialog) => dialog.dismiss())
  await remove.press('Enter')
  await expect(actions).toBeFocused()
  await expect(actions).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Tab')
  const response = page.getByRole('tab', { name: 'Response', exact: true })
  const match = page.getByRole('tab', { name: 'Match rules', exact: true })
  await expect(response).toBeFocused()
  await response.press('ArrowLeft')
  await expect(match).toBeFocused()
  await expect(match).toHaveAttribute('aria-selected', 'true')
  await match.press('End')
  await expect(response).toBeFocused()
  await expect(response).toHaveAttribute('aria-selected', 'true')
  await response.press('Home')
  await expect(match).toBeFocused()
  await match.press('ArrowRight')
  const body = page.getByRole('textbox', { name: 'Response body (JSON)', exact: true })
  await body.press('Tab')
  await expect(page.getByRole('checkbox', { name: 'Response latency override', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(body).toBeFocused()
  await expect(page.locator('.code-editor')).toHaveCSS('outline-style', 'solid')
  await page.getByRole('button', { name: 'Endpoints', exact: true }).press('Tab')
  await expect(page.getByRole('button', { name: 'Server settings', exact: true })).toBeFocused()
  const sidebarFocus = await page.evaluate(auditReadability)
  expect(sidebarFocus.focusContrast).toBeGreaterThanOrEqual(3)
  expect(sidebarFocus.focusWidth).toBeGreaterThanOrEqual(2)
})

test('text, placeholders and controls remain readable and fit each workspace view', async ({ page, request }) => {
  const config = await savedConfig(request)
  await page.getByRole('button', { name: 'Start server', exact: true }).click()
  await expect(page.getByText(`Running on :${config.server.port}`, { exact: true })).toBeVisible()
  await expect(await request.get(`http://127.0.0.1:${config.server.port}/api/users`)).toBeOK()
  await page.getByRole('button', { name: 'Stop server', exact: true }).click()
  await expect(page.getByText('Stopped', { exact: true })).toBeVisible()
  const check = async (view) => {
    await expect.poll(async () => (await page.evaluate(auditReadability)).failures, { message: `${view}: settled text contrast` }).toEqual([])
    const result = await page.evaluate(auditReadability)
    expect(result.checked, view).toBeGreaterThan(10)
    expect(result.failures, `${view}: text contrast`).toEqual([])
    expect(result.clippedControls, `${view}: clipped controls`).toEqual([])
    expect(result.overflow, `${view}: page overflow`).toBe(false)
  }
  await check('Endpoint response')
  await page.getByRole('tab', { name: 'Match rules', exact: true }).click()
  await check('Match rules')
  await page.getByRole('button', { name: 'Server settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Server settings', exact: true })).toBeVisible()
  await check('Server settings')
  await page.getByRole('button', { name: 'Authentication', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Enable token matching', exact: true }).check()
  await page.getByRole('button', { name: 'Add token', exact: true }).click()
  await saved(page)
  await check('Authentication with empty token fields')
  await page.getByRole('button', { name: 'Request logs', exact: true }).click()
  await expect(page.getByRole('cell', { name: '/api/users', exact: true })).toBeVisible()
  await check('Request logs')
})
