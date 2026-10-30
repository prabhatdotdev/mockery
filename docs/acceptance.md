# Acceptance checklist

From the repository root, install the frontend dependencies and Chromium once:

```bash
npm --prefix web ci
cd web && npx playwright install --with-deps chromium && cd ..
```

Run the complete checklist with:

```bash
make test
```

This runs frontend lint, the store/API regression tests, the Go race tests, a fresh production build, and the browser checks below. CI runs the same command. Tag releases call this CI workflow and require it to pass before building binaries and publishing. To run only browser checks, use `npm --prefix web run test:e2e`; it also builds the app first.

Tags such as `v1.2.3-rc.1`, `v1.2.3-beta.1`, and `v1.2.3-alpha.1` publish as prereleases. Tags without a prerelease suffix, such as `v1.2.3` or `v1.2.3+build-info`, publish as stable releases; build metadata does not affect classification.

Before publication, release jobs download and run each built binary on native Linux, Windows, Intel macOS, and Apple Silicon macOS runners. `scripts/smoke-release.mjs` checks the exact injected version, YAML serving and authentication, first-run example loading, saved edits across reload, restart activation, request logs, and credential redaction. Each job uploads a screenshot and a result file with the tested binary's SHA-256 digest. To run it locally after `npm ci` at the repository root and Chromium installation:

```bash
MOCKERY_BINARY=/absolute/path/to/mockery MOCKERY_EXPECTED_VERSION=v0.2.0-rc.1 node scripts/smoke-release.mjs
```

| Automated flow | Acceptance criteria |
| --- | --- |
| Settings navigation | All four sections are reachable; endpoint selection survives navigation; saved server and authentication settings survive reload. |
| Edit and restart | Endpoint path, description, case name, status, and JSON edits save; the running server keeps its original response until restart; restart activates the saved response on the new port and prefix, and the request appears in logs. |
| Save failure and retry | A delayed save shows Saving; failures show Save failed, preserve the newest draft, and block starting; Retry save persists that draft and restores Saved. |
| Validation recovery | Errors identify the endpoint, case, field, and allowed range; invalid JSON stays editable across tabs; corrections save without changing the last valid configuration prematurely. |
| Keyboard and focus | Skip navigation, Tab/Shift+Tab, arrow/Home/End tab controls, and Escape work; closing case actions or canceling deletion restores focus; keyboard focus indicators are at least 2px with 3:1 contrast. |
| Contrast and layout | Enabled text and placeholders meet 4.5:1 (3:1 for large text) against the current flat backgrounds; controls fit and all four views avoid horizontal page overflow. |

Each flow runs in Chromium at laptop (1280 × 720), desktop (1440 × 1000), wide desktop (1920 × 1080), and mobile (390 × 844) sizes: 24 browser checks. Tests also check page identity, browser errors, error overlays, and horizontal overflow. Assertions wait for UI and API state rather than fixed sleeps. No retries hide failures.

The suite starts its own production server at `http://127.0.0.1:14576` with `--no-open`, resets configuration between tests, chooses free mock-server ports, and stops its servers on completion. It refuses to reuse an existing server on port 14576. Tests use disposable in-memory configuration and do not read or write your YAML files.

The HTML report, final-screen screenshots, failure screenshots, and failure traces are saved under `mockery-acceptance` in the system temporary directory (`RUNNER_TEMP` on CI). Open `report/index.html` for the results. CI uploads this directory as `acceptance-browser-results` when checks fail. Inspect a trace with `cd web && npx playwright show-trace /absolute/path/to/trace.zip`.

These are targeted accessibility regressions, not a full WCAG audit. Contrast checks cover this app's flat backgrounds and exclude disabled controls. Firefox, Safari/WebKit, screen-reader interaction, and load testing are outside this checklist.
