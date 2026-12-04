# Security Policy

## Supported versions

`laststate-cli` is pre-1.x-style versioned but currently at `1.x`. Security
fixes are applied to the latest released `1.x` and the `master` branch. Older
versions are not guaranteed to receive patches; please upgrade.

| Version | Supported |
| ------- | --------- |
| latest `1.x` | :white_check_mark: |
| `< 1.0` / unreleased forks | :x: |

## Reporting a vulnerability

**Please do not open a public issue for security vulnerabilities.**

Report privately using GitHub Security Advisories:

1. Go to the repository's **Security** tab → **Report a vulnerability**
   (`https://github.com/laststate/cli/security/advisories`), or
2. Open a draft security advisory via the GitHub UI.

If you cannot use GitHub Advisories, contact the maintainers through the
repository and request a private channel; do not include exploit details in a
public issue. (No separate security email address is published in this
repository; no contact address is fabricated here.)

Please include:

- affected version / commit,
- a clear description and impact,
- steps to reproduce or a proof of concept,
- any known mitigations.

### What to expect

- We aim to acknowledge reports within **3 business days**.
- We aim to provide an initial assessment within **10 business days**.
- We coordinate a fix + disclosure timeline with the reporter; we credit
  reporters who wish to be named.
- Please give us a reasonable window to ship a fix before public disclosure.

These timelines are targets, not guarantees.

## Scope

In scope: the `laststate-cli` npm package source in this repository, its build
and release scaffolding, and bundled assets. Out of scope: issues in third-
party dependencies (report upstream; we still appreciate a heads-up), and
issues requiring an already-compromised machine / published-credentials
misuse. We do not run a paid bug-bounty program.

## Hardening posture

- Dependencies are audited (`npm audit`, `npm audit signatures`); CI fails on
  known vulnerabilities. `package-lock.json` is committed and integrity-checked
  (`npm ci`).
- CI uses least-privilege `permissions`, pins all actions to immutable commit
  SHAs, and runs CodeQL + OpenSSF Scorecard + secret scanning.
- Releases are scaffolded for npm provenance (`npm publish --provenance`,
  OIDC) + SLSA + SBOM; **no release has been published in this change**.
- A machine-readable summary lives in `.well-known/security.txt` and
  `security.txt` (RFC 9116).

See `SECURITY-REPORT.md` / `SECURITY-REPORT.json` for the OpenSSF Scorecard
assessment produced in this change, and `BEST-PRACTICES-EVIDENCE.md` for
OpenSSF Best Practices evidence (with human-action items clearly marked).
