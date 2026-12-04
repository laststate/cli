# OpenSSF Best Practices — Evidence & Human Action Items

This document maps `laststate-cli` against the
[OpenSSF Best Practices Badge](https://www.bestpractices.dev/) criteria and
records **what is present in-repo** versus **what a human must still do**.

> Honesty: this file is evidence of repo state. It is **not** a claim that any
> badge has been earned. The OpenSSF Scorecard `CII-Best-Practices` check
> **cannot** be satisfied by repo files alone; it requires a human to register
> the project at <https://www.bestpractices.dev/> and hold a verified badge.
> Nothing here fabricates a badge, provenance, publication, or remote setting.

## Scorecard `CII-Best-Practices` (human-only)

OpenSSF Scorecard reads the Best Practices badge from bestpractices.dev. To
score, a human must:

1. Create a project at <https://www.bestpractices.dev/projects/new>.
2. Answer the questionnaire (this evidence file speeds that up).
3. Keep the badge + project URL publicly linked in `README.md`.

## Basics

| Criterion | Status | Evidence |
| --- | --- | --- |
| Project home / description | present | `README.md`, `package.json.description`, `repository` |
| License (FLOSS, OSI-approved) | present | `LICENSE` (Apache-2.0); scorecard `License` = 9/10 |
| Documentation | present | `README.md`, `docs/` |
| Security policy | present | `SECURITY.md`, `security.txt`, `.well-known/security.txt` |
| Versioning (SemVer) | present | `package.json.version`, release tag check in `release.yml` |
| No generated binaries committed | enforced | `.gitignore`; no build artifacts committed; see note on `assets/brand.png` below |

### Committed binary note

`assets/brand.png` is a **source asset** (2x render of `assets/brand.svg`) that
the CLI ships to render its logo; it is intentionally committed. It is **not** a
build artifact. OpenSSF Scorecard `Binary-Artifacts` reports **no binaries**.
The app also has a built-in raster fallback when it is missing. No compiled
`.exe/.dll/.so/.jar`, `dist/`, or packaged tarballs are committed; `.gitignore`
blocks them. A human may choose to replace the PNG with a build-time-generated
asset, but that would remove real test coverage (`test/logo-image.test.ts`)
and is not done here.

## Change control

| Criterion | Status | Evidence / Human |
| --- | --- | --- |
| Public version-controlled source | present | GitHub `laststate/cli`, branch `security-max` (local; not pushed in this change) |
| Unique version per release | present | tag == `package.json.version` enforced in `release.yml` |
| `CODEOWNERS` | present (verify) | `.github/CODEOWNERS` — **human** must confirm `@laststate` / team handles |
| Branch protection on default branch | **human** | not settable locally; require PRs, status checks, Code Owner review, no force-push |
| Review before merge | **human** | enable on GitHub; `CODEOWNERS` provided |
| No secrets in repo | verified | Gitleaks scan: no leaks (git history + working tree); documented test-fixture allowlist in `.gitleaks.toml` |

## Quality

| Criterion | Status | Evidence |
| --- | --- | --- |
| Automated test suite | present | `npm test` (vitest); 48 tests incl. property-based fuzzing |
| Tests run in CI | present | `.github/workflows/ci.yml`, `codeql.yml` |
| New functionality tested | practice | `test/fuzz.test.ts` added with this change |
| Build reproducible | present | `npm ci` from committed `package-lock.json`; `npm audit signatures` |
| Compiler/linter warnings addressed | present | `tsc`, `eslint`; `npm run lint` |

## Security

| Criterion | Status | Evidence |
| --- | --- | --- |
| Secure design / no known vulns | verified | `npm audit` = **0 vulnerabilities**; `npm audit fix` applied; not suppressed |
| CII security hardening | present | least-privilege `permissions`, SHA-pinned actions, CodeQL, Scorecard, Gitleaks |
| SAST | present | `.github/workflows/codeql.yml`; scorecard `SAST` |
| Dependency update tool | present | `.github/dependabot.yml` (npm + github-actions); scorecard `Dependency-Update-Tool` |
| Dependency scanning | present | `npm audit`, `npm audit signatures`, CI gate; scorecard `Vulnerabilities` |
| Secret scanning | present | `.github/workflows/gitleaks.yml`, `.gitleaks.toml`; local Gitleaks run |
| Signed releases / provenance | **scaffolding** | `release.yml` `npm publish --provenance` + `publishConfig.provenance`; `.github/workflows/slsa.yml` (`slsa-github-generator`); **not executed; nothing published; not claimed** |
| SBOM | present + scaffolding | local `syft` generated `sbom/sbom.spdx.json` + `sbom/sbom.cdx.json`; `.github/workflows/sbom.yml` |
| Fuzzing | present | `fast-check` property-based `test/fuzz.test.ts`; scorecard `Fuzzing`. ClusterFuzzLite not wired (no remote). |

## Analysis / reporting

- `SECURITY-REPORT.md` + `SECURITY-REPORT.json` — OpenSSF Scorecard `--local`
  assessment produced in this change (with baseline diff). **Local-only**; a
  remote `ossf/scorecard-action` run would additionally evaluate
  branch-protection, CI-tests, code-review, maintained, contributors, signed
  releases, and published SARIF. Those are explicitly **not claimed** here.

## What a human must still do (not fabricatable locally)

1. Register + complete OpenSSF Best Practices badge; link it.
2. Enable branch protection, required reviews, required status checks, Code
   Owner review, disallow force-push, on the default branch (`master`).
3. Confirm `CODEOWNERS` handles/teams.
4. Configure npm **trusted publishing (OIDC)** / `NPM_TOKEN`, then run
   `release.yml` on a tag to produce real **npm provenance + SLSA + SBOM**.
   We do **not** publish and do **not** claim published provenance.
5. Run the `scorecard-action`, `codeql`, `gitleaks`, `sbom`, `slsa` workflows
   on GitHub and review results; publish SARIF.
6. `npm publish` (CLI packaging) remains a **human**, remote, irreversible
   step. Scorecard `Packaging` is satisfied *scaffolding-wise* by
   `release.yml`; actual package publication is not performed here.
