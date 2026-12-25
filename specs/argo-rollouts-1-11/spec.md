---
title: Argo Rollouts 1.11 Upgrade and Follow-ons: Build Specification
program: Hangar · Argo Rollouts 1.11
board: https://claude.ai/artifact/PQmYMf7ZUg9Hh6ceq9hY5M
updated: 2026-12-25
---

Status: approved by James, 2026-12-23 17:57 PDT (A-67 a, Hangar Architect Board): straight to 1.11.0, no 1.10.2 stop. Amended 2026-12-25 for his decision A-76 a (2026-12-24, Hangar Architect Board): **1.9.3 on both clusters now; 1.11 waits for an upstream fix.** Paused 2026-11-16 to 2026-12-23.

2026-11-10 · James

Hangar runs Argo Rollouts **v1.9.1** on both clusters. This spec moves both to **1.9.3**, hangar-dev first and then hangar-prod.

It first aimed at **1.11.0**, the latest release (2026-12-09). Tests before the rollout found that 1.10.2 and 1.11.0 can leave a Rollout with notifications stuck ([argo-rollouts#5316](https://github.com/argoproj/argo-rollouts/issues/5316), open; section 4 has the counts). Hangar's release records depend on those notifications, so 1.11 is now package RO-10, which stays blocked until upstream releases a fix.

What needs 1.11 waits with it: rollout durations in Glidepath's release record and in Tower, the deploy-duration SLO, and the traffic routing spike. Tower's part of the timing is built and shows "not recorded" until then.

Source for 1.11: the [v1.11.0 release notes](https://github.com/argoproj/argo-rollouts/releases/tag/v1.11.0). The blog post returns 403 to automated fetches, so it was not read.

## 1. How to use this spec {#how-to-use}

This spec is written for a managing Claude Code session that does the work by handing packages to subagents. Each package card in section 6 stands alone. It names its repos, its dependencies, what to build, how to prove it on the live clusters, and what only the user can do.

### The Strip Board

This program has its own Strip Board (linked at the top of this page). The managing agent reads it at the start of every turn. Every question for the owner is an `A` strip, every owner-only step a `Y` strip, every problem an `I` strip, every package a `W` strip, everything shipped a `C` strip, and every claim not yet proven an `R` strip. Chat stays short and names strip ids. The packages now run from the [Hardening board](https://claude.ai/artifact/T2UG8MVL7uTmv6hX939R33). On the first board, decisions 8.1 to 8.5 are seeded as `A-2` to `A-6` (`A-1` asks whether to start), decision 8.6 as `Y-2`, and the packages as `W-1` (RO-0) to `W-10` (RO-9). The protocol is [`STRIP-BOARD-PROTOCOL.md`](https://github.com/jfillman/agent-kit/blob/main/skills/spec-workflow/assets/STRIP-BOARD-PROTOCOL.md) in agent-kit.

### Roles

| Role | Reads | Owns |
|---|---|---|
| Managing agent | Sections 1 to 5, 7 and 8 in full; each package card before delegating it | Sequencing (section 7), the apron render and gitops PRs, merges where authorized, live verification, memory and doc status, every hand-off to the user |
| Subagent | Its package card, section 1's rules, and the README, AGENTS.md and docs that the card names | One PR in one repo unless the card says otherwise, with tests and docs. Reports back a PR link, what was verified, and what was left out |
| User (platform owner) | The spec and the PR links | gitops-hangar-prod merges and every other hangar-prod mutation, gitsign commits, Backstage merges the classifier refuses, upstream issues or PRs to argoproj, and every decision in section 8 |

### Model per subagent

The managing agent sets the Agent tool's `model` on every subagent, chosen by the kind of work. A subagent never inherits the managing session's model.

| Work | Model | Agent `model` |
|---|---|---|
| Coding: re-vendoring manifests, chart and composition changes, relay or API changes, Tower UI, tests and docs written with the code, review-bot fixes, merging main into a branch | Sonnet 5.5 | `sonnet` |
| Research: read-only surveys of repos, clusters, release notes, upstream PRs, plugin docs and metrics; collecting evidence and digests | Haiku 5.5 | `haiku` |
| A card that is mostly design (RO-8) | Sonnet 5.5, with its research sub-steps given to Haiku | `sonnet` |

In practice:

- The model goes on the brief's first line (`Model: sonnet` or `Model: haiku`), so the choice is visible before launch.
- A resumed agent keeps the model it started with.
- Opus is used only if the owner asks for it on a package.
- If a Haiku research agent finds the task needs code changes, it stops and reports. It does not edit.

### Package card format

Every card has the same fields, so a subagent's brief is its card copied word for word plus section 1's rules.

- **Id and title.** `RO-n`.
- **Model.** `sonnet` or `haiku`.
- **Repos.** Where the PRs land.
- **Depends on.** Packages that must be merged, and live where the card says so, before this one starts.
- **Build.** The concrete deliverable.
- **Done when.** The acceptance tests. They always include one negative test and one live check with quoted evidence.
- **Rollout.** Which steps of the release chain (below) the package needs.
- **User steps.** What the agent cannot do and must hand over.

### Rules every subagent follows

1. Work in a fresh worktree from `origin/main`. Use `git -C <path>` and `gh --repo <owner/repo>` on every call. Never `git stash` on a shared checkout, never force-push, never skip signing. If a repo needs gitsign, stop and hand the commit to the user.
2. Never edit a gitops repo by hand. Change the apron template, then render. A render is committed only when its `git diff --stat` touches exactly the files the card expects.
3. glidepath-api is the CI/CD interface. Tower reads release duration from a glidepath-api endpoint, never from the relay or a ConfigMap through the Kubernetes proxy. Rollout and AnalysisRun reads stay on the Kubernetes proxy (they are not CI/CD).
4. Tower's control taxonomy (filter, action, link, status) does not change. Duration is **status**. Any new button gets `onMouseDown={preventFocusScroll}`.
5. Every image and plugin binary must ship for both amd64 and arm64.
6. Docs change in the same PR as the code: apron's README for the component, glidepath `docs/admin/adr/0021-*` and `multi-cluster.md`, airframe chart docs, and Tower docs.
7. Run the repo's full test suite and read `gh pr checks` and the review bot's comment (Qodo, which replaced PR Lens on 2026-11-16) before reporting a PR ready. A merge needs every check green. Never chain a merge after a checks command.
8. "No errors" is not evidence. A live check quotes a command and its output: a controller image, a Rollout phase, a relay log line, an API response.
9. The final report names what was descoped and why, next to what was done.

### The release chain

The managing agent runs these steps one command at a time, never joined with `;` or `&&`:

1. The apron PR merges once every check is green.
2. Render `gitops-hangar-dev` over a clean `git archive origin/main` export (`python3 hack/render.py --cluster <c>/cluster.yaml --out <c> --apron-root <apron>`), then diff. The gitops PR touches only the expected paths. Merge it.
3. The `argo-rollouts` Application syncs by hand and never with prune: follow "Before the sync that changes the version" in apron's `docs/argo-rollouts.md`, and sync when no release is under way. Then confirm the controller image, that the pod is Ready, and the CRD version (`kubectl get crd rollouts.argoproj.io -o jsonpath='{.metadata.annotations}'`).
4. Run the card's live checks on hangar-dev, including the releases the card names.
5. Render `gitops-hangar-prod` the same way and open the PR. **The user merges it.** Then repeat steps 3 and 4 on hangar-prod. Backstage itself is a Rollout on hangar-prod, so check Tower loads.
6. Record the evidence in memory (`project_argo_rollouts_1_11_eval.md`) and in apron's component README.

Glidepath and Tower packages add their own tail. Glidepath: tag, then the catalog and relay image pin in apron. Tower: tag, then the backstage pin bump. Run `yarn tsc` from a clean cache before the backstage merge.

### The done bar

A package is done when:

- its PRs are merged;
- its versions are live on every cluster the card names;
- its positive and negative tests passed against the live cluster, with the evidence quoted;
- its docs are updated.

Status words follow Hangar: **Built** (exists and tested), **Draft** (written, never applied), **Proposal** (designed, not written), **Unverified** (depends on something not checked).

## 2. Hangar context {#hangar-context}

| Part | Role in this work |
|---|---|
| **apron** | Vendors the Rollouts install manifest at `templates/10-crds-operators/argo-rollouts/` (directory source, `ServerSideApply=true`). It also owns the notifications ConfigMap that sends ADR-0021 facts to `glidepath-relay`. |
| **Airframe** | `airframe-application` renders every app's `Rollout` (canary by default, blueGreen optional, `rollbackWindow: {revisions: 3}`), Services, an optional Gateway API `HTTPRoute`, and the `hangar.io/release-tracked=true` label that subscribes a Rollout to facts. It also owns 7 Prometheus ClusterAnalysisTemplates (`airframe/analysis/`) and the RolloutWatch / HolmesGPT diagnosis composition. |
| **Glidepath** | `glidepath-relay` (`glidepath/broker/cmd/glidepath-relay/facts.go`, `reducer.go`) turns facts into release CDEvents and the release record. glidepath-api (`api/internal/releases`) serves releases to Tower. ADR-0021 phase 4 rollback relies on `rollbackWindow`. |
| **Tower** | Reads Rollout status through the Kubernetes proxy (`types.ts`, `CanaryRampChart.tsx`, `tabs/deployments/StageDetail.tsx`, `fleet/opsWallModel.ts`). It reads release records from glidepath-api (`useReleaseRecords.ts`) and controls Rollouts with a scoped `patch` on `rollouts.argoproj.io`. |
| **Clearance** | Not changed by this work. Prod gitops changes may pass through the G-ARGO gate on hangar-prod; RO-0 confirms whether `10-crds-operators` apps are covered. |

## 3. Current state as built (verified live 2026-11-10) {#current-state}

| Item | State | Evidence |
|---|---|---|
| Controller on hangar-dev | `quay.io/argoproj/argo-rollouts:v1.9.1` | `kubectl -n argo-rollouts get deploy` |
| Controller on hangar-prod | `quay.io/argoproj/argo-rollouts:v1.9.1` | same |
| Rollouts on hangar-dev | baggage, boarding (dev and pr-55), checkin, flight, gate | `kubectl get rollouts -A` |
| Rollouts on hangar-prod | backstage (prod), boarding, flight, gate (prod), gate (staging) | same |
| Upstream | 1.11.0 GA, released 2026-12-09, is the latest (no 1.11.x patch yet); 1.10.2 and 1.9.3 were 2026-11-04. Upstream `install.yaml` sha256: v1.9.1 `78c82343803c2bbc13a36049e269a532dd67f25b7e2cb3603c99e31d8d8a40b5`; v1.10.2 `b8280994791eaee7eb91c8b84450efcc6e0292fca5aafc18c1b0ebc5d18dbefe`; v1.11.0 `8ba1b15e22b4d1a38b12893af295fa803a925ac456aac8dda97f7149fdddcffc` (verified 2026-12-23) | `gh release list --repo argoproj/argo-rollouts` |
| Image pin | Tag only, no digest | `install.yaml` |
| Vendored manifest | Not the pristine upstream asset: about 10 lines of local edits (ytt `#@if isControlPlane` conditionals around the notification Secret, which an ExternalSecret owns; controller resource requests cpu 100m, memory 128Mi). Its sha256 therefore differs from upstream. | `templates/10-crds-operators/argo-rollouts/install.yaml` in apron |
| Per-cluster version | None. Profiles only carry `argoRollouts: true` | apron profiles |
| Dashboard | Not deployed (1 Deployment in the manifest) | `install.yaml` |
| Analysis providers | All 7 ClusterAnalysisTemplates use `prometheus` at `kube-prometheus-stack-prometheus.observability:9090`; no `web:` provider in any Hangar repo | grep over the Hangar repositories |
| Traffic routing | None. `setWeight` only sets the pod ratio (`setWeight: 10` at replicas 2 sends about 50% of traffic) | `rollout.yaml` |
| Ingress | Gateway API `HTTPRoute` (optional per app) | `templates/networking/httproute.yaml` |
| Controller metrics | `argo-rollouts-metrics` Service exists; no ServiceMonitor for it in apron | **Unverified** whether anything scrapes it |
| Facts | Sent by hangar-prod only: apron leaves the notifications out on the control-plane cluster, hangar-dev (checked 2026-12-25). 5 triggers, each gated on `observedGeneration == generation`; heartbeat every 15 min; `fact-degraded` de-duplicates on `status.message` | `notifications-configmap.yaml` |
| Tower canary weight | Derived on the client from `currentStepIndex` and the step list | `tower/src/types.ts:289` |

## 4. What 1.9.1 → 1.11 changes for Hangar {#what-changes}

**1.9.1 → 1.9.3 (RO-3, RO-4).** Upstream's manifest differs in one line, the controller image, so CRDs and roles do not change. The controller changes how its workers shut down; the rest is a dashboard fix and Go and dependency updates.

**Why not 1.10.2 or 1.11.0.** From 1.10 on, the controller requeues a Rollout when its cached copy looks older than the last one it wrote. With notifications on, that check can stay true, and the controller then does nothing more for the Rollout until something writes to it. Counted on throwaway kind clusters with Hangar's notifications, 2026-12-24 and 2026-12-25:

| Version | Notifications | What ran | Stuck |
|---|---|---|---|
| 1.9.3 | on | 12,000 scalings and pod replacements | 0 |
| 1.11.0 | on | 12,000 scalings and pod replacements | 30 |
| 1.11.0 | on | 12,000 releases | 1 * |
| 1.11.0 | sent twice | 12,000 releases | 2 * |
| 1.11.0 | off | 12,000 of each | 0 * |
| 1.10.2 | sent twice | 3,000 releases | 4 * |

\* From the first count, which could miss a stuck Rollout that looked Healthy, so these are minimums. That count found 8 in 12,000 scalings and pod replacements on 1.11.0. The corrected count can still miss a loop that starts more than about 4 seconds after a change, on a Rollout that is Healthy by then.

1.9.1 and 1.9.3 do not have this check, so they cannot get stuck this way. That comes from reading the code, and the corrected count on 1.9.3 agrees ([run](https://github.com/jfillman/apron/actions/runs/51764191083)). 1.9.1 ran only 384 releases, in the first count. Hangar's 15-minute heartbeat freed the two Rollouts that were left alone, after 13 and 14 minutes.

**1.9.1 → 1.11 (RO-10).**

| Change | Version | Impact | Package |
|---|---|---|---|
| **Blocker:** a Rollout with notifications can get stuck ([#5316](https://github.com/argoproj/argo-rollouts/issues/5316)) | 1.10, 1.11.0 | Releases and scaling stop for that Rollout until something writes to it | RO-10 |
| Notifications panic fix for Unstructured writes ([#4844](https://github.com/argoproj/argo-rollouts/pull/4844)) | 1.10.0 | Hangar's facts depend on notifications | RO-10 |
| Abort syncs the desired-replicas annotation ([#4919](https://github.com/argoproj/argo-rollouts/pull/4919)); skips needless ephemeral-metadata pod listing ([#4951](https://github.com/argoproj/argo-rollouts/pull/4951)) | 1.10.0 | Abort correctness; controller load on the laptop-hosted prod | RO-10 |
| **Breaking:** the dashboard binds to 127.0.0.1. Already shipped in 1.10.1 (a backport, GHSA-366v-5xmx-36vh) and 1.10.2, not only in 1.11 | 1.10.1 | None (not deployed) | RO-10 re-checks |
| **Breaking:** the web provider evaluates its conditions on empty and non-JSON bodies | 1.11.0 | None today; tenants can pass their own analysis through `rollout.canaryAnalysis` | RO-10 re-checks |
| **Rollout duration tracking** ([#4774](https://github.com/argoproj/argo-rollouts/pull/4774)): `status.duration.{rolloutStartedAt, manualPauseStartedAt, totalManualPauseDurationSeconds, finishedAt, completionStatus}`; histograms `rollout_duration_seconds`, `rollout_progression_duration_seconds` and `rollout_manual_pause_duration_seconds`, labelled only by `status` | 1.11 | The CRD change is additive. Per-release timing goes through facts; the histograms give only fleet-wide totals. The only ClusterRole change from 1.10.2 is create/delete on `apisixroutes`, which Hangar does not use. No controller flag changes, and no Gateway API or Traefik changes in the notes | RO-5, RO-6, RO-7 |
| Canary and blueGreen reconcile moved onto a stage pipeline ([#5079](https://github.com/argoproj/argo-rollouts/pull/5079)) | 1.11 | **The main risk.** The relay reducer and Tower read `phase`, `message` and `currentStepIndex`; `fact-degraded` de-duplicates on `message` | RO-10 |
| Three fixes added between rc1 and GA ([#5238](https://github.com/argoproj/argo-rollouts/pull/5238): clear canary traffic weights after switching to blueGreen; [#5276](https://github.com/argoproj/argo-rollouts/pull/5276): patch ReplicaSet scale and ephemeral metadata instead of Update; [#5220](https://github.com/argoproj/argo-rollouts/pull/5220): the notification self-service flag is honored in the event recorder) | 1.11.0 | #5238 matters only if blueGreen with traffic routing is ever used. #5276 changes how the controller writes ReplicaSets, so RO-10 watches for write conflicts. #5220 can change which notifications are recorded, so RO-10 checks Hangar's notifications config. (The other two GA cherry-picks, #5268 CVE dependency bumps and #5254 CI, need no action.) | RO-10 |
| Notification templates can read `.context` ([#5132](https://github.com/argoproj/argo-rollouts/pull/5132)) | 1.11 | Could replace `@@CLUSTER_NAME@@` in the fact path | Later |
| Abort shifts traffic to stable before scale-down ([#4900](https://github.com/argoproj/argo-rollouts/pull/4900)); `maxTrafficWeight` validation ([#4924](https://github.com/argoproj/argo-rollouts/pull/4924), [#4923](https://github.com/argoproj/argo-rollouts/pull/4923)) | 1.11 | Applies only once traffic routing exists | RO-8, RO-9 |
| Prometheus basic and Google auth; `secretKeyRef` across namespaces ([#4648](https://github.com/argoproj/argo-rollouts/pull/4648)) | 1.11 | Not needed while analysis queries an in-cluster, unauthenticated Prometheus | none |
| CI on Kubernetes 1.37; Go 1.26.10 | 1.11 | Note for cluster upgrades | none |

## 5. Gap analysis {#gap-analysis}

| Gap | Why it matters | Package |
|---|---|---|
| Two patch releases behind | Misses upstream's dependency updates | RO-3, RO-4 |
| Two minor versions behind | Misses the notifications and abort fixes and rollout durations; a bigger jump later. Accepted until #5316 is fixed | RO-10 |
| Image pinned by tag | A re-tag would change prod without a commit | RO-3 |
| One apron template for both clusters | Cannot upgrade hangar-dev ahead of hangar-prod | RO-3 |
| Controller metrics may be unscraped | No fleet view of rollouts; the 1.11 histograms would go nowhere | RO-2 |
| Release record has no timing | No split between time progressing and time waiting on approval; no deploy-duration SLO | RO-5, RO-6, RO-7, after RO-10 |
| Canary weight is a pod ratio | Analysis at "10%" sees about half the traffic | RO-8, RO-9 |
| A new controller version is untested against facts, and the vendored manifest carries local patches that a re-vendor would lose | A silent change in phase or message would mis-report releases | RO-3 |

## 6. Work packages {#work-packages}

### RO-0 · Pre-upgrade survey
<!-- pkg status=done wave=W0 strip=W-1 -->

- **Model.** `haiku`
- **Repos.** None for the survey itself (read only). Writes `specs/plans/REPORT-argo-rollouts-survey-2026-11.md` in the hangar repo, by pull request.
- **Depends on.** Nothing.
- **Build.** A report that answers each of these with the command and output:
    1. Any `web:` provider, dashboard Deployment, or `kubectl argo rollouts dashboard` use across apron, airframe, every `gitops-*` and `*-tenants` repo, and the tenant `envs/*.yaml`.
    2. The full CRD and RBAC diff between the v1.9.1 and v1.11.0 `install.yaml` release assets, plus the sha256 of each (v1.11.0 should be `8ba1b15e22b4d1a38b12893af295fa803a925ac456aac8dda97f7149fdddcffc`).
    3. Whether anything scrapes `argo-rollouts-metrics` on each cluster (`up{job=~".*rollouts.*"}` in Prometheus), and whether a NetworkPolicy blocks it.
    4. Whether the Clearance G-ARGO gate on hangar-prod covers the `argo-rollouts` Application, and what a gitops-hangar-prod change to it needs.
    5. The multi-arch index digest for `quay.io/argoproj/argo-rollouts` at v1.11.0.
    6. The Gateway API implementation and version behind `hangar-gateway` on each cluster, and whether it supports weighted `backendRefs` (for RO-8).
    7. Apron's local patches to the vendored `install.yaml`: a diff of it against the upstream v1.9.1 asset, with each local edit listed (expected: the ytt `#@if isControlPlane` conditionals around the notification Secret, and the controller requests cpu 100m and memory 128Mi), so RO-3 and RO-4 re-apply them.
- **Done when.** Every question has quoted evidence or is marked Unverified with the reason. Item 7's list reproduces the vendored file when applied to the v1.9.1 asset. Negative check: the grep in item 1 is run against a fixture file known to contain `web:`, which proves it would match.
- **Rollout.** None.
- **User steps.** None.
- **Evidence.**
  - hangar#255 merged 2026-12-23: the survey, with each answer quoted or marked Unverified.

### RO-1 · Upgrade to 1.10.2, pinned by digest
<!-- pkg status=dropped wave=W1 strip=W-2 -->

Dropped 2026-12-23 (proposed for James, decision 8.1): 1.11.0 is GA, and a 1.10.2 lab stop would cost scarce lab time for a version Hangar would leave within weeks. The digest pin, the README rule and the vendoring work moved to RO-3, and the soak and RO-1's live checks moved to RO-3 and RO-4.

- **Repos.** None (dropped).
- **Depends on.** Nothing (dropped).
- **Build.** Nothing; see RO-3.
- **Done when.** Not applicable; RO-3 and RO-4 carry the checks.

### RO-2 · Controller metrics scraped
<!-- pkg status=done wave=W1 strip=W-3 depends=RO-0 -->

- **Model.** `sonnet`
- **Repos.** apron (`40-observability` or the argo-rollouts component).
- **Depends on.** RO-0, item 3. Skip this card if RO-0 shows the metrics are already scraped on both clusters.
- **Build.** A ServiceMonitor for `argo-rollouts-metrics` and any NetworkPolicy allowance it needs, rendered for hangar-dev. No hangar-prod render is needed while its observability stack is off (see Scope). Use the label the kube-prometheus-stack selector expects.
- **Done when.** `up{service="argo-rollouts-metrics"} == 1` on hangar-dev, and `rollout_info` returns one series per Rollout there. Negative test: the query for a Rollout that does not exist returns empty.
- **Scope (amended 2026-12-24).** hangar-dev only. hangar-prod runs without the observability stack, so it has no Prometheus to scrape with. If observability is turned on there, run the same checks on it then.
- **Rollout.** Release chain steps 1 to 6, for hangar-dev.
- **User steps.** None.
- **Evidence.** Built in [apron#441](https://github.com/jfillman/apron/pull/441), live through [gitops-hangar-dev#292](https://github.com/jfillman/gitops-hangar-dev/pull/292). On 2026-12-24 at 16:49 PDT `up` returned one series with value 1, `rollout_info` returned one series for each of the 8 Rollouts, and the query for a Rollout that does not exist returned nothing.

### RO-3 · Per-cluster version and 1.9.3 on hangar-dev
<!-- pkg status=in-progress wave=W2 strip=W-4 depends=RO-0 -->

- **Model.** `sonnet`
- **Repos.** apron, gitops-hangar-dev.
- **Depends on.** RO-0, including its list of apron's local patches (item 7). Decisions 8.1 and 8.2.
- **Build.**
    - `components.argoRollouts.version` in `cluster.yaml` picks the vendored manifest. The default stays v1.9.1, so no cluster's render changes until its `cluster.yaml` does.
    - Vendor 1.9.3 from the upstream release asset (sha256 `b9c9a1f6e022c15bd56e67f87f93e94ce898c63b5f759db99455e44bf377f00e`) into `argo-rollouts/v1.9.3/`, with RO-0 item 7's patches and the controller image pinned by its index digest. `apron check` refuses an image without a digest, except on v1.9.1.
    - Remove the vendored 1.11.0. `apron check` refuses 1.10.x and 1.11.0 and says why.
    - A CI test, `rollouts-facts`, installs 1.9.1 and then 1.9.3 on a kind cluster and compares the facts of six releases, two of them with the controller's pod deleted midway.
    - Set hangar-dev to v1.9.3.
- **Done when.**
    - The patched manifest differs from upstream's 1.9.3 only by RO-0 item 7's list and the digest.
    - `rollouts-facts` passes: both versions send the same facts with the same bodies. Negative tests: it fails when a fact is missing and when every fact arrives twice.
    - On hangar-dev the controller runs at the pinned digest and every Rollout is Healthy.
    - One release each of gate-api and parachute, started from Tower, with at least 1 replica, walks its steps and ends Healthy, Tower shows the steps correctly, and the controller log has no errors. Deploying an earlier image counts, if the registry still has it. parachute is the one with a pause step, and it runs 0 replicas on hangar-dev, so raise it to 1 first and set it back afterwards.
    - Negative test: `apron check` refuses v1.11.0, and hangar-prod's render does not change.
- **Not shown on hangar-dev.** Facts and the heartbeat: hangar-dev is the control-plane cluster and sends none. CI covers the facts, and RO-4 covers both live.
- **Rollout.** Release chain steps 1 to 4 (hangar-dev only).
- **User steps.** Merge the gitops-hangar-dev PR, approve or run the sync, and merge parachute's replica change if it goes through its GitOps repo.

### RO-4 · 1.9.3 on hangar-prod
<!-- pkg status=not-started wave=W3 strip=W-5 depends=RO-3 -->

- **Model.** `sonnet`
- **Repos.** apron, then gitops-hangar-prod.
- **Depends on.** RO-3's checks passed on hangar-dev.
- **Build.** Set hangar-prod's `components.argoRollouts.version` to v1.9.3. v1.9.1 is the way back, so it stays until the real release and the heartbeats below have passed. Then a second apron PR makes v1.9.3 the default, removes the v1.9.1 manifest, and gives `rollouts-facts` a new baseline, because it installs v1.9.1 today.
- **Done when.** On hangar-prod:
    - the controller runs at the pinned digest, every Rollout is Healthy, and Tower loads (Backstage is itself a Rollout);
    - a real release of one app walks its steps and ends Healthy, and its release record is complete;
    - that release sent each phase fact, counted from the controller's log ("Sending notification") and the Rollout's `notified.notifications.argoproj.io` annotation, both captured right after the release, because a prune job trims the annotation every 6 hours. An occasional identical repeat is accepted: 1.9.1 sends them too, and the relay ignores them;
    - within 30 minutes of the sync, every tracked Rollout has sent a heartbeat. If one is missing, tell the architect; going back to v1.9.1 is another gitops-hangar-prod PR for the owner.

    Negative test: a release whose analysis fails aborts by itself, and its record shows the failure. If no scratch app on hangar-prod can do that safely, the `failure` case of `rollouts-facts` shows the abort and the facts it sends. It involves no relay, so the evidence then says that the record half was not shown. That half stays open as unverified on the board (an `R` strip) and does not count as done.
- **Rollout.** Release chain steps 5 and 6.
- **User steps.** Merge the gitops-hangar-prod PR, and approve or run the sync.

### RO-5 · Rollout duration in the release facts and record
<!-- pkg status=in-progress wave=W1-W5 strip=W-6 depends=RO-10 -->

- **Model.** `sonnet`
- **Repos.** glidepath (relay, release record, glidepath-api, ADR-0021 docs), then apron (fact template).
- **Depends on.** RO-5a: nothing, and it is live. RO-5b: RO-10 on hangar-prod, the cluster that sends facts.
- **Build.**
    - **RO-5a (glidepath).** Add an optional `status.duration` to the relay's `fact` struct. Carry `startedAt`, `finishedAt`, `manualPauseSeconds` and `completionStatus` into the emission and the CDEvent. Store them on the release record and expose them on the glidepath-api releases endpoint, with the contract regenerated. An absent field gives null, so this lands before any controller change. Amend ADR-0021 with a short section.
    - **RO-5b (apron).** Add `"duration":{{toJson .rollout.status.duration}}` to `template.fact`. Keep the triggers and `oncePer` keys unchanged.
- **Done when.**
    - Unit tests cover a fact with duration, without it, and with an aborted `completionStatus`.
    - The record of a hangar-prod release, read from glidepath-api, shows all four fields. Quote the curl output. Progression time equals total time minus manual-pause time, within 2 s.
    - Negative test: a fact from a 1.9.x cluster (no field) is still accepted, and its record shows nulls rather than zeros.
- **Rollout.** A Glidepath tag, then the relay image and catalog pin in apron and the release chain; the apron fact template follows.
- **User steps.** None expected.
- **Evidence.**
  - Part a, glidepath#387 merged 2026-12-23: the release record carries the duration fields, with unit tests; glidepath-api rolled on hangar-dev. Records written before it show null. Not yet shown: a record with all four fields (needs RO-10 and part b).

### RO-6 · Tower shows release timing
<!-- pkg status=in-progress wave=W5 strip=W-7 depends=RO-5,RO-2 -->

- **Model.** `sonnet`
- **Repos.** tower, then backstage (pin bump).
- **Depends on.** To build: RO-5a live, and RO-2 for the fleet panel. To check live: RO-10 and RO-5b.
- **Build.**
    - The release record row and the deployment stage detail show total, progressing, and waiting-on-approval times (status controls). Values come from glidepath-api only.
    - The Ops Wall gets a fleet p50 and p95 of `rollout_duration_seconds` by `status`, read through Tower's existing Prometheus path.
    - Empty states: "not recorded" for releases from before 1.11.
- **Done when.**
    - Jest and `yarn tsc` from a clean cache pass.
    - In the local Backstage harness and then on hangar-prod's Backstage, a real hangar-prod release shows its three durations in the release record and in the deployment stage detail, matching the glidepath-api response. Take screenshots.
    - Negative test: a pre-1.11 release shows "not recorded", not "0s".
- **Rollout.** Tower tag, then the backstage pin bump.
- **User steps.** Merge the backstage PR if the classifier refuses.
- **Evidence.**
  - [tower#228](https://github.com/jfillman/tower/pull/228) merged 2026-12-24: the timing chips and the Ops Wall panel, with tests. Not yet shown: the Backstage route they read through, and any live value (needs RO-10 and RO-5b).

### RO-7 · Deploy-duration SLO
<!-- pkg status=not-started wave=W5 strip=W-8 depends=RO-2,RO-10 -->

- **Model.** `sonnet`
- **Repos.** apron (Sloth or recording rules), hangar docs.
- **Depends on.** RO-2, and RO-10 on hangar-dev: 1.9.3 does not have this metric.
- **Build.** A recording rule and SLO on `rollout_progression_duration_seconds` (fleet-wide; the metric has no per-app label). The target is set by decision 8.5. Record the measured baseline first.
- **Done when.** The SLO renders and evaluates on hangar-dev, with its current value quoted. hangar-prod has no Prometheus (see RO-2's scope). Negative test: an alert test with a synthetic slow series fires.
- **Rollout.** Release chain steps 1 to 6.
- **User steps.** Set the target (8.5).

### RO-8 · Traffic routing design pass
<!-- pkg status=in-progress wave=W2-W5 strip=W-9 depends=RO-0 -->

- **Model.** `sonnet`. Research steps go to `haiku`.
- **Repos.** A design doc in hangar docs, or `airframe/docs/`.
- **Depends on.** RO-0 item 6 for the design. The spike waits for RO-10 on hangar-dev.
- **Build.** A design, plus a spike on hangar-dev with one scratch app, for weighted canaries through Gateway API using `argoproj-labs/rollouts-plugin-trafficrouter-gatewayapi` (latest v0.18.0, released 2026-11-18). It answers:
    - **Plugin loading.** `trafficRouterPlugins` in `argo-rollouts-config` downloads a binary at controller start. It needs a sha256 pin, a mirror Hangar controls, multi-arch builds, and a plan for egress at startup.
    - **Gateway support.** Whether `hangar-gateway`'s implementation honours weighted `backendRefs` on an HTTPRoute.
    - **Chart changes.** Canary and stable Services in `airframe-application`, and an opt-in `rollout.trafficRouting.gatewayAPI` that is off by default.
    - **Analysis.** Whether the Traefik-metric analysis queries still select the right series per Service.
    - **Tower.** Showing `status.canary.weights` in place of the derived weight.
    - **Abort.** How 1.11's abort traffic-shift fix (#4900) behaves, and whether #5238 (canary weights cleared on a switch to blueGreen) matters.
- **Done when.** The plugin's compatibility with the version RO-10 installs is confirmed (its release notes or a spike run; v0.18.0 does not state it). The spike shows a measured traffic split, not a pod ratio. At `setWeight: 10` with replicas 2, about 10% of 1,000 requests reach the canary; quote the counts. Negative test: abort returns 100% to stable before scale-down. The doc ends with a recommendation for decision 8.4.
- **Rollout.** None (the spike is removed afterwards).
- **User steps.** Decision 8.4.
- **Evidence.**
  - The design is written: [gateway-api-traffic-routing.md](../../docs/rollouts/gateway-api-traffic-routing.md), 2026-12-24. The spike has not run.

### RO-9 · Traffic routing build
<!-- pkg status=not-started wave=W6 strip=W-10 depends=RO-8,RO-10 -->

- **Model.** `sonnet`
- **Repos.** airframe (chart, XRD or composition fields, docs), apron (plugin config), tower.
- **Depends on.** RO-8 and decision 8.4 = adopt; RO-10 live.
- **Build.** What RO-8 decides, opt-in per app, with boarding-api first.
- **Done when.** RO-8's split test passes on boarding-api in dev, then in prod. Tower shows the real weights. Apps that have not opted in render unchanged (empty render diff).
- **Rollout.** Airframe release, apron render, release chain.
- **User steps.** Merge the gitops-hangar-prod PR; turn it on for each prod app.

### RO-10 · 1.11 or later, once #5316 is fixed
<!-- pkg status=blocked wave=W4 depends=RO-4 -->

- **Model.** `sonnet`
- **Repos.** apron, gitops-hangar-dev, gitops-hangar-prod.
- **Depends on.** RO-4, the counting script in apron (`tests/rollouts-facts/stress.py`, with a workflow that runs only by hand), and an upstream release that contains a fix for [argo-rollouts#5316](https://github.com/argoproj/argo-rollouts/issues/5316).
- **Build.**
    - Vendor that release the way RO-3 did. Compare its CRDs and roles with 1.9.3's, and re-run RO-0 item 1 (the breaking-change greps).
    - Run the counting script with notifications on: 12,000 scalings and pod replacements on the new version, and 12,000 on 1.11.0 as the control. Even at 8 in 12,000, 1.11.0's lowest count, an unfixed version would show none only about 1 time in 3,000. Releases are not counted: the first count found one stuck in 12,000 on 1.11.0, too few for a clean result to mean anything.
    - Allow the version in `apron check`, run `rollouts-facts` on it, then hangar-dev, then hangar-prod. Keep v1.9.3 vendored until the new version has passed on both clusters: it is the way back.
- **Done when.**
    - No Rollout got stuck on the new version. That means a rate below about 1 in 4,000 (95%) for the hangs the count can see (section 4 names the one it can't), not zero. Negative test: the control on 1.11.0 still finds the hang.
    - `rollouts-facts` passes on the new version, with 1.9.3 as the baseline.
    - RO-3's live checks pass on hangar-dev and RO-4's on hangar-prod.
    - `kubectl explain rollout.status.duration` shows the field, and `completionStatus` is right for a success and for an abort.
    - `rollbackWindow` skips the steps on a revert, `fact-degraded` does not repeat for one failure, and the controller log shows no ReplicaSet write conflicts (#5276).
- **Rollout.** Release chain steps 1 to 6.
- **User steps.** Agree to start it, then merge both gitops PRs.

### Later in this series

- Use `.context` (#5132) to carry the cluster name in the fact template in place of the `@@CLUSTER_NAME@@` substitution. The value is low; do it only if the render substitution causes trouble.
- Move the analysis Prometheus address to Thanos Query with basic auth (1.11) if analysis ever needs cross-cluster data.

## 7. Sequencing {#sequencing}

```mermaid
flowchart LR
  subgraph W0[W0 Survey]
    RO0[RO-0 survey]
  end
  subgraph W1[W1 Metrics and duration fields]
    RO2[RO-2 metrics]
    RO5a[RO-5a relay + API accept duration]
  end
  subgraph W2[W2 Dev upgrade]
    RO3[RO-3 per-cluster version + 1.9.3 on dev]
    RO8[RO-8 traffic routing design]
  end
  subgraph W3[W3 Prod upgrade]
    RO4[RO-4 1.9.3 on prod]
  end
  subgraph W4[W4 1.11, blocked upstream]
    RO10[RO-10 fixed 1.11 or later]
  end
  subgraph W5[W5 What needs 1.11]
    RO5b[RO-5b fact template]
    RO6[RO-6 Tower timing]
    RO7[RO-7 SLO]
    RO8b[RO-8 spike]
  end
  subgraph W6[W6 Traffic routing]
    RO9[RO-9 build]
  end
  RO0 --> RO2
  RO0 --> RO3
  RO0 --> RO8
  RO3 --> RO4
  RO4 --> RO10
  RO10 --> RO5b
  RO5a --> RO5b
  RO5b --> RO6
  RO10 --> RO7
  RO2 --> RO7
  RO10 --> RO8b
  RO8 --> RO8b
  RO8b -->|decision 8.4| RO9
```

| Wave | Packages | Starts when | Gate at the end |
|---|---|---|---|
| W0 Survey | RO-0 | Now | Survey report with no blocking finding |
| W1 Metrics and duration fields | RO-2, RO-5a in parallel (RO-1 dropped) | W0 done | Metrics scraped on hangar-dev (hangar-prod has no observability stack); glidepath-api accepts and serves duration fields (null) |
| W2 Dev upgrade | RO-3; RO-8's design in parallel | W1 gate passed; decisions 8.1 and 8.2 | `rollouts-facts` passes, and hangar-dev runs 1.9.3 at a pinned digest with one release each of gate-api and parachute |
| W3 Prod upgrade | RO-4 | W2 gate passed | hangar-prod runs 1.9.3; one real release's facts and the next heartbeat arrive |
| W4 1.11 | RO-10 | Upstream releases a fix for #5316, and the owner agrees | The count finds no stuck Rollout; both clusters run that version |
| W5 What needs 1.11 | RO-5b, RO-6 (its code is built earlier), RO-7, RO-8's spike | W4 gate passed | A hangar-prod release record shows its three durations in Tower; RO-8's recommendation is written |
| W6 Traffic routing | RO-9 | Decision 8.4 = adopt | A measured 10% split on boarding-api in prod |

The managing agent may run W1's two packages as parallel subagents. RO-5a touches only Glidepath and is safe ahead of any controller change.

## 8. Decisions for the owner {#decisions}

1. **Which version (answered: 1.9.3 on both clusters, A-76 a, 2026-12-24).** 1.11 waits for an upstream fix to #5316, as RO-10. This replaces A-67 a (2026-12-23), which went straight to 1.11.0. The cost: rollout durations, the SLO and the traffic routing spike wait for a date upstream sets.
2. **Per-cluster Rollouts version in apron (RO-3).** Recommended: yes. It turns every later upgrade into dev first, then prod, with one value.
3. **Pin the controller by digest (RO-3).** Recommended: yes, as is already done for Clearance images.
4. **Adopt Gateway API traffic routing (RO-9).** Decided after RO-8's spike. The open costs are a downloaded plugin binary in the controller, and Services and an HTTPRoute shape that change for opted-in apps.
5. **Deploy-duration SLO target (RO-7).** Set after the baseline is measured, on hangar-dev, once RO-10 is live there.
6. **Upstream reports.** Any regression found goes to argoproj as an issue filed by the owner. Agents draft it and never post it.

## 9. Outstanding suggestions and decisions {#outstanding-suggestions-and-decisions}

| Id | Section | Change | Reason | State |
| --- | --- | --- | --- | --- |
| S-1 | Whole spec; RO-1, RO-3, RO-4; decision 8.1 | Skip 1.10.2 as a lab stop and run no RC trial: go 1.9.1 → 1.11.0 directly, hangar-dev first, then hangar-prod after a soak. RO-1 is dropped; RO-3 becomes per-cluster version and 1.11.0 on hangar-dev; RO-4 becomes 1.11.0 on hangar-prod. | rc1 and GA are the same code plus five cherry-picks; every lab upgrade costs scarce lab time; the CRD change is additive. | accepted with the spec, 2026-12-23 (A-67 a) |
| S-2 | Whole spec; RO-3 to RO-8, new RO-10; decision 8.1 | Go to 1.9.3 on both clusters. 1.11 becomes RO-10, blocked until #5316 is fixed upstream, and what needs 1.11 follows it. | 1.10.2 and 1.11.0 can leave a Rollout with notifications stuck; 1.9.3 does not have the check that causes it. | version accepted by James, 2026-12-24 (A-76 a) |
