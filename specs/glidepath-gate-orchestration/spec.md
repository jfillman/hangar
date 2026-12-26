---
title: Glidepath Gate Orchestration Build Specification
program: Hangar · Glidepath release gates
board: https://claude.ai/artifact/T2UG8MVL7uTmv6hX939R33
updated: 2026-12-25
---

Status: approved by James, 2026-12-14 20:49 PDT (A-40 a, Hangar Architect Board). Q1 answered: the platform App posts the gate check runs. Q2 answered with S-2, accepted by James 2026-12-14 21:35 PDT (A-44 a) and applied to GO-1 and GO-3. Run by the Hardening manager from its Strip Board (from 2026-12-14).

Today every pull request to a gitops repository's `main` starts eleven gate PipelineRuns at once, even a pull request
that changes nothing deployable. This spec replaces that fan-out with one orchestrated run per pull request. The run
classifies the change once, marks the gates that do not apply without starting a pod for them, runs only the gates
that apply, and runs the Clearance gate after the others have finished. It is written for the Glidepath maintainers
and for James, who chose this direction on 2026-12-14 (A-39, option a, Hangar Architect Board).

## How to use this spec {#how-to-use}

- **James** approves the spec, applies repository rulesets, and approves any change to a gitops repository or a live
  cluster.
- **The managing session** turns approved packages into tasks, one pull request each, and tracks them on its Strip
  Board.
- **A worker session** takes one card. Its brief is that card plus the cross-cutting rules. It does not read the
  rest of the spec.

Each card has the fields Repos, Depends on, Build, Done when, Rollout, User steps and Evidence, in that order. Status
lives only in the `<!-- pkg ... -->` line under the heading.

Id prefixes:

- `GO`: gate orchestration, the build.
- `GV`: verification on the lab.

Paths below are relative to the `glidepath` repository unless they name another one. "The catalog" is
`charts/glidepath-catalog/`, "the gitops templates" is `charts/glidepath-app/files/onboarding-templates/gitops-repo/`.

## Context and product boundaries {#context-and-product-boundaries}

Glidepath is Hangar's CI/CD engine. Its release gates run as Tekton PipelineRuns that Pipelines-as-Code (PaC) starts
from `.tekton/` files in each app's gitops repository. Each gate is one GitHub check run, and the guardrail ruleset
(`hack/apply-guardrail-ruleset.sh`) makes the required ones block a merge to `main`.

Three problems seen on the lab on 2026-12-14 led to this spec:

1. **Slow pull requests that change nothing.** Release Record and onboarding-resync pull requests wait several minutes
   for ten gates to report n/a, and each gate starts its own pod.
2. **The lab gets overloaded.** Four such pull requests and four probe pull requests, about 40 runs, pushed hangar-dev's
   etcd from under 10 to about 700 slow requests per ten minutes. trust-manager, cilium-operator, the Clearance Argo CD
   agent and the Prometheus operator then lost their leases and crash-looped for about 40 minutes.
