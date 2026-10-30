# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.2.0   | :white_check_mark: |
| 0.1.0   | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability in mockery, please report it responsibly.

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, use one of the following channels:

- **GitHub Security Advisory**: [Report a vulnerability](https://github.com/prabhatdotdev/mockery/security/advisories/new)
- **Email**: [hello@prabhat.dev](mailto:hello@prabhat.dev)

Include as much detail as possible:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix or mitigation (if any)

## Disclosure Policy

We follow a coordinated disclosure process:

1. We acknowledge receipt of your report within 48 hours.
2. We investigate and validate the vulnerability.
3. We work on a fix and prepare a security release.
4. We release the fix and publicly disclose the vulnerability with appropriate credit after users have had time to update.

We aim to resolve critical vulnerabilities within 30 days of reporting.

## Security Best Practices for Users

The UI management listener binds to `127.0.0.1`. Its API rejects non-loopback Host headers and browser origins outside the UI port and the fixed local Vite development port (5173). Local command-line processes remain trusted and can use the API without browser headers. Mock endpoint CORS remains independently configurable.

- Run mockery on `localhost` or behind a firewall for local development only.
- Do not expose the `mockery ui` port to the public internet in production.
- Use strong, unique auth tokens if you enable the auth feature.
