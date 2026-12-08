# DOPS-488: type-graphql-dataloader dependency updates (vulns, to plan)

**Created**: 2026-12-07
**Status**: Draft
**Branch**: `DOPS-488-update-vulnerable-dev-dependencies`

## Problem Statement

`@isoftdata/type-graphql-dataloader` has 12 packages with advisories: 56 `pnpm audit` entries (50 distinct advisories) and 27 open Dependabot alerts. Dependabot does not list advisories on cross-spawn, minimatch, glob, graphql-scalars, qs, tar and brace-expansion that the audit does. All 12 packages are dev-only (`pnpm why --prod` is empty for each) and the published `dependencies` do not change, so library consumers are not exposed. A plain `pnpm update` would also rewrite manifest ranges, including the runtime dependency `lodash-es`, and raise the floor consumers see. Five packages stay open after the plan because a parent pins them.

## Goals

1. The lock resolves proxy-addr 2.0.8, body-parser 2.4.0, qs 6.17.1, cross-spawn 7.1.2, brace-expansion 5.1.2 and 2.1.8, glob 14.0.8, minimatch 11.0.10, sqlite3 6.0.1 and `@graphql-tools/utils` 12.0.1, and no longer contains ip-address, `@tootallnate/once`, ts-node-dev or tsconfig-paths.
2. `pnpm audit` reports 28 entries (23 high, 5 moderate) on exactly tar, glob, minimatch, graphql-scalars and `@graphql-tools/utils`, down from 56 entries on 12 packages.
3. `dependencies` and `peerDependencies` in `package.json` are identical to `main`.
4. Build, lint, format check and the integration test pass locally and in CI.

## Decisions

| Code | Decision                                                            | Why                                                                                                       | Evidence |
| ---- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------- |
| D1   | Refresh lock-only and restore the `package.json` ranges from `main` | `pnpm update` raises ranges, including runtime `lodash-es`, which changes what consumers install          | F4, F2   |
| D2   | Move sqlite3 to 6.0.1                                               | Replaces node-gyp 8 and its chain, which drops `@tootallnate/once` and ip-address and moves tar to 7.5.24 | F6, F7   |
| D3   | Remove ts-node-dev, tsconfig-paths and the `dev:typeorm` script     | Only the script uses them and its path is stale; removal drops glob 7.2.3 and 28 lock entries             | F8       |
| D4   | Add no `tar` override                                               | tar 8 removed the stream API node-gyp uses, and node-gyp 12 and 13 require `tar ^7`                       | F6       |
| D5   | Add no override for the Apollo copy of `@graphql-tools/utils`       | No dry-run covers it                                                                                      | F5       |
| D6   | Add no changeset                                                    | Published `files` and `dependencies` are unchanged                                                        | F2, F4   |

## Success Criteria

- [ ] `pnpm install --frozen-lockfile`, build, lint, `format:check` and test pass on the branch and in CI, including the sqlite3 6.0.1 install on `ubuntu-latest` with Node 24
- [ ] `pnpm audit` reports 28 entries on the 5 packages named in Goals
- [ ] `git diff main -- package.json` shows only the sqlite3 range, the two removals and the removed script
- [ ] The open Dependabot alerts on proxy-addr, ip-address, `@tootallnate/once` and brace-expansion are closed after merge to `main`
- [ ] The remaining open alerts stay open and none is dismissed as inaccurate

## Scope Boundaries

### In Scope

The packages and versions in Appendix A, the removal of ts-node-dev and tsconfig-paths, and the `dev:typeorm` script in `package.json`.

### Out of Scope

- tar 8.x: node-gyp requires `tar ^7` (F6).
- glob 10.5.0 and minimatch 9.0.9: typeorm 0.3.31 requires `glob ^10.5.0` (F7).
- graphql-scalars 2.x: `type-graphql@2.0.0-rc.3` peers `^1.25.0` and the package is that peer.
- `@graphql-tools/utils` 12.0.2 and later for the Apollo copy: `@apollo/server` 5.5.4 requires `<12.0.2` (F5).

### Future Considerations

