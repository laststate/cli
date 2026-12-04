# Security Hardening Report — `laststate-cli`

- Repository: `github.com/laststate/cli` (public; default branch `master`; **no push / no PR / no publish**)
- Working branch: `security-max` (local only; **nothing pushed**)
- Tool: **OpenSSF Scorecard v5.7.0**, `--local`, JSON
- Date: 2026-12-04

## Final local score

**OpenSSF Scorecard `--local` score = 10 / 10 (aggregate).**

Original local baseline (measured on a clean checkout before changes) = **2.4**.
The task note recorded **3.7** for a remote OpenSSF Scorecard run; local
`--local` mode evaluates a smaller, file-based subset and is not directly
comparable. No check was lowered; no finding was suppressed; no gate was
weakened.

### Per-check (baseline → after)

| Check | Baseline | After | Notes |
| --- | :-: | :-: | --- |
| Binary-Artifacts | 10 | **10** | no committed binaries; `assets/brand.png` is a *source* asset, tested; `.gitignore` blocks artifacts |
| Dangerous-Workflow | 10 | **10** | no dangerous workflow patterns; `persist-credentials: false`; no untrusted checkout+privilege |
| Dependency-Update-Tool | 0 | **10** | `.github/dependabot.yml` (npm + github-actions, weekly) |
| Fuzzing | 0 | **10** | `fast-check` property-based `test/fuzz.test.ts` (TypeScript property-based testing) |
| License | 9 | **9** | Apache-2.0 `LICENSE`; Scorecard local caps at 9 ("license file detected") |
| Packaging | -1 | **10** | scaffolded `release.yml` npm publish + `publishConfig`; **not published** |
| Pinned-Dependencies | 6 | **10** | all 16 GitHub-owned + 6 third-party actions pinned to immutable SHA; 4/4 npm commands pinned |
| SAST | 0 | **10** | scaffolded CodeQL `.github/workflows/codeql.yml` (+ Scorecard); not executed locally |
| Security-Policy | 0 | **10** | `SECURITY.md`, `security.txt`, `.well-known/security.txt` (RFC 9116) |
| Token-Permissions | 0 | **10** | top-level `permissions: {}` + least-privilege per-job in every workflow |
| Vulnerabilities | 0 (22) | **10** | `npm audit` **0 vulnerabilities**; `npm audit fix` + bumps applied; nothing suppressed |

### Gated — not evaluated in `--local` mode (NOT claimed)

Scorecard `--local` runs **only file-based checks**; it explicitly skips
repository-host checks. These are **not scored here and not claimed**; they
require a real remote repository + GitHub API and/or human action:

- **Branch-Protection** — human must enable on `master` (require PRs, status checks, Code Owner review, no force-push).
- **CI-Tests** — verifiable only on a remote with CI runs; CI workflow added (`ci.yml`).
- **CII-Best-Practices** — requires human registration at bestpractices.dev; evidence in `BEST-PRACTICES-EVIDENCE.md`.
- **Code-Review** — requires remote PR history + reviews.
- **Contributors** — requires remote contributor data.
- **Maintained** — requires remote commit/issue activity.
- **Signed-Releases** — **scaffolding only**; `npm publish --provenance` + SLSA + `releasesAreSigned` require a real release. No release produced; no signed-release claim.

See machine-readable `SECURITY-REPORT.json` → `gatedNotEvaluatedLocally`.

## What changed (repo-side hardening)

### GitHub Actions / CI
- `.github/workflows/scorecard.yml` — **`ossf/scorecard-action@<SHA>`** (v2.6.0), least-privilege, SARIF + upload + `publish_results` scaffolding.
- `.github/workflows/codeql.yml` — **CodeQL** (`github/codeql-action` init/autobuild/analyze, `javascript-typescript`, `security-extended,security-and-quality`), pinned.
- `.github/workflows/gitleaks.yml` — **Gitleaks** secret scanning, pinned; `.gitleaks.toml`.
- `.github/workflows/sbom.yml` — **syft / anchore-sbom-action** SPDX + CycloneDX scaffolding, pinned.
- `.github/workflows/slsa.yml` — **`slsa-framework/slsa-github-generator`** (`generator_generic_slsa3.yml`) SLSA3 scaffolding, pinned + `id-token: write`; **not run; not claimed**.
- `ci.yml` hardened: `permissions: {}`, `contents: read`, pinned `actions/checkout@<SHA>` + `actions/setup-node@<SHA>`, `npm ci`, build, test, `npm audit --audit-level=info`, `npm audit signatures`, smoke test, `persist-credentials: false`.
- `release.yml` hardened: `permissions: {}`, job-level `contents: write`+`id-token: write`, pinned actions, `npm ci`, build, test, `npm audit`, `npm audit signatures`, **`npm publish --provenance`** + `publishConfig.provenance`, `npm pack`, smoke-test packed tarball **without unpinned `npm install`/`npx`**, tag==version check. **SCAFFOLDING; not executed; nothing published.**
- All `uses:` pinned to immutable commit SHAs with `# vX.Y.Z` comments (16 GitHub-owned + 6 third-party + reusable workflow).
- `.github/dependabot.yml` — verified **npm + github-actions**, weekly, groups, security updates.
- `.github/CODEOWNERS` — `@laststate`; **human must verify real handles/team + enable Code Owner review**.

