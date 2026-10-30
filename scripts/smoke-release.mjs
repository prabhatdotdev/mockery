import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from 'playwright/test';

assert(process.env.MOCKERY_BINARY, 'Set MOCKERY_BINARY to the downloaded release binary');
assert(process.env.MOCKERY_EXPECTED_VERSION, 'Set MOCKERY_EXPECTED_VERSION to its release tag');
const binary = resolve(process.env.MOCKERY_BINARY);
const expectedVersion = process.env.MOCKERY_EXPECTED_VERSION;
if (process.env.MOCKERY_EXPECTED_ARCH) {
  assert.equal(process.arch, process.env.MOCKERY_EXPECTED_ARCH === 'amd64' ? 'x64' : process.env.MOCKERY_EXPECTED_ARCH);
}
if (process.platform !== 'win32') chmodSync(binary, 0o755);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = process.env.MOCKERY_SMOKE_OUTPUT || mkdtempSync(join(tmpdir(), 'mockery-release-smoke-'));
mkdirSync(output, { recursive: true });
const processes = [];
const browserErrors = [];
let browser;
let page;

async function freePort() {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function start(args) {
  const proc = spawn(binary, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  processes.push(proc);
  proc.output = '';
  for (const stream of [proc.stdout, proc.stderr]) stream.on('data', (data) => { proc.output += data.toString(); });
  await once(proc, 'spawn');
  return proc;
}

async function ready(proc, url, headers) {
  await expect.poll(async () => {
    if (proc.exitCode !== null || proc.signalCode !== null) throw new Error(proc.output);
    try { return (await fetch(url, { headers, signal: AbortSignal.timeout(1000) })).ok; }
    catch { return false; }
  }, { timeout: 15000 }).toBe(true);
}

async function stop(proc) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  const closed = once(proc, 'close');
  const timer = setTimeout(() => proc.kill('SIGKILL'), 6000);
  try { proc.kill('SIGTERM'); await closed; }
  finally { clearTimeout(timer); }
}

try {
  assert.equal(execFileSync(binary, ['--version'], { encoding: 'utf8' }).trim(), `mockery version ${expectedVersion}`);
  const cliPort = await freePort();
  const cli = await start(['serve', '--config', 'mockery.example.yaml', '--port', String(cliPort)]);
  const cliURL = `http://127.0.0.1:${cliPort}/api/users?role=admin`;
  const auth = { Authorization: 'Bearer admin-secret-token' };
  await ready(cli, cliURL, auth);
  const users = await fetch(cliURL, { headers: auth });
  assert.equal(users.status, 200);
  assert.equal((await users.json()).users.length, 2);
  assert.equal((await fetch(cliURL)).status, 401);
  await stop(cli);

  const uiPort = await freePort();
  const ui = await start(['ui', '--port', String(uiPort), '--no-open']);
  const baseURL = `http://127.0.0.1:${uiPort}`;
  await ready(ui, `${baseURL}/api/config`);
  async function api(method, path, body) {
    const response = await fetch(`${baseURL}/api/${path}`, {
      method, headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert(response.ok, `${method} ${path}: ${response.status} ${await response.clone().text()}`);
    return response.json();
  }
  const config = await api('GET', 'config');
  const mockPort = await freePort();
  await api('PUT', 'config/server', { ...config.server, port: mockPort });
  await api('PUT', 'config/auth', { ...config.auth, header: 'X-Api-Key' });

  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) browserErrors.push(message.text());
  });
  await page.goto(baseURL);
  await expect(page).toHaveTitle('Mockery — API workspace');
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page.getByRole('heading', { name: 'Your first mock response starts here' })).toBeVisible();
  await page.getByRole('button', { name: 'Load example project', exact: true }).click();
  const saved = () => expect(page.locator('.save-status')).toHaveText('Saved');
  await expect(page.getByRole('textbox', { name: 'Endpoint path', exact: true })).toHaveValue('/tasks');
  await saved();
  await page.getByRole('button', { name: 'Start server', exact: true }).click();
  await expect(page.getByText(`Running on :${mockPort}`, { exact: true })).toBeVisible();
  const originalURL = `http://127.0.0.1:${mockPort}/api/tasks`;
  const original = await fetch(originalURL);
  assert.equal(original.status, 200);
  const originalBody = await original.json();
  assert.equal(originalBody.tasks.length, 1);
  assert.equal((await fetch(originalURL, { method: 'POST' })).status, 201);

  const updatedBody = { message: 'Release smoke response' };
  await page.getByRole('textbox', { name: 'Response body (JSON)', exact: true }).fill(JSON.stringify(updatedBody));
  await saved();
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Response body (JSON)', exact: true })).toHaveValue(JSON.stringify(updatedBody, null, 2));
  assert.deepEqual(await (await fetch(originalURL)).json(), originalBody);
  const nextPort = await freePort();
  await page.getByRole('button', { name: 'Server settings', exact: true }).click();
  await page.getByRole('spinbutton', { name: /^Port/ }).fill(String(nextPort));
  await page.getByRole('textbox', { name: /^API prefix/ }).fill('/v2');
  await saved();
  await expect(page.getByText('Restart required', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restart server', exact: true }).click();
  await expect(page.getByText(`Running on :${nextPort}`, { exact: true })).toBeVisible();
  const updated = await fetch(`http://127.0.0.1:${nextPort}/v2/tasks`, { headers: {
    Authorization: 'Bearer smoke-secret-auth', Cookie: 'session=smoke-secret-cookie', 'X-Api-Key': 'smoke-secret-key',
  } });
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), updatedBody);
  const logs = await api('GET', 'logs');
  const logged = logs.find((entry) => entry.path === '/v2/tasks');
  assert(logged);
  for (const name of ['Authorization', 'Cookie', 'X-Api-Key']) assert.equal(logged.reqHeaders[name], '[REDACTED]');
  assert(!JSON.stringify(logs).includes('smoke-secret'));
  await page.getByRole('button', { name: 'Request logs', exact: true }).click();
  await expect(page.getByRole('cell', { name: '/v2/tasks', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Stop server', exact: true }).click();
  await expect(page.getByText('Stopped', { exact: true })).toBeVisible();
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  assert.deepEqual(browserErrors, []);
  await page.screenshot({ path: join(output, 'smoke.png') });
  const result = {
    binary: basename(binary), version: expectedVersion, platform: process.platform, arch: process.arch,
    sha256: createHash('sha256').update(readFileSync(binary)).digest('hex'),
    checks: ['version', 'YAML serving and auth', 'example project', 'saving and reload', 'restart activation', 'request logs and redaction', 'console health'],
  };
  writeFileSync(join(output, 'result.json'), JSON.stringify(result, null, 2));
  console.log(`SMOKE_RESULT ${JSON.stringify(result)}`);
} catch (error) {
  await page?.screenshot({ path: join(output, 'failure.png') }).catch(() => {});
  throw error;
} finally {
  try { await browser?.close(); }
  finally { for (const proc of processes.reverse()) await stop(proc); }
}