- brace-expansion 5.1.4 (cooldown ends 2026-12-08 07:39 UTC) and minimatch 11.0.11 (cooldown ends 2026-12-08 18:05 UTC, fixes GHSA-2mvf-44v5-7m6v). Safety 🟡 D, not measured.
- typeorm 1.x with the example and test moved off sqlite3. It clears glob 10.5.0 and minimatch 9.0.9 and needs code changes (F7).
- tar 8.1.5 (🔴 E, waits on node-gyp), `@graphql-tools/utils` 12.0.2 (🔴 E, waits on `@apollo/server`), graphql-scalars 2.0.1 (🔴 E, waits on type-graphql), cross-spawn 8.0.0 (🔴 E, waits on eslint) and glob 15.0.2 (🔴 E, waits on rimraf).
- A consumer type-check of the published package was not run (E1).

## Execution Plan

- A1 Branch `DOPS-488-update-vulnerable-dev-dependencies` off `main`.
- A2 Commit 1, lock-only refresh. Run `pnpm update --depth Infinity` and `pnpm update @graphql-tools/utils --depth Infinity`, restore `package.json` from `main`, then `pnpm install --lockfile-only --ignore-scripts` (F4, F10).
- A3 Commit 2, `pnpm add -D sqlite3@^6.0.1` (F6, F7).
- A4 Commit 3, `pnpm remove ts-node-dev tsconfig-paths` and delete the `dev:typeorm` script (F8, Q2).
- A5 Verify on the final tree: `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run lint`, `pnpm run format:check`, `pnpm run test`. Only the combined end state was measured, not the intermediate commits.
- A6 After the first push, read the CI run for the sqlite3 6.0.1 install on `ubuntu-latest`.
- A7 Commit type `chore(deps-dev)`, no changeset (D6). Commit last, with no attribution lines.
- A8 Rollback: revert the three commits in reverse order, or return to `main` before the merge.
- A9 After merge, Dependabot rescans `main`. Confirm the four closures in Success Criteria and leave the rest open (Q3).
- A10 Later: `pnpm update brace-expansion minimatch --depth Infinity` after the cooldowns, then restore ranges as in A2.

## Rollback

Revert the three commits in reverse order. The previous locked versions are proxy-addr 2.0.7, body-parser 2.3.0, qs 6.15.3, cross-spawn 7.0.6, brace-expansion 5.0.9 and 2.1.4 and 1.1.18, glob 13.0.6 and 7.2.3, minimatch 10.2.6, ip-address 10.5.0, `@tootallnate/once` 1.1.2, sqlite3 5.1.7, tar 6.2.1 and `@graphql-tools/utils` 12.0.0.

## Open Questions

- Q2 (Dillon Sadofsky): Is removing ts-node-dev, tsconfig-paths and the `dev:typeorm` script (A4) approved? The script runs `examples/typeorm/index.ts`, which does not exist at the repo root.
- Q3 (Dillon Sadofsky): Should the 5 packages that wait on a parent stay open, or be dismissed as `tolerable_risk`? Dismissal is a write to Dependabot and is not done here.
- Q4 (Dillon Sadofsky): Is an override for the Apollo copy of `@graphql-tools/utils` wanted? It needs its own dry-run first.

---

## Appendix A: Triage