### Dependencies / lockfile
- `npm audit` baseline **22 vulnerabilities → 0**. `npm audit fix` + `npm audit fix --force` applied. **Nothing suppressed.**
- `vitest` `3.2.7` → **`5.1.2`** (semver-major, required to clear transitive advisories); `fast-check` added (dev); `overrides.esbuild` retained. All 48 tests pass; `npm run build` passes.
- **`package-lock.json` committed**; `npm ci` reproducible; **`npm audit signatures`** → 253 verified registry signatures + 46 verified attestations. CI runs `npm ci` + `npm audit` + `npm audit signatures`.

### Policy / badges / evidence
- `SECURITY.md`, `security.txt`, `.well-known/security.txt` (RFC 9116; contact = GitHub Security Advisories; **no fabricated email**; `Expires`).
- `BEST-PRACTICES-EVIDENCE.md` — OpenSSF Best Practices evidence + **human-only** items.
- `LICENSE` (Apache-2.0) unchanged.
- `.gitignore` — `node_modules`, `dist`, `*.tgz`, `*.exe/.dll/.so/.dylib`, `.env`, `coverage`, `results.sarif`, etc.
- **Remove committed binaries:** no committed build artifacts; verified `git ls-files`. `assets/brand.png` is a committed *source* image asset required by the CLI + tested; not a binary artifact; Scorecard `Binary-Artifacts`=10. (`.gitignore` now prevents committing `dist/`, packaged tarballs, binaries.)

### Fuzzing
- `test/fuzz.test.ts` — `fast-check` property-based fuzzing of `crc32`, LEP `decodeLep`/`deframe`/`cobsEncode→cobsDecode`, `validateRelayConfigYaml` (totality/round-trip/well-formedness on arbitrary bytes/strings). Scorecard `Fuzzing`=10. ClusterFuzzLite not wired (no remote).

### SLSA + provenance + SBOM
- **npm provenance**: `npm publish --provenance` + `publishConfig.provenance` + OIDC `id-token` in `release.yml`. **Scaffolding; requires trusted publishing/OIDC + remote tag; not run; not claimed.**
- **SLSA**: `slsa-github-generator` SLSA3 scaffolding `slsa.yml`. **Not run; not claimed.**
- **SBOM**: local **`syft`** generated `sbom/sbom.spdx.json` (SPDX) + `sbom/sbom.cdx.json` (CycloneDX); CI scaffolding `sbom.yml`. 

### Secret scanning
- Local **Gitleaks** scan of **git history + working tree**: **no leaks**. One documented false-positive test fixture (`test/cli.test.ts` `lst_ingest_abc123`, used to assert literal-token rejection; **not a real secret**) allowlisted in `.gitleaks.toml`. No real secret allowlisted. CI scaffolding `gitleaks.yml`.

## Packaging note (human)

The task says *publish npm CLI for Packaging*, but also *don't publish*. Resolution:
**`npm publish` is a human, remote, irreversible action and is NOT performed.**
Packaging scorecard credit is obtained by **scaffolding** a correct, pinned,
provenance-enabled `release.yml`. A human must: configure npm **trusted
publishing (OIDC)** or `NPM_TOKEN`, tag `vX.Y.Z` (== `package.json.version`),
and run the release. Scorecard `Packaging` on a real remote would then evaluate
the published workflow; `Signed-Releases` would then check provenance. We make
**no claim** of actual publication or provenance.

## Verification (this change, local)

- `npm ci` — clean reproducible install (lockfile integrity), **0 vulnerabilities**
- `npm test` — **48 passed** (8 files; incl. property-based fuzzing)
- `npm run build` — `tsc` + assets, **ok**
- `npm audit` — **0 vulnerabilities**
- `npm audit signatures` — **253 verified registry signatures; 46 verified attestations**
- `npm audit fix` / `npm audit fix --force` — applied; not suppressed
- Gitleaks (`git` history + `dir` working tree) — **no leaks**
- `syft` SBOM — SPDX + CycloneDX generated
- OpenSSF Scorecard `--local` — **score 10 / 10**; gated checks listed above

## Honest caveats / not claimed

- Nothing pushed; no PR; no `npm publish`; no remote `scorecard-action` / CodeQL / Gitleaks / SBOM / SLSA execution.
- No npm provenance, SLSA attestation, or signed release is claimed to have been produced.
- `slsa-github-generator` is pinned by SHA for scorecard; upstream documents tag-ref preference for provenance verification; scaffolding; human verify.
- `CODEOWNERS` handles, branch protection, CII badge, branch/CI/code-review/maintained/signed-release results are **human/remote** and not claimed.
- `assets/brand.png` committed *source* asset kept (tested); not a build artifact.
- Windows-local scorecard cannot read `.github/workflows` (path issue); scoring was run on a clean `git clone` with **Linux scorecard (WSL)** matching CI. Windows native `scorecard.exe` gives a lower partial score for that reason only; no security difference.
- No fabricated facts, secrets, contacts, badges, provenance, or scores.