3. **Image bumps land at tier 2.** clearance-gate's `wait-checks` step waits for the other gates. Under the PaC
   concurrency limit those gates are queued behind clearance-gate itself, so it registers the change with
   `ci=pending`, and Clearance raises it to tier 2. A retest does not lower it (glidepath#335).

This spec changes Glidepath only: the catalog, glidepath-api, the broker, the onboarding templates and the ruleset
script. Apron gets one new setting. The gate Pipelines keep their logic. The change kinds, the release-guardrails
matrix and the gate ledger keep their meaning. Promotion and Tower read the same ledger entries as today.

**Boundary check.** Hangar keeps using Clearance only through its published `/v1/clearances` API, as clearance-gate
does today. Nothing here depends on anything Clearance does not publish. The re-registration behaviour in glidepath#335
is a question for Clearance, but this spec does not need an answer to it: it removes the cause by running clearance-gate last.

## Current state {#current-state}

Built, read at glidepath `main` on 2026-12-14:

- **The gates.** Eleven PR gates, each its own `.tekton` PipelineRun with the same trigger (every PR to `main`, CG-8):
  - sast, image-scan, provenance, sbom, values, itsm, api-compat, qa, policy-validation, clearance-gate, agent-gates.
  - Check names are `Glidepath / <gate>-`.
  - Required by default: sast, image-scan, provenance, sbom, values, itsm, policy-validation and agent-gates.
  - Advisory: api-compat, qa and clearance-gate.
  - `image-promotion-` becomes required when promotion is on. It has no `.tekton` file.
  - The required checks are bound to the PaC App's integration id.
- **n/a today.** Each gate's first Task runs the `classify-change` StepAction (`templates/stepactions/classify-change.yaml`).
  - The StepAction asks glidepath-api for the head's classification and evaluates the matrix in the `release-guardrails`
    ConfigMap.
  - A gate that does not apply runs only its `not-applicable` task, so its check run is green.
  - glidepath-api still records n/a only if its own stored classification and the matrix agree
    (`POST /v1/apps/{app}/pipelineruns/{name}/gate-verdict`, openapi.yaml around line 700).
- **Verdict trust.** The verdict endpoint accepts a call only from a `comment-pr` finally TaskRun of the named run.
  - It takes the PR, sha and repo from the PaC labels and annotations on the PipelineRun.
  - It takes the gate name from the comment-pr TaskRun's `gate-name` param.
- **Ordering.** Tekton has no `runAfter` across PipelineRuns.
  - clearance-gate approximates "after the others" with `wait-checks`: interval 15 s, timeout 1200 s, stall window
    120 s, capped by the run's tasks timeout less a 360 s reserve.
  - It gives up as `stalled` when every open check stays queued for the stall window, which is exactly the
    concurrency-limit case.
- **Concurrency.** `pipelinesAsCode.concurrencyLimit` renders `concurrency_limit` on each Repository CR. Apron's dev
  profile sets it to 3. docs/admin/pipeline-performance.md records the 2026-11-15/16 overloads that led to it.
- **Check runs Glidepath posts itself.**
  - promote.yaml posts and patches `image-promotion-`.
  - comment-pr-check-result posts a neutral "n/a: not a release PR" for it.
  - Both use the broker's `/promoter-token` (platform App, `checks: write`, one gitops repository).
- **App repositories** run two to four PR checks. They do not have this fan-out and are out of scope.

## Target architecture {#target-architecture}

One PaC PipelineRun per pull request, `gates-`, runs the catalog Pipeline `gate-orchestrator`:

1. **Classify once.** One `classify-change` run for the head. Its result is the plan: for each gate in the matrix,
   `run`, `advisory` or `n/a`.
2. **Post every check at once.** As the platform App:
   - each `n/a` gate gets a completed check run, conclusion `neutral`, title "n/a: <change kind>", named exactly as
     today (`Glidepath / <gate>-`);
   - each gate that will run gets a `queued` check run.

   The n/a verdicts are recorded in glidepath-api's ledger in the same step. No pod starts for an n/a gate.
3. **Run the applicable gates.** Each runs as a child PipelineRun of the existing gate Pipeline, with an
   ownerReference to the `gates-` run. At most `gates.parallelism` children run at once (default 3). As each one
   starts and ends, the orchestrator patches its check run (`in_progress`, then `completed` with the gate's
   conclusion). The children's own `comment-pr` finally tasks post their PR comments and verdicts as they do today.
4. **clearance-gate last.** It starts only after every other applicable gate has finished, so it always registers with
   CI complete. Its `wait-checks` step stays, as a no-op safety net.
5. **Supersede.** A new push cancels the older head's `gates-` run and its children, and their check runs are marked
   `cancelled`. Re-running `gates-` on the same head skips a gate when its newest ledger entry for that head is
   `success` and the platform App's newest earlier check run of that name is green too (the one this run has just
   posted does not count), so a retest re-runs only what failed.
   A run that was cancelled or is still open records nothing in the ledger, which is why the check run counts as well.
   Without a ledger to read (no answer from glidepath-api, or a pull request without a release record), every gate
   that applies runs again.

The required checks keep their names. The ruleset binds them to the platform App's integration id instead of the PaC
App's. A cluster chooses `gates.mode: fanout` (today's behaviour, the default) or `orchestrated`, and moves to
`orchestrated` through its normal onboarding resync.

## Gap analysis {#gap-analysis}

| Missing | Closed by |
| --- | --- |
| glidepath-api accepts gate verdicts only from PaC-started runs | GO-1 |
| A token purpose for posting gate check runs | GO-2 |
| The orchestrator Pipeline: classify once, post checks, run children, clearance-gate last | GO-3 |
| A gitops template, the `gates.mode` value and the resync that switches a repository | GO-4 |
| The ruleset binds required checks to the platform App and refuses a mode that main cannot report | GO-5 |
| Apron setting per cluster | GO-6 |
| Live proof on the lab | GV-1 |