| Package              | Why                                                                           | Locked -> End                                           | Verdict  | Safety to end | Safety to latest                            | Needs                   |
| -------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- | -------- | ------------- | ------------------------------------------- | ----------------------- |
| proxy-addr           | vuln critical GHSA-jqcg-44mw-7w3h, patch                                      | 2.0.7 -> 2.0.8                                          | DEV-ONLY | 🟢 A          | same (end is latest)                        | none                    |
| body-parser          | vuln high GHSA-27r3-jxmh-p828, minor                                          | 2.3.0 -> 2.4.0                                          | DEV-ONLY | 🟢 A          | same (end is latest)                        | none                    |
| qs                   | vuln x3 moderate (one Dependabot did not list), minor                         | 6.15.3 -> 6.17.1                                        | DEV-ONLY | 🟢 A          | same (end is latest)                        | none                    |
| cross-spawn          | vuln critical x1 high x2 (Dependabot did not list), minor                     | 7.0.6 -> 7.1.2                                          | DEV-ONLY | 🟡 B          | 🔴 E (8.0.0, eslint requires ^7)            | waits on eslint         |
| brace-expansion      | vuln x4 high and moderate, plus GHSA-6jwq-xf8q-xcwh (Dependabot did not list) | 5.0.9 -> 5.1.2 (also 2.1.4 -> 2.1.8, 1.1.18 -> removed) | DEV-ONLY | 🟢 A          | 🟡 D (5.1.4 is inside the cooldown)         | none                    |
| glob                 | vuln x3 moderate, major                                                       | 13.0.6 -> 14.0.8 (also 7.2.3 -> removed, 10.5.0 held)   | DEV-ONLY | 🟢 A          | 🔴 E (15.0.2, rimraf requires ^14)          | waits on rimraf         |
| minimatch            | vuln x2 moderate (Dependabot did not list), major                             | 10.2.6 -> 11.0.10 (also 9.0.9 held)                     | DEV-ONLY | 🟢 A          | 🟡 D (11.0.11 is inside the cooldown)       | none                    |
| ip-address           | vuln x5 moderate                                                              | 10.5.0 -> removed                                       | DEV-ONLY | 🟢 A          | n/a (removed)                               | none                    |
| @tootallnate/once    | vuln low                                                                      | 1.1.2 -> removed                                        | DEV-ONLY | 🟢 A          | n/a (removed)                               | none                    |
| tar                  | vuln x25 (critical 1, high 21, moderate 3), major                             | 6.2.1 -> 7.5.24                                         | DEV-ONLY | 🟡 B          | 🔴 E (8.1.5 breaks node-gyp)                | waits on node-gyp       |
| sqlite3              | parent of tar, @tootallnate/once and ip-address, major                        | 5.1.7 -> 6.0.1                                          | DEV-ONLY | 🟢 A          | same (end is latest)                        | none                    |
| @graphql-tools/utils | vuln x2 high, minor                                                           | 12.0.0 -> 12.0.1 (merge and schema also resolve 12.1.0) | DEV-ONLY | 🟡 B          | 🔴 E (13.2.3, @apollo/server excludes it)   | waits on @apollo/server |
| graphql-scalars      | vuln high GHSA-x8rm-f576-gq67 (Dependabot did not list), major                | 1.26.0                                                  | DEV-ONLY | 🟢 A          | 🔴 E (2.0.1, type-graphql peer excludes it) | waits on type-graphql   |

Kept out of the plan by `--to`: none. Every package in the audit has a row.

## Appendix B: Details

## Evidence (reasoning, skim or skip)

### Findings

