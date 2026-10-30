import { chromium, expect } from 'playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const binPath = join(root, 'bin', 'mockery');
const shotsDir = join(root, 'docs', 'screenshots');
const evidenceDir = mkdtempSync(join(tmpdir(), 'mockery-screenshots-'));
const processes = [];
const browserErrors = [];
let browser;

async function freePort() {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function startProcess(args) {
  const proc = spawn(binPath, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  processes.push(proc);
  proc.output = '';
  for (const stream of [proc.stdout, proc.stderr]) {
    stream.on('data', (data) => { proc.output += data.toString(); });
  }
  await once(proc, 'spawn');
  return proc;
}

async function waitForReady(proc, url, options) {
  await expect.poll(async () => {
    if (proc.exitCode !== null || proc.signalCode !== null) throw new Error(proc.output);
    try { return (await fetch(url, { ...options, signal: AbortSignal.timeout(1000) })).ok; }
    catch { return false; }
  }, { timeout: 15000 }).toBe(true);
}

async function stopProcess(proc) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  const closed = once(proc, 'close');
  const timer = setTimeout(() => proc.kill('SIGKILL'), 6000);
  try {
    proc.kill('SIGTERM');
    await closed;
  } finally { clearTimeout(timer); }
}

const escapeHTML = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

try {
  // Always capture the current sources, including embedded frontend assets.
  execFileSync('make', ['build'], { cwd: root, stdio: 'inherit' });
  mkdirSync(shotsDir, { recursive: true });
  const uiPort = await freePort();
  const baseURL = `http://127.0.0.1:${uiPort}`;
  const ui = await startProcess(['ui', '--port', String(uiPort), '--no-open']);
  await waitForReady(ui, `${baseURL}/api/config`);
  const mockPort = await freePort();

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) browserErrors.push(message.text());
  });
  const saved = () => expect(page.locator('.save-status')).toHaveText('Saved');
  async function screenshot(name) {
    await expect(page.locator('vite-error-overlay')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(browserErrors).toEqual([]);
    await page.screenshot({ path: join(shotsDir, name), animations: 'disabled', caret: 'hide' });
    console.log(`Saved: docs/screenshots/${name}`);
  }

  await page.goto(baseURL);
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page).toHaveTitle('Mockery — API workspace');
  await expect(page.getByRole('heading', { name: 'Your first mock response starts here' })).toBeVisible();
  await saved();
  await screenshot('getting-started.png');

  // Use an isolated mock port, then exercise the same first-run flow as the README.
  await page.getByRole('button', { name: 'Server settings', exact: true }).click();
  await page.getByRole('spinbutton', { name: /^Port/ }).fill(String(mockPort));
  await page.getByRole('spinbutton', { name: /^Port/ }).press('Tab');
  await saved();
  await page.getByRole('button', { name: 'Endpoints', exact: true }).click();
  await page.getByRole('button', { name: 'Load example project', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Endpoint path', exact: true })).toHaveValue('/tasks');
  await saved();
  await page.getByRole('button', { name: 'Start server', exact: true }).click();
  await expect(page.getByText(`Running on :${mockPort}`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Copy request', exact: true }).click();
  await expect(page.getByText('Request copied.', { exact: true })).toBeVisible();
  const taskURL = `http://127.0.0.1:${mockPort}/api/tasks`;
  expect((await fetch(taskURL)).status).toBe(200);
  expect((await fetch(taskURL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status).toBe(201);
  await page.getByRole('button', { name: 'Request logs', exact: true }).click();
  await expect(page.getByRole('cell', { name: '/api/tasks', exact: true })).toHaveCount(2);
  await screenshot('request-logs.png');
  await page.getByRole('button', { name: 'Stop server', exact: true }).click();
  await expect(page.getByText('Stopped', { exact: true })).toBeVisible();

  // Import the documented authentication/query example for the populated editor views.
  await page.getByLabel('Import YAML file').setInputFiles(join(root, 'mockery.example.yaml'));
  await expect(page.getByRole('textbox', { name: 'Endpoint path', exact: true })).toHaveValue('/users');
  await saved();
  await page.getByRole('button', { name: 'Server settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Server settings', exact: true })).toBeVisible();
  await screenshot('config-panel.png');

  await page.setViewportSize({ width: 1440, height: 1280 });
  await page.getByRole('button', { name: 'GET /users', exact: true }).click();
  await page.getByRole('tab', { name: 'Match rules', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Auth token', exact: true })).toHaveValue('admin');
  await screenshot('endpoint-editor.png');
  await page.getByRole('tab', { name: 'Response', exact: true }).click();
  await expect(page.getByLabel('Response body (JSON)', { exact: true })).toBeVisible();
  expect(JSON.parse(await page.getByLabel('Response body (JSON)', { exact: true }).inputValue()).users).toHaveLength(2);
  await screenshot('case-editor.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Request logs', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: join(evidenceDir, 'mobile.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });

  // Render a terminal transcript from the actual current CLI and a real request.
  const cliPort = await freePort();
  const cli = await startProcess(['serve', '--config', 'mockery.example.yaml', '--port', String(cliPort)]);
  const usersURL = `http://127.0.0.1:${cliPort}/api/users?role=admin`;
  await waitForReady(cli, usersURL, { headers: { Authorization: 'Bearer admin-secret-token' } });
  await expect.poll(() => cli.output).toContain(`mockery serving on :${cliPort}`);
  const version = execFileSync(binPath, ['--version'], { encoding: 'utf8' }).trim();
  const response = execFileSync('curl', ['-sS', '--header', 'Authorization: Bearer admin-secret-token', usersURL], { encoding: 'utf8' });
  expect(JSON.parse(response).users).toHaveLength(2);
  const transcript = [
    ['$ ./bin/mockery --version', version],
    [`$ ./bin/mockery serve --config mockery.example.yaml --port ${cliPort}`, cli.output.trim()],
    [`$ curl -sS --header 'Authorization: Bearer admin-secret-token' '${usersURL}'`, JSON.stringify(JSON.parse(response), null, 2)],
  ];
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><title>mockery CLI</title>
    <style>
      * { box-sizing: border-box; } body { margin: 0; padding: 60px; background: #f1f3f5; color: #dce3eb; font: 17px/1.6 ui-monospace, 'SF Mono', Consolas, monospace; }
      main { max-width: 1220px; margin: auto; background: #171c24; border: 1px solid #343e4c; border-radius: 12px; overflow: hidden; }
      header { padding: 16px 28px; background: #202733; border-bottom: 1px solid #343e4c; color: #c3cbd7; }
      section { padding: 28px 32px; } pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
      .command { color: #a8ccff; margin-bottom: 10px; } .output { margin-bottom: 25px; } .output:last-child { margin-bottom: 0; }
    </style><main><header>mockery · CLI</header><section>${transcript.map(([command, output]) => `<pre class="command">${escapeHTML(command)}</pre><pre class="output">${escapeHTML(output)}</pre>`).join('')}</section></main></html>`);
  await screenshot('cli-serve.png');
  console.log(`QA passed: page identity, first run, copy request, 200/201 responses, logs, YAML import, editor tabs, desktop/mobile overflow, and console health. Mobile evidence: ${join(evidenceDir, 'mobile.png')}`);
} finally {
  try { await browser?.close(); }
  finally { for (const proc of processes.reverse()) await stopProcess(proc); }
}