## Work packages, GO-series: gate orchestration {#work-packages-go}

Build the orchestrated mode next to the fan-out mode, then switch the lab to it.

### GO-1 · Gate verdicts from orchestrated child runs
<!-- pkg status=done wave=G1 -->

- **Repos.** `glidepath` (api/).
- **Depends on.** Q1 and Q2 answered.
- **Build.** Extend `recordGateVerdict` so a verdict can come from a child PipelineRun of a `gates-` run.
  - Add `POST /v1/apps/{app}/pipelineruns/{name}/children`, where `{name}` is the `gates-` run. Its `run-gates` pod
    calls it for each child, with the child's name, uid and gate name, before the child can report. The call is held
    to the same rules as today's verdict call (`hangar/specs/plans/w8-gate-verdict-record-service.md`, section 3): a
    projected token with its own audience, the `pod-name` and `pod-uid` claims, and that pod's labels naming the
    `run-gates` task of that `gates-` run, which PaC started (PaC's labels on it). The gate name must be in the matrix.
  - A child's verdict is accepted only if the child's name and uid were registered. The gate name comes from the
    registration; PR, sha and repo come from the PaC labels on the registered parent. Nothing is taken from labels or
    params on the child. Its controlling ownerReference must still name that parent, as a consistency check, never as
    the proof (S-2).
  - The existing rules stay: a call only from the child's `comment-pr` finally TaskRun, the token audience, and the
    once-per-run and superseded checks.
  - Add `POST /v1/apps/{app}/pipelineruns/{name}/gate-plan`. Only the `gates-` run's own plan step may call it. It
    records n/a for each listed gate under the same rule as today (stored classification and matrix agree, else
    `failure`). Its answer carries `headVerdicts`, every gate's newest ledger entry for the head (A-47 a, approved by
    James 2026-12-15; added in glidepath-api 0.19.0).
  - Update openapi.yaml and docs/admin/api.md in the same pull request.
- **Done when.**
  - `go test ./...` in api/ passes. New tests show:
    - a registered child of a PaC-started `gates-` run records a verdict;
    - a child with a correct ownerReference that was never registered is refused;
    - a registered name recreated with another uid is refused;
    - a registration from any pod other than that run's `run-gates` pod is refused;
    - a PipelineRun with copied labels and no such owner is refused;
    - a child whose owner was not started by PaC is refused;
    - an n/a claim that does not match the stored classification is recorded as `failure`.
  - The OpenAPI document validates in api-ci.
- **Rollout.** glidepath-api image release. It does nothing until GO-3 is used.
- **User steps.** Approve the API change (it is a public contract).
- **Evidence.**
  - glidepath#352 merged (https://github.com/jfillman/glidepath/pull/352); live on hangar-dev 2026-12-15 11:01 PDT. First real use comes with GO-4.

### GO-2 · Broker token purpose for gate check runs
<!-- pkg status=done wave=G1 -->

- **Repos.** `glidepath` (broker/).
- **Depends on.** Q1.
- **Build.** Add the purpose `gate-checks` to the broker's promoter-token endpoint.
  - It returns a platform App installation token with `checks: write` and `pull_requests: read` only.
  - The token is scoped to the one gitops repository the calling run belongs to.
  - Only the `gate-orchestrator` ServiceAccount may request it.
- **Done when.**
  - Broker tests show the scope and the permission set, and show that any other ServiceAccount is refused.
  - docs/admin/registries.md lists the purpose.
- **Rollout.** Broker image release.
- **Evidence.**
  - glidepath#351 merged (https://github.com/jfillman/glidepath/pull/351); live on hangar-dev 2026-12-15 11:01 PDT. First real use comes with GO-4.

### GO-3 · The gate-orchestrator Pipeline
<!-- pkg status=done wave=G2 depends=GO-1,GO-2 -->