- F1 Alerts versus audit. The 17 `auto_dismissed` alerts are not open, but the audit still lists their advisories, so they are in scope. Dependabot did not list: cross-spawn (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f), glob (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g), graphql-scalars (GHSA-x8rm-f576-gq67), minimatch (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), qs (GHSA-6pq8-jhm2-2vcw) and tar (GHSA-9239-v992-p74f, GHSA-5qxq-cgm8-6j7r, GHSA-343g-5v7x-x325). `repo_advisories.mjs` also found advisories in neither list: brace-expansion GHSA-6jwq-xf8q-xcwh (high, patched 1.1.22, 2.1.8, 5.0.13), qs GHSA-w4cr-vjpx-p82q, minimatch GHSA-2mvf-44v5-7m6v (patched 11.0.11), glob GHSA-hp5p-9wvv-f553 (patched 14.0.8) and several tar advisories patched in 8.0.5 to 8.1.4. They moved the lowest clean version of brace-expansion, qs and minimatch.
- F2 Nothing here ships. `pnpm why '<pkg>' --prod` printed nothing for all 12 packages. The published `dependencies` are `@lukeed/uuid`, `dataloader`, `lodash-es`, `reflect-metadata` and `typedi`, and none appears in the end-state lock diff. `typeorm` is a peer, so consumers bring their own copy. Install paths: CI uses `pnpm install --frozen-lockfile` (`ci.yml:25`) and `release.yml:39` adds `--ignore-scripts`, both honor the lock.
- F3 Reachability today, per advisory component. body-parser (GHSA-27r3): the example server uses `bodyParser.json()` only (`src/examples/typeorm/index.ts:141`), the test server listens on an ephemeral port, so reachable by local test traffic only. proxy-addr (GHSA-jqcg) matters only when `trust proxy` is configured, and the repo never sets it (`index.ts:140-158`), so no. qs: the repo does not import it and uses no urlencoded parser, so no. cross-spawn: eslint calls it in `runtime-info.js:13` and `cli.js:269` with fixed arguments (Windows batch files only), so unlikely, and a Windows machine running `eslint --env-info` is the only path. tar, ip-address, `@tootallnate/once`, glob 7 and minimatch 3 all come through sqlite3 5.1.7's node-gyp 8 chain, which runs only if the prebuilt binary download fails. glob 10.5.0 and minimatch 9.0.9 are loaded by typeorm at import (probe), but the repo declares entities as classes, not glob strings. graphql-scalars: the repo defines no `PhoneNumber` scalar (no match in `src`), so the ReDoS component is unreachable. Unknown for the Apollo copy of `@graphql-tools/utils` (GHSA-c4qx, `mergeIncrementalResult`): the probe does not load that copy.
- F4 Manifest ranges. `pnpm update --depth Infinity` rewrote ranges for 18 direct dependencies, including runtime `lodash-es` and `graphql ^16.6.0` to `^16.15.0`. A2 restores HEAD's ranges. Measured on a scratch copy: the route gives a lock with no package changes against the end-state lock, a `package.json` diff of only sqlite3, ts-node-dev and tsconfig-paths, `pnpm install --frozen-lockfile --lockfile-only` passes, and the audit shows 28 entries. Lock format unchanged (`lock_diff.mjs`: lockfileVersion 9.0), so no older-tool check was run.
- F5 `@apollo/server` 5.5.4 pins `@graphql-tools/utils` to `^10.9.1 || ^11.0.0 || >=12.0.0 <12.0.2`, which excludes the fix (12.0.2). Its own copy stays at 12.0.1 while `@graphql-tools/merge` 9.2.4 and `schema` 10.1.1 resolve 12.1.0 (two copies in the end-state lock). The only newer `@apollo/server` is `6.0.0-alpha.0`. An override is the alternative, and is left out for lack of a dry-run (Q4).
- F6 tar 8 cannot be reached. node-gyp 12.4.0 pipes a stream into `tar.extract()` (`lib/install.js:234`, read from the published tarball) and declares `tar ^7.5.4`. node-gyp 13.1.0 declares `^7.5.7`. tar 8.0.0 removed callbacks and Node streams, so a `tar` override to 8.x breaks node-gyp's header download. An override was tested in a first matrix run and dropped before the final run, because the tests never run node-gyp and would pass anyway.
- F7 sqlite3 is a devDependency and an optional peer of typeorm (`^5.0.3 || ^6.0.0` in typeorm 0.3.31). The 6.0.0 release marks the repository unmaintained. typeorm 1.0.0 drops the sqlite3 driver (`feat(sqlite)!: drop support for sqlite3 and default to better-sqlite3`) and removes `getConnectionManager`, and the test uses both (`src/examples/typeorm/index.ts:8` and `:32`). The glob 10.5.0 and minimatch 9.0.9 copies stay until typeorm 1.x, which drops glob.
- F8 T5 for `ts-node-dev` and `tsconfig-paths`: the only references are the `dev:typeorm` script and the two manifest lines (`package.json:41`, `:83`, `:84`). `pnpm why` shows no other parent for either, `tsconfig.json` has no `paths`, and `types_stubs.mjs` reports no stub candidates. Removing both drops 28 lock entries and glob 7.2.3's `rimraf@2.7.1` parent.
- F9 Probe (`probe` and `glob-probe`, measured: end-state). The test drove the real server and loaded body-parser 2.4.0, qs 6.17.1, proxy-addr 2.0.8, sqlite3 6.0.1, brace-expansion 2.1.8, glob 10.5.0, minimatch 9.0.9, `@graphql-tools/utils` 12.1.0 and graphql-scalars 1.26.0. It did not load tar, ip-address, `@tootallnate/once`, cross-spawn, the glob 14 and minimatch 11 copies or the `@graphql-tools/utils` 12.0.1 copy. `rimraf --glob` loaded glob 14.0.8. `eslint .` loads minimatch 11.0.10 and brace-expansion 5.1.2 through `@eslint/config-array` and `typescript-estree` (`pnpm why`).
- F10 The refresh moves 195 lock lines (`lock_diff.mjs` ADD, REMOVE and CHANGE) including in-range minors of eslint 10.8.1 to 10.16.0, express 5.2.1 to 5.3.0, `@apollo/server` 5.5.1 to 5.5.4 and rimraf 6.1.3 to 6.1.4. They are covered by the same checks and by no per-package walk, since they have no advisory.
- F11 Not applicable: the mysql2 scan, because no mysql2 or sql-escaper boundary is crossed.

