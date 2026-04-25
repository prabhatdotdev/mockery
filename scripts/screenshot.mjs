import { chromium } from 'playwright';
import { execSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const binPath = join(root, 'bin', 'mockery');
const shotsDir = join(root, 'docs', 'screenshots');

// Step 1 — build binary if not present
if (!existsSync(binPath)) {
  console.log('Building binary...');
  execSync('make build', { cwd: root, stdio: 'inherit' });
}

// Step 2 — start the UI
const uiProc = spawn(binPath, ['ui', '--port', '4000'], {
  cwd: root,
  stdio: 'pipe',
});

uiProc.stdout.on('data', (data) => process.stdout.write(data));
uiProc.stderr.on('data', (data) => process.stderr.write(data));

// Step 3 — wait for UI to be ready
async function waitForReady(url, timeoutMs = 15000, intervalMs = 500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  uiProc.kill();
  console.error('UI did not become ready in time');
  process.exit(1);
}

await waitForReady('http://localhost:4000/api/config');
console.log('mockery UI ready');

// Step 4 — launch Playwright
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
});

// Helper to screenshot with logging
async function screenshot(name, selector) {
  const path = join(shotsDir, name);
  if (selector) {
    await page.waitForSelector(selector);
  }
  await page.screenshot({ path, fullPage: false });
  console.log(`Saved: ${path}`);
}

// Screenshot 1: config-panel.png
await page.goto('http://localhost:4000');
await page.waitForSelector('input[type="number"]');
await page.waitForTimeout(500);
await screenshot('config-panel.png', 'input[type="number"]');

// Screenshot 2: endpoint-editor.png
await page.getByRole('button', { name: 'Add' }).first().click();
await page.waitForSelector('select');
await page.waitForTimeout(500);
await screenshot('endpoint-editor.png', 'select');

// Screenshot 3: case-editor.png
await page.getByRole('button', { name: 'Add Case' }).click();
await page.waitForTimeout(1000);
// Click the ChevronDown icon to expand the case
await page.locator('.rounded-xl.overflow-hidden button svg').first().click();
await page.waitForTimeout(500);
// Wait for the Body (JSON) label in the expanded case
await page.waitForSelector('text=Body (JSON)');
await page.waitForTimeout(500);
await screenshot('case-editor.png');

// Screenshot 4: cli-serve.png
const cliHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      margin: 0;
      padding: 40px;
      background: #0A0A0B;
      font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, monospace;
      color: #00FF88;
    }
    .terminal {
      max-width: 900px;
      margin: 0 auto;
    }
    .prompt {
      color: #00FF88;
      margin-bottom: 8px;
    }
    .output {
      color: #E2E8F0;
      margin-bottom: 16px;
      line-height: 1.5;
    }
    .timestamp {
      color: #64748B;
    }
    .command {
      color: #38BDF8;
    }
    .json {
      color: #FBBF24;
    }
  </style>
</head>
<body>
  <div class="terminal">
    <div class="prompt">$ <span class="command">./bin/mockery serve --config mockery.example.yaml</span></div>
    <div class="output">
      <span class="timestamp">2026/04/25 13:33:46</span> mockery serving on :8080
    </div>
    <div class="prompt">$ <span class="command">curl -s -H "Authorization: Bearer admin-secret-token" "http://localhost:8080/api/users?role=admin"</span></div>
    <div class="output json">{"users":[{"id":1,"name":"Alice","role":"admin"},{"id":2,"name":"Bob","role":"admin"}]}</div>
  </div>
</body>
</html>
`;

await page.setContent(cliHtml);
await page.waitForTimeout(200);
await screenshot('cli-serve.png');

// Step 6 — cleanup
await browser.close();
uiProc.kill();
console.log('All screenshots captured.');