- **Repos.** `glidepath` (catalog).
- **Depends on.** GO-1, GO-2.
- **Build.** A catalog Pipeline `gate-orchestrator`, with Tasks for the steps in [Target architecture](#target-architecture):
  - `plan`: classify-change once, post all check runs, call `gate-plan`. On every head whose change kind is not
    `image-release`, also post a completed neutral `Glidepath / image-promotion-` check ("n/a: not a release PR"), as
    comment-pr-check-result does in fanout mode (S-1).
  - `run-gates`: create the child PipelineRuns with ownerReferences, cap them at `gates.parallelism`, start
    clearance-gate last, and patch the check runs.
  - `finally`: mark any check still open as `cancelled` or `failure`, with a reason.

  Further rules:
  - It runs as a new ServiceAccount, `gate-orchestrator`. Its Role allows only creating, getting, listing, watching and
    patching PipelineRuns, and getting and creating `classifications`, in its own namespace. `run-gates` creates each child Pending, registers it (GO-1), then
    starts it.
  - A ValidatingAdmissionPolicy `cicd-gate-children`, beside `cicd-run-shape` and in the same chart values family,
    Deny from the start, for PipelineRuns created by `gate-orchestrator`: pipelineRef is the cluster resolver for a
    catalog gate Pipeline; exactly one controlling ownerReference, to a `gates-` PipelineRun in the same namespace;
    `taskRunTemplate.serviceAccountName` is `pipeline-runner`; no `glidepath.io/` annotations and no
    `pipelinesascode.tekton.dev/` labels or annotations (S-2 b).
    RBAC cannot limit which runs the Role's `patch` reaches, so the same policy also judges updates by
    `gate-orchestrator`: only on a run whose controlling owner is a `gates-` run, and only `spec.status`, cleared from
    Pending or set to a cancel value. Any other change is refused.
  - A second policy refuses `pipelinesascode.tekton.dev/` labels and annotations on a PipelineRun created or changed
    by anyone but the PaC controller (and the Tekton controller on update). This closes a gap that exists today:
    `pipeline-trigger`, which the cdevents broker can impersonate, may create PipelineRuns that no policy checks
    (S-2 c). It does not depend on the rest of GO-3 and may ship first.
  - A gate that fails starting or resolving gets a failed check run. It never stays queued forever.
  - The existing gate Pipelines are reused unchanged. Each child still asks glidepath-api for the stored classification
    instead of taking the plan's result on trust.
- **Done when.**
  - Catalog CI (`helm unittest` and the shell suites) passes, with new cases for:
    - a no-op PR: every check is neutral or n/a and no child run is created;
    - an image release: every applicable gate runs, and clearance-gate starts after the last other child has ended;
    - a child that fails;
    - a superseded head;
    - a retest that skips gates already green;
    - a no-op PR with promotion on: `image-promotion-` reports neutral and the PR is mergeable (S-1);
    - the policies (S-2): a PipelineRun created as `gate-orchestrator` naming a non-gate Pipeline, or with no owner,
      is refused; a patch by `gate-orchestrator` to a run that is not a gate child, or to anything but
      `spec.status`, is refused; a PipelineRun created as `pipeline-trigger` with a `pipelinesascode.tekton.dev/` label is refused;
      PaC's own runs are still admitted.
  - docs/admin/release-guardrails.md gains an "Orchestrated mode" section.
- **Rollout.** Catalog release. Nothing uses it until GO-4.
- **Evidence.**
  - The second policy (S-2 c): glidepath#355 merged (https://github.com/jfillman/glidepath/pull/355); `cicd-pac-metadata` is live on hangar-dev with Deny since 2026-12-15 12:16 PDT. One app PR run started and completed under it, and on gitops-flight-api#69 seven gate runs went from queued to started to completed behind the concurrency limit, with no refusal in the PaC or Tekton logs. A refused create as `pipeline-trigger` is shown by the tests, not tried live.
  - The Pipeline: glidepath#356 merged (https://github.com/jfillman/glidepath/pull/356), with glidepath#359 (https://github.com/jfillman/glidepath/pull/359) to let it sync; live on hangar-dev 2026-12-15 15:01 PDT. Nothing uses it yet.
  - Follow-ups merged: glidepath#360 (https://github.com/jfillman/glidepath/pull/360), where a retest skips on Glidepath's own ledger, and glidepath#361 (https://github.com/jfillman/glidepath/pull/361), without which the Pipeline cannot create a child in a pod. Not yet run on a cluster: no repository uses orchestrated mode until GV-1.

### GO-4 · Gitops template, gates.mode, and the resync
<!-- pkg status=done wave=G2 depends=GO-3 -->

- **Repos.** `glidepath` (charts/glidepath-app).
- **Depends on.** GO-3.
- **Build.**
  - A gitops template `pull-request-gates.yaml`, generateName `gates-`, with the same CG-8 trigger.
  - A value `gates.mode` (`fanout` default, `orchestrated`). In orchestrated mode, onboarding and onboarding-resync
    write `pull-request-gates.yaml` and remove the eleven per-gate PR templates. Fanout mode is unchanged.
  - The Repository CR's `concurrency_limit` stays as it is. It now counts `gates-` runs.
  - The resync pull request is itself gated by the templates already on `main`, so it can always merge. This is the
    lesson of the 2026-12-14 CG-8 resync.
- **Done when.**
  - Chart tests show both modes render the right file set.
  - The resync of a repository from fanout to orchestrated produces exactly one PR that adds one file and deletes eleven.
- **Rollout.** Chart release. A cluster changes mode only through GO-6.
- **Evidence.**
  - glidepath#364 merged 2026-12-15 (https://github.com/jfillman/glidepath/pull/364) and live on hangar-dev in fanout mode. glidepath#367 (https://github.com/jfillman/glidepath/pull/367) makes the release PR name the right retest command for the mode. The resync of a real repository to orchestrated mode is part of GV-1.

### GO-5 · Ruleset for orchestrated mode, with a guard
<!-- pkg status=done wave=G2 depends=GO-4 -->

- **Repos.** `glidepath` (hack/apply-guardrail-ruleset.sh).
- **Depends on.** GO-4.
- **Build.**
  - In orchestrated mode, bind every required `Glidepath / <gate>-` check to the platform App's integration id.
  - Before applying, read the repository's `main` `.tekton/`. If those files cannot report the checks the ruleset
    would require, refuse and say why. That covers a fanout file set on an orchestrated ruleset, the reverse, and a
    pre-CG-8 trigger.
- **Done when.**
  - The script's tests cover both modes and each refusal.
  - A dry run against a lab gitops repository prints the planned ruleset without applying it.
- **Rollout.** Script change. Applying it is a user step.
- **User steps.** James runs the script per repository after its resync PR has merged (GV-1).
- **Evidence.**
  - glidepath#366 merged 2026-12-15 (https://github.com/jfillman/glidepath/pull/366). The dry run against gitops-flight-api printed the planned ruleset and applied nothing. No repository has the orchestrated ruleset yet.

### GO-6 · Apron: gate mode per cluster
<!-- pkg status=done wave=G3 depends=GO-4 -->

- **Repos.** `apron`.
- **Depends on.** GO-4 released and pinned in Apron.
- **Build.**
  - `cluster.yaml` gains `glidepath.gateMode` (`fanout` default) and `glidepath.gateParallelism` (default 3), passed
    through to the Glidepath values.
  - The dev profile sets `orchestrated`.
  - Document both settings in Apron's cluster reference.
- **Done when.** `bash tests/run.sh` passes, with a case that renders each mode.
- **Rollout.** Apron PR, then a render PR per cluster.
- **User steps.** James approves the gitops render PRs.
- **Evidence.**
  - apron#405 merged 2026-12-15 (https://github.com/jfillman/apron/pull/405): both settings exist, are checked and are documented.
  - apron#426 merged 2026-12-23 (https://github.com/jfillman/apron/pull/426): the dev profile sets `orchestrated`; the hangar-dev render is unchanged, since that cluster already set it.

## Work packages, GV-series: verification {#work-packages-gv}

### GV-1 · Orchestrated gates on the lab
<!-- pkg status=in-progress wave=G3 depends=GO-5,GO-6 -->

- **Repos.** None; live checks on hangar-dev and the lab gitops repositories.
- **Depends on.** GO-5, GO-6 rendered on hangar-dev, and glidepath#361 live there (without it the orchestrator cannot
  create a gate run).