### Baseline failures

- B None. `build`, `lint`, `format` and `probe` pass on `baseline` (measured: baseline), with 4 of 4 tests passing in the probe.

### Tests

- CI runs build, lint, `prettier --check` and `node --test dist/tests/typeorm.js`. That single file boots Apollo, express and body-parser on an ephemeral port against in-memory sqlite through typeorm, so it executes the new versions (the probe lists them). The matrix ran `build`, `lint`, `format`, `probe` (the test), `clean` (`npx rimraf dist`) and `glob-probe` on both trees. All pass on `baseline` and `end-state`. Not run: the oldest-Node check (only with `--experiments`), the consumer check (E1), CI on Linux (A6).

## Version walk (every version we upgrade past)

### proxy-addr 2.0.7 -> 2.0.8: upgrade safety 🟢 A

| Version             | Status | What changed that matters                                                                                   | Effect on us, or what to do                                                                    |
| ------------------- | ------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 2.0.8               | 🟢     | Fixes GHSA-jqcg-44mw-7w3h (IPv4-mapped IPv6 trust subnet spoofing). The rest is CI, README and typo changes | `trust proxy` never set (src/examples/typeorm/index.ts:140), probe loaded 2.0.8 and tests pass |
| **Stop S1 = 2.0.8** |        | The probe loads proxy-addr@2.0.8 (measured: end-state). Safety 🟢 A.                                        | `pnpm update --depth Infinity` (A2). Rollback: 2.0.7.                                          |

### body-parser 2.3.0 -> 2.4.0: upgrade safety 🟢 A

| Version             | Status | What changed that matters                                                                                                                      | Effect on us, or what to do                                                                       |
| ------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 2.4.0               | 🟢     | Fixes GHSA-27r3-jxmh-p828 (trailing bytes after a compressed body). Adds zstd support, JSON parse perf, `qs ^6.16.0`, option no longer mutated | `bodyParser.json()` only (src/examples/typeorm/index.ts:141), probe loaded 2.4.0 and 4 tests pass |
| **Stop S2 = 2.4.0** |        | The probe loads body-parser@2.4.0 (measured: end-state). Safety 🟢 A.                                                                          | `pnpm update --depth Infinity` (A2), also raises `^2.2.0` unless restored. Rollback: 2.3.0.       |

### qs 6.15.3 -> 6.17.1: upgrade safety 🟢 A

| Version              | Status | What changed that matters                                                                                                | Effect on us, or what to do                                         |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| 6.15.4 to 6.16.1     | 🟢     | Fixes GHSA-x5fp-wj9c-mxmx, GHSA-w4cr-vjpx-p82q, GHSA-4mjr-xmp4-gh2g and GHSA-6pq8-jhm2-2vcw (parse and stringify limits) | no `qs` import in `src`, only body-parser and express load it       |
| 6.16.2 to 6.17.1     | 🟢     | Parse and stringify fixes (numeric entities, prototype keys, `allowEmptyArrays`), `WHATWG` format                        | no urlencoded parser configured (src/examples/typeorm/index.ts:141) |
| **Stop S3 = 6.17.1** |        | The probe loads qs@6.17.1 (measured: end-state). Safety 🟢 A.                                                            | `pnpm update --depth Infinity` (A2). Rollback: 6.15.3.              |

### cross-spawn 7.0.6 -> 7.1.2: upgrade safety 🟡 B

| Version              | Status | What changed that matters                                                                                                                       | Effect on us, or what to do                                                                                                                     |
| -------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 7.1.0                | 🟡     | Fixes GHSA-ghv9-86vm-4v8m and GHSA-m6qr-m48x-3xhh (Windows). Line breaks in arguments now throw `TypeError`, `cmd.exe` runs with `/e:on /v:off` | eslint calls it with fixed arguments (node_modules/eslint/lib/shared/runtime-info.js:13), no check loads cross-spawn, `eslint --env-info` would |
| 7.1.1                | 🟡     | Fixes GHSA-w3gc-668g-rf8f. `cmd.exe` commands are always quoted, so `spawn('npm install')` fails with `ENOENT`                                  | same call sites, no check runs them                                                                                                             |
| 7.1.2                | 🟢     | Batch files found in `PATH` see their own directory again                                                                                       | no effect found                                                                                                                                 |
| **Stop S4 = 7.1.2**  |        | No check loads cross-spawn (F9). The check that would is `npx eslint --env-info`. Safety 🟡 B.                                                  | `pnpm update --depth Infinity` (A2). Rollback: 7.0.6.                                                                                           |
| 8.0.0                | 🟡     | Now an ES module with named exports only (`spawnSync()` replaces `spawn.sync()`), Node 22.13 or later, ships its own types                      | eslint 10.16.0 requires `^7.0.6` and calls `spawn.sync` (runtime-info.js:13), not measured                                                      |
| **Stop S19 = 8.0.0** |        | Future work. eslint's range excludes it. Safety 🔴 E.                                                                                           | wait for an eslint release that allows 8.x                                                                                                      |

### brace-expansion 5.0.9 -> 5.1.2: upgrade safety 🟢 A (latest 5.1.4: 🟡 D)

| Version             | Status | What changed that matters                                                                                                                                                     | Effect on us, or what to do                                                 |
| ------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 5.0.10 to 5.0.13    | 🟢     | Security fixes (GHSA-6j4f-fj2g-mc7p, GHSA-qhr7-859c-m2p7, GHSA-q2hr-2g5m-vwhr, GHSA-6jwq-xf8q-xcwh), commit list only, no release notes                                       | callers are minimatch 9 and 11 (`pnpm why`), lint and tests ran             |
| 5.1.0 to 5.1.2      | 🟡     | `expand` exposed as default export, sequences zero-padded only when an endpoint is zero-padded, perf                                                                          | glob and minimatch brace patterns only, `eslint .` loads 5.1.2 and passed   |
| **Stop S5 = 5.1.2** |        | `eslint .` loads brace-expansion 5.1.2 (F9), tests load 2.1.8. The 2.1.4 copy ends at 2.1.8 (GHSA-6jwq fixed in 2.1.8) and 1.1.18 is removed with `ts-node-dev`. Safety 🟢 A. | `pnpm update --depth Infinity` (A2) and A4. Rollback: 5.0.9, 2.1.4, 1.1.18. |
| **Stop S6 = 5.1.4** |        | Future work. Published 2026-12-07 07:39 UTC, inside the cooldown until 2026-12-08 07:39 UTC (A10). Safety 🟡 D.                                                               | `pnpm update brace-expansion --depth Infinity` after the cooldown           |

### glob 13.0.6 -> 14.0.8: upgrade safety 🟢 A (latest 15.0.2: 🔴 E)

| Version               | Status | What changed that matters                                                                                                                                                         | Effect on us, or what to do                                                                                    |
| --------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 14.0.0                | 🟡     | Major: minimatch 11, extglobs cannot contain `/`, long UNC forms, `ignore` accepts readonly arrays                                                                                | only caller is `rimraf` 6.1.4 for `clean` (package.json:40), `npx rimraf --glob "dist/**"` passes (glob-probe) |
| 14.0.1 to 14.0.8      | 🟢     | Fixes GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g and GHSA-hp5p-9wvv-f553, abort-signal fix                                                                                          | no effect found                                                                                                |
| **Stop S7 = 14.0.8**  |        | `rimraf --glob` loads glob 14.0.8 (measured: end-state). The 7.2.3 copy is removed with `ts-node-dev` and the 10.5.0 copy stays (typeorm 0.3.31 requires `^10.5.0`). Safety 🟢 A. | `pnpm update --depth Infinity` (A2), A3 and A4. Rollback: 13.0.6.                                              |
| 15.0.0                | 🟡     | Node 20 or later, streams replaced by hand-rolled iterators, path-scurry 4                                                                                                        | rimraf 6.1.4 requires `^14.0.3` and `clean` uses it (package.json:40), not measured                            |
| **Stop S20 = 15.0.2** |        | Future work. rimraf's range excludes it. Safety 🔴 E.                                                                                                                             | wait for a rimraf release that allows 15.x                                                                     |

### minimatch 10.2.6 -> 11.0.10: upgrade safety 🟢 A (latest 11.0.11: 🟡 D)