- **Build.** Switch one app's gitops repository first (resync, merge, ruleset), then the rest one at a time. Never open
  several test pull requests at once on the lab.
- **Done when.**
  - **A no-op PR.** A README-only PR to one switched repository starts exactly one PaC PipelineRun and no gate child
    runs. With promotion on, every required check, `image-promotion-` included, reports and the PR is mergeable
    within 3 minutes (S-1).
  - **An image bump.** An image-bump release PR registers with Clearance at tier 1 and clears by policy. Its PR
    comment shows `ci` was `pass`, and clearance-gate's child started after the last other gate ended.
  - **Load.** A burst of four Release Record PRs (one per app) adds at most 50 etcd "took too long" lines per ten
    minutes over the quiet baseline measured just before it, and no controller restarts (S-3).
  - **Retest.** A retest after one failed gate re-runs only that gate and clearance-gate, which always re-evaluates
    (S-3).
- **User steps.** Merge the resync PRs and run the ruleset script (GO-5), repository by repository.
- **Evidence.**
  - gitops-flight-api switched first. Release 1 cleared at tier 3 with two approvers; release 2
    (gitops-flight-api#80) cleared at tier 1 by policy with all 10 gates orchestrated (2026-12-19, Hardening manager).
  - Retest shown on two releases of the portal, 2026-12-25 (gitops-backstage#379 and #382): one gate, itsm, had failed on
    its own, and clearance-gate reported a failure because of it. The retest ran only itsm and, as on every gate run,
    clearance-gate, and Clearance then cleared both releases. On #379 the gates ran in order with
    clearance-gate last. On #382 the retest's `gates-` run took 2 min 38 s, against 9 min 13 s for the full run.
  - Switched since: atc, backstage and baggage-api.
  - Not yet shown: the load burst, and the switch of the other apps that run on hangar-dev (boarding-api, checkin-api,
    gate-api, parachute, infra-skyport-auth,
    infra-skyport-broker). App gitops repositories with no tenant on hangar-dev are outside this package
    (scope ruled 2026-12-23 19:33 PDT, Hangar Architect Board M-136).

## Sequencing {#sequencing}

The verdict API and the token come first, because the orchestrator cannot be tested without them. The template and
the ruleset follow it, because a repository must never require checks its `main` cannot report. The lab switches one
repository at a time.

| Wave | Packages | Starts when | Gate at the end |
| --- | --- | --- | --- |
| G1 | GO-1, GO-2 | James approves this spec and answers Q1 and Q2 | glidepath-api and broker releases carry both; CI green |
| G2 | GO-3, GO-4, GO-5 | G1 released | Catalog and chart releases carry orchestrated mode; the ruleset dry run passes on a lab repository |
| G3 | GO-6, GV-1 | G2 pinned in Apron | Every GV-1 check passes on hangar-dev |

**Parallel tracks.** GO-1 and GO-2 run side by side. GO-5 can be written while GO-4 is in review.

**Critical path.** GO-1, then GO-3, GO-4, GO-6, GV-1.

## Cross-cutting rules {#cross-cutting-rules}

- One package, one pull request, branched from `main`. Commits are signed off (DCO), and CI must be green before
  reporting.
- Fanout mode stays the default and keeps working unchanged until James decides to retire it.
- No check name changes. Tower, promotion and the ledger readers must not need a change.
- Every new trust path (verdicts, tokens, check runs) gets a test for the refusal case, not only the happy path.
- `glidepath` is public: no account ids, installation ids or real hostnames in code, docs or PR text. The App ids
  come from values.
- Times a person reads are written in PDT.

## Open questions and risks {#open-questions-and-risks}

| Question or risk | Whose answer | State |
| --- | --- | --- |
| Q1. Which App posts the gate check runs? Recommended: the platform App, with the ruleset bound to its id (as already done for Clearance's checks). The alternative is to keep PaC's App by having PaC start the children, which PaC cannot do for runs it did not start from `.tekton`. | James | Answered 2026-12-14 (A-40 a): the platform App |
| Q2. Is trusting a child run through its PaC-started owner strong enough for verdicts? Ask for a review against the pipeline-trust specs (`hangar/specs/plans/pipeline-trust-t4-split-runner.md`, `w8-gate-verdict-record-service.md`) before GO-1 starts. | Architect, then James | Architect answered 2026-12-14: not as written. An ownerReference is set by whoever creates the object and Kubernetes does not authenticate it. Fixed by S-2, accepted by James 2026-12-14 (A-44 a) |
| Q3. Tekton Pipelines-in-Pipelines (TEP-0056) would replace child-run creation with a built-in, in line with "adopt leading technology". Its maturity in the Tekton version the lab runs is unknown. Find out from the Tekton release notes for the pinned version before GO-3 starts. | Architect | Answered by the architect, 2026-12-14: no Pipelines-in-Pipelines for GO-3. `run-gates` creates each child PipelineRun itself (Pending), registers it, then starts it. In the pinned Tekton v1.15.0 the feature is alpha and needs `enable-api-fields=alpha` cluster-wide; matrix, child status and parent timeouts do not carry over; and Tekton starting the child would race the S-2 registration. Revisit when it is beta with those |
| Risk: a bug in the orchestrator blocks every PR in a switched repository. Mitigation: per-cluster mode, one repository at a time, and fanout as the fallback through a resync. | Architect | Open |
| Risk: per-gate `/retest <gate>-` stops working. Mitigation: re-running `gates-` skips gates already green, and the PR comment says so. | Architect | Open |

## Outstanding suggestions and decisions {#outstanding-suggestions-and-decisions}

| Id | Section | Change | Reason | State |
| --- | --- | --- | --- | --- |
| D-1 | Whole spec | One orchestrated run per PR (A-39 a) | The problems in the context section | Decided by James, 2026-12-14 |
| S-1 | GO-3 Build and Done when; GV-1 Done when | GO-3's plan step posts a completed neutral `Glidepath / image-promotion-` check ("n/a: not a release PR") on every head whose change kind is not image-release, as comment-pr-check-result does in fanout mode. GO-3 Done when gains: on a no-op PR with promotion on, `image-promotion-` reports neutral and the PR is mergeable. GV-1's no-op check runs with promotion on. | In orchestrated mode a no-op PR starts no gate run, so nothing posts the image-promotion n/a, and that required check would block the PR. | Accepted by James, 2026-12-14 (A-41 a); applied to GO-3 and GV-1 |
| D-2 | Open questions, Q1 | The platform App posts gate check runs; the ruleset binds to its id | PaC cannot start the child runs | Decided by James, 2026-12-14 (A-40 a) |
| S-2 | GO-1 Build and Done when; GO-3 Build and Done when | (a) GO-1: a child's verdict is accepted only if the parent `gates-` run's `run-gates` pod registered that child first, through a new `POST /v1/apps/{app}/pipelineruns/{name}/children` (name and uid of the child, gate name). That call is held to the same rules as today's verdict call (w8 section 3): an audience-bound projected token, the pod-name and pod-uid claims, and the pod's labels naming `run-gates` of that `gates-` run. The verdict's gate name comes from the registration; PR, sha and repo come from the PaC labels on the parent. The ownerReference stays as a consistency check, never as the proof. New tests: a child with a correct ownerReference that was never registered is refused; a registered name recreated with another uid is refused. (b) GO-3: a ValidatingAdmissionPolicy `cicd-gate-children`, beside the existing `cicd-run-shape`, Deny from the start, for PipelineRuns created by `gate-orchestrator`: pipelineRef is the cluster resolver for a catalog gate Pipeline; exactly one controlling ownerReference, to a `gates-` PipelineRun in the same namespace; `taskRunTemplate.serviceAccountName` is `pipeline-runner`; no `glidepath.io/` annotations and no `pipelinesascode.tekton.dev/` labels. Done when gains a refused forged create. (c) GO-3: a second policy refuses `pipelinesascode.tekton.dev/` labels on a PipelineRun set by anyone but the PaC controller. This closes a gap that exists today: `pipeline-trigger`, which the cdevents broker can impersonate, may create PipelineRuns that no admission policy checks, and a run carrying PaC labels gets a verdict through today's comment-pr path. | Q2 review, 2026-12-14. Checked on hangar-dev: of the 10 accounts in an app's -cicd namespace only `pipeline-trigger` can create PipelineRuns there. The PipelineRun policies match the PaC controller (`cicd-run-*`), glidepath-api and Tower (`vpol-glidepath-api-*`, which already refuses PaC annotations) and the cloud deployer; none matches `pipeline-trigger`. | Accepted by James, 2026-12-14 (A-44 a); applied to GO-1 and GO-3 |
| S-3 | GV-1 Done when | Load: the burst adds at most 50 "took too long" lines per ten minutes over the quiet baseline measured just before it, in place of a flat 50. Retest: the failed gate re-runs together with clearance-gate. | The lab's quiet baseline was 53 lines per ten minutes on 2026-12-23, so the flat bar could not be met at rest. clearance-gate re-evaluates on every gate run by design. | Accepted by James, 2026-12-23 (A-68 a); applied to GV-1 |
| S-4 | GO-3 | Fewer short pods in the release run (7 pods for tasks of 0 to 6 s), and the release pull request opened only after the last tasks have ended. After ARGO-3 (Hangar Upkeep) and a new measurement. | The release run overlapped the gate run by 17 s, so both load the lab at once | Suggestion, 2026-12-25; not in this spec |