| Version               | Status | What changed that matters                                                                                                                                | Effect on us, or what to do                                                                |
| --------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 11.0.0                | 🟡     | Major: new matcher, `normalize` option, unused API surface removed, extglob sections cannot contain `/`                                                  | callers are `@eslint/config-array` and `typescript-estree` (`pnpm why`), `eslint .` passes |
| 11.0.1 to 11.0.10     | 🟢     | Fixes GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4, GHSA-cf2h-pxjq-68xw, GHSA-hqmv-qgp3-jx75 and GHSA-3924-r96c-gp9w. Node 18 dropped in 11.0.3              | repo runs Node 24 (.nvmrc:1)                                                               |
| **Stop S8 = 11.0.10** |        | `eslint .` loads minimatch 11.0.10 (F9). Still in range of GHSA-2mvf-44v5-7m6v (low). The 9.0.9 copy stays (glob 10.5.0 requires `^9.0.4`). Safety 🟢 A. | `pnpm update --depth Infinity` (A2). Rollback: 10.2.6.                                     |
| **Stop S9 = 11.0.11** |        | Future work. Fixes GHSA-2mvf-44v5-7m6v. Published 2026-12-07 18:05 UTC, cooldown ends 2026-12-08 18:05 UTC (A10). Safety 🟡 D.                           | `pnpm update minimatch --depth Infinity` after the cooldown                                |

### ip-address 10.5.0 -> removed: upgrade safety 🟢 A

| Version                | Status | What changed that matters                                                                                        | Effect on us, or what to do                                                      |
| ---------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| removal                | 🟢     | sqlite3 6.0.1 uses node-gyp 12.4.0, which no longer pulls the make-fetch-happen and socks chain that required it | `pnpm why` showed only that chain, end-state lock removes ip-address (lock_diff) |
| **Stop S10 = removed** |        | Safety 🟢 A.                                                                                                     | A3. Rollback: 10.5.0.                                                            |

### @tootallnate/once 1.1.2 -> removed: upgrade safety 🟢 A

| Version                | Status | What changed that matters                                                                                                                                 | Effect on us, or what to do                                              |
| ---------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| removal                | 🟢     | Pulled in only by `http-proxy-agent` 4.0.1 through node-gyp 8, which sqlite3 6.0.1 replaces. 2.0.1 was the other way (`http-proxy-agent` 4 pins `^1.1.2`) | `pnpm why` showed only that chain, end-state lock removes it (lock_diff) |
| **Stop S11 = removed** |        | Safety 🟢 A.                                                                                                                                              | A3. Rollback: 1.1.2.                                                     |

### tar 6.2.1 -> 7.5.24: upgrade safety 🟡 B (latest 8.1.5: 🔴 E)

| Version               | Status | What changed that matters                                                                                                                                                                | Effect on us, or what to do                                                                                  |
| --------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 7.0.0 to 7.5.24       | 🟡     | Node 18 floor, `chmod` default off, symlink and PAX hardening, 22 advisories still open on 7.5.24                                                                                        | only node-gyp 12.4.0 uses it (`lib/install.js:211`, `:234`), no check loads tar                              |
| **Stop S12 = 7.5.24** |        | tar still has 22 advisories, fixed only in 8.0.0 or later (`stop_advisories.mjs`). No check loads it, the one that would is a sqlite3 source build with no prebuilt binary. Safety 🟡 B. | A3 (`sqlite3@^6.0.1`). Rollback: 6.2.1.                                                                      |
| 8.0.0                 | 🔴     | Breaking: callbacks and Node streams removed, `Uint8Array`, subpath exports removed, Node 22 floor                                                                                       | node-gyp 12.4.0 pipes a stream into `tar.extract()` (lib/install.js:234) and requires `^7.5.4`, not measured |
| **Stop S13 = 8.1.5**  |        | Future work. Blocked by node-gyp's range (F6), so safety 🔴 E. It needs a node-gyp that supports tar 8, then sqlite3 on it.                                                              | wait for node-gyp, or replace sqlite3 (F7)                                                                   |

### sqlite3 5.1.7 -> 6.0.1: upgrade safety 🟢 A

| Version              | Status | What changed that matters                                                                                                                                                  | Effect on us, or what to do                                                                                                                             |
| -------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.0.0                | 🟡     | Repository marked unmaintained, dependencies and SQLite bumped, node-gyp 8 to 12, tar 6 to 7, Node `>=20.17.0`                                                             | typeorm loads sqlite3 by driver name (src/examples/typeorm/index.ts:32), probe loaded 6.0.1 and tests pass, Linux binary for the CI runner not measured |
| 6.0.1                | 🟢     | Prebuilt binaries for alpine and musl                                                                                                                                      | no effect found                                                                                                                                         |
| **Stop S14 = 6.0.1** |        | The probe loads sqlite3@6.0.1 and the matrix native rebuild passed on Windows, Node v26.5.0 (measured: end-state). The Linux CI install is not measured (A6). Safety 🟢 A. | A3. Rollback: 5.1.7.                                                                                                                                    |

### @graphql-tools/utils 12.0.0 -> 12.0.1: upgrade safety 🟡 B (latest 13.2.3: 🔴 E)

| Version               | Status | What changed that matters                                                                                                                   | Effect on us, or what to do                                                         |
| --------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 12.0.1                | 🟢     | Fixes GHSA-7mx3-vvmw-hjmv (`mergeDeep` prototype pollution)                                                                                 | reached through `@apollo/server` 5.5.4 only (`pnpm why`), the repo never imports it |
| **Stop S15 = 12.0.1** |        | The probe does not load this copy (it loads 12.1.0, which merge and schema use). Still in range of GHSA-c4qx-w738-7hr3 (high). Safety 🟡 B. | `pnpm update @graphql-tools/utils --depth Infinity` (A2). Rollback: 12.0.0.         |
| 12.0.2                | 🟡     | Fixes GHSA-c4qx-w738-7hr3 (`mergeIncrementalResult` prototype pollution)                                                                    | `@apollo/server` 5.5.4 requires `<12.0.2` (F5), not measured                        |
| 12.0.2 to 12.1.0      | 🟢     | Print, merge and prune fixes, commit list only                                                                                              | merge and schema already run 12.1.0 in the probe                                    |
| **Stop S16 = 12.0.2** |        | Future work. The parent's range excludes it (F5), so safety 🔴 E.                                                                           | wait for an `@apollo/server` that allows it, or an override (Q4)                    |

### graphql-scalars 1.26.0 -> 1.26.0: upgrade safety 🟢 A (latest 2.0.1: 🔴 E)

| Version               | Status | What changed that matters                                                                                                                                                             | Effect on us, or what to do                     |
| --------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 2.0.0                 | 🟢     | Drops `graphql-js` below 16 and Node 20                                                                                                                                               | repo uses graphql 16.15 and Node 24 (.nvmrc:1)  |
| **Stop S17 = 1.26.0** |        | No move. The probe loads graphql-scalars@1.26.0 (measured: end-state). Still in range of GHSA-x8rm-f576-gq67, whose `PhoneNumber` scalar the repo does not use (F3). Safety 🟢 A.     | none                                            |
| **Stop S18 = 2.0.1**  |        | Future work. `type-graphql@2.0.0-rc.3` peers `graphql-scalars ^1.25.0` and rc.3 is its newest release, so the peer is unmet. Do not remove the package: it is that peer. Safety 🔴 E. | wait for a type-graphql release that allows 2.x |

## Future stops

- glob 10.5.0 and minimatch 9.0.9 (held copies): need typeorm 1.x, which drops glob. typeorm 1.1.4 needs code changes here (sqlite3 driver removed, `getConnectionManager` removed, F7) and Node `^20.19.0 || ^22.13.0 || >=24.11.0`. Not measured.
- tar 8.1.5, `@graphql-tools/utils` 12.0.2 and graphql-scalars 2.0.1: the blockers and unblocking releases are in their walks above.
- brace-expansion 5.1.4 and minimatch 11.0.11: cooldown only (A10).
- cross-spawn 8.0.0 (eslint 10.16.0 requires `^7.0.6`) and glob 15.0.2 (rimraf 6.1.4 requires `^14.0.3`): wait on their parents, not measured.

## Follow-up experiments

- E1 consumers not checked. This is a published library, so the consumer type-check did not run. No `dependencies` entry changes, so no consumer-visible move is expected. Run `/isoft-dev:update-dependencies-report --scope=vulns --to=plan --consumer`.
- E2 typeorm 1.x (needed for the glob 10.5.0 and minimatch 9.0.9 copies) with the example moved off sqlite3: not tried. Run `/isoft-dev:update-dependencies-report glob --to latest --trial-fixes`.
