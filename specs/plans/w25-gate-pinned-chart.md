# W-25: render each side of the clearance gate with its own pinned chart, and check the pin against the live Application

Written 2026-12-10. A design note only: no code, nothing applied, no gitops repo changed. It covers
[glidepath#322](https://github.com/jfillman/glidepath/issues/322) ("needs a design note before code") and the chart-parity check
that [glidepath#321](https://github.com/jfillman/glidepath/pull/321) added as a warning.

Read at: glidepath `origin/main` `708501c` (glidepath#323 merged). The Clearance agent's switch semantics were read from
Clearance's published `docs/gate.md` (the opt-in switch and `clearance.hangar.io/switched`). File references below
are glidepath paths unless stated otherwise.

**I-56:** this is the architect board's id for glidepath#322 itself, so this note already covers it.

## 0. Amendment, 2026-12-15: the base comes from Glidepath's own release record

This replaces option B3 in 3.2, option L3 in 3.3, `liveParity` in 3.4 and section 4, the Clearance endpoint in section 6, and
rollout steps 1, 3 and 4. The rest stands: the head pin (H2), two pins per environment, shared chart fetches, the
`plan.txt` version and the 1a-then-1b order. The sections below are left as written, for the reasoning.

**Why.** The diff a reviewer needs is "last released → proposed", and Glidepath can record that itself. The live read needed
a new public Clearance API, and it showed what renders now, which can include a change nobody cleared. Nothing in Clearance
changes for this design. (Option B4 assumed Clearance stores `gateChart`. It does not: the gate writes it only to its own
task's `inputs.json`.)

**Write.** For each environment the gate registers, the `joins` result also carries the head side's render inputs: the chart
coordinates with the resolved commit, the observability block and `serviceNamespacePattern`. `join-release` writes them to
the release record (`release-tracking-<chain-id>`) next to `clearanceId` and `clearanceTree`. No new identity or grant:
`release-record-writer` already patches that record.

**Read.** The base side uses the inputs of the newest record for the same app, cluster and environment whose state is
`healthy`. A record that is only `proposed` or `merged` is not a base: a clearance registered for it does not mean it
deployed. The inputs pass `valid_chart_source` before any fetch. Base value files come from `/work/base`, as today. The sweeper
already keeps the newest healthy records whatever their age, so retention needs no change.

**Fallback.** With no such record, or one written before this change, the base is B2 (Git). `pin_source` is
`release | git` for the base, and the check summary says which was used.

**What this does not cover**

- *A change cleared without a Glidepath release* (a hand-made gitops PR). The record is then older than what runs. The next
  diff normally shows that chart change a second time, which is the safe direction. The exception is a return to the recorded chart:
  the diff shows no chart change, although the running chart differs.
- *A switched Application whose stored sources lag Git* (problem B). The gate does not detect it. Deploys stay safe,
  because an uncleared tree is not rendered, and the cost is a second clearance at deploy. The fix is the agent's refresh
  of stored sources, on Clearance's side.

If the first case turns out to matter in practice, the smallest Clearance addition is an optional list of sources on the
change request and a read of the last cleared change for a target. That changes a public API, so it needs its own decision.

**Tests, in place of the live-base cases in section 5**

- The newest healthy record has an older chart: base renders with it, head with the new one, and an object the new chart
  adds appears in the diff as `create`.
- A newer record is `proposed` or `merged`: it is ignored.
- No record, or one without the new fields: `pin_source=git`, and the gate does not fail.
- A record with coordinates `valid_chart_source` refuses: nothing is fetched, base falls back to Git, and the summary says so.

**Rollout.** PR 1a and PR 1b as in section 7 (base is B2). Then PR 2 writes the inputs to the record, and PR 3 reads them. An
environment uses the new base after its first healthy release on PR 2.

## 1. The two problems

**A. One chart for both sides (glidepath#322).** The gate resolves one chart per environment and renders base and head
with it. When the chart pin changes, the objects the new chart adds or changes are in both trees. They never reach the
diff Clearance tiers.

**B. Parity is checked against the wrong thing.** The #321 check compares the gate's chart with the pin the Application
*template* would get: `identity.yaml` over the cluster's `defaultChart`, read from Git through the broker. It never looks
at the Application Argo CD actually renders. On 2026-12-10, on a prod cluster, Applications switched to the Clearance CMP
(`clearance.hangar.io/switched=sources`) still carried the plugin `sources` parameter written at switch time: chart
v0.3.173, observability on. Meanwhile `cluster-defaults.yaml` said v0.3.180, observability off. The ApplicationSet has
`ignoreApplicationDifferences` on `/spec/source(s)`, so it never rewrote the switched spec. The gate rendered v0.3.180 /
`observability: {}`. The CMP rendered v0.3.173 / the observability block. The tree digests differed, so the deploy asked
for a second clearance. That fails safe (nothing uncleared deployed), but the clearance the reviewers gave was for a tree
that never ran.

## 2. The current flow (glidepath `main`)

1. `charts/glidepath-catalog/templates/tasks/clearance-gate-fetch.yaml`, fetch step:
   - checks out head at `/work/repo` and base at `/work/base` (`fetch_repo`, depth 1);
   - reads `cicd.yaml` **at head only**: `/work/repo/cicd.yaml`, or failing that the app repo's `cicd.yaml` on its default branch;
   - **planning loop** (the `while IFS='|' read -r cluster env` loop over `/work/envs.txt`): resolves the chart as
     `deploy.environments[].chart` over `deploy.chart` over `DEFAULT_CHART_*`. It writes `cluster|env|chart_dir|register`
     to `/work/plan.txt`. If the result is not the baked default it fetches the chart once (`fetch_repo` or
     `oras pull`) and records the coordinates in `/work/chart-resolved/<cluster>__<env>.json`;
   - **after** planning: `policy_bundle_fetch` per registered cluster (`files/lib/policy-eval.sh`), which calls the broker;
   - **observability loop**: builds `<cluster>__<env>.yaml` and `<cluster>__<env>.inputs.json`. `chartParity` is
     `match | differs | unknown`, comparing `defaultChart + identity.charts[env]` (the "pin") with the plan's chart.
2. The broker, `glidepath/broker/cmd/token-review-interceptor/policybundle.go`: `handlePolicyBundle` reads the cluster
   repo tarball (`clusterDefaultsFromTarball`: `observability`, `defaultChart`) and, with an `app`, the tenants repo
   (`tenantIdentityFor` → `identityFromTarball`: per-env runtime and chart pin). Both come from **Git at the branch head**,
   not from the cluster.
3. `templates/tasks/render-manifests.yaml`, `render()`: renders `/work/repo` and `/work/base` with **the same `${chart}`**.
   It injects `serviceNamespacePattern` and the observability block only when `chart == default` (the copy baked into the
   validator image at `/opt/airframe/charts/airframe-application`).
4. `templates/tasks/clearance-gate.yaml`, register step: logs the render inputs and prints
   `WARNING: the Application pins a chart other than the one rendered here` when `chartParity == differs`. It never fails.

So today there are three chart declarations and none of them is checked against the deployed one:

| Source | Who writes it | What reads it |
|---|---|---|
| `cicd.yaml` `deploy.chart` / `environments[].chart` | app owner | the gate (what it renders); `glidepath-app` AppProject `sourceRepos` |
| `identity.yaml` `chart` over `cluster-defaults.yaml` `defaultChart` | Airframe composition / cluster repo | the target cluster's tenant-onboarding ApplicationSet (what Argo CD deploys) |
| the live Application (`spec.source(s)`, or the CMP `sources` parameter once switched) | ApplicationSet, then the Clearance agent | Argo CD / the Clearance CMP (what actually renders) |

Where a pin change comes from:

1. **`cicd.yaml` inside the PR's repository.** Base and head are both checked out, so the gate can see both values.
2. **`identity.yaml` or `defaultChart`.** These change in the tenants or cluster repo, never in the app's gitops PR. In a
   gitops PR, base pin equals head pin. The gap is that the base tree does not match what is deployed today.
3. **Frozen switched sources (problem B).** The live pin lags Git with no PR anywhere.

## 3. Options

### 3.1 Which source the head side's pin comes from

| Option | For | Against |
|---|---|---|
| H1 `cicd.yaml` (today) | already read; base/head both available in-PR | not what Argo CD renders; the #321 warning exists because of this |
| H2 `identity.yaml` over `defaultChart`, through the broker | this is what the ApplicationSet template reads, so the head tree matches the deploy once the Application has caught up with Git; already fetched (`policy_bundle_fetch`) | read from the tenants/cluster repo branch head, not pinned to a commit; needs the fetch step reordered (bundle before planning) |
| H3 the live Application | exact truth of today's render | it is *today's* render, not the post-merge one. With frozen sources it would clear v0.3.173, and the M-68 refresh would then ask again |

**Head = H2.** `cicd.yaml` becomes a declaration the gate *checks* against H2 (a warning when they disagree, the
reverse of #321). It remains the source only where the broker has no tenants repo for the cluster: the
control-plane cluster on its ConfigMap path, as today.

### 3.2 Which source the base side's pin comes from

| Option | For | Against |
|---|---|---|
| B1 the same as head (today) | no cost | glidepath#322 |
| B2 Git at base: `/work/base/cicd.yaml`, plus the broker's pin | cheap; covers source 1 | the broker's pin is not versioned with the PR, so for sources 2 and 3 base and head are still equal: a pin bump made outside the PR is never in a diff |
| B3 the **live** render inputs of the destination Application: chart, injected values **and the revision of the value files** it renders | the base tree is what the Application *renders now*, so the diff is "rendered → proposed": a bump done in the cluster repo, or a frozen switch, shows up in the diff and is tiered | needs a live read (3.3); unreadable means falling back to B2. The endpoint reports the rendered state, not the last *successfully synced* revision: with auto-sync off or after a failed sync the base can already contain an unapplied change, and the diff then omits it. The claim is "rendered state"; a last-applied revision field is a possible later extension, not part of this design. Holds only if base value files are read at the live values revision too (4.2), not always from `/work/base` |
| B4 the previous cleared record's inputs (Clearance stores `gateChart` per registration) | no cluster read | it is what was *cleared*, not what *runs*, so the frozen case is missed again; needs a Clearance record change |

**Base = B3 when the live inputs are readable, else B2**, and the PR says which was used.

### 3.3 How the gate reads the live Application (problem B)

Each target cluster runs its own Argo CD. The gate and the broker run on the control plane. Today the control plane has no
read into another cluster's `argocd` namespace. Facts flow the other way: Argo CD notifications push to
`glidepath-relay` (`glidepath/broker/cmd/glidepath-relay/argocd_facts.go`, `POST /argocd/<cluster>`, authenticated per
cluster).

| Option | RBAC / trust | Verdict |
|---|---|---|
| L1 kubeconfig per target cluster for the gate or broker, `get/list applications.argoproj.io` in `argocd` | new control-plane → prod credential; `list` exposes every tenant's Application, including `valuesObject` and the plugin parameters; it widens what a compromised control plane (or an evaluated chart's pod, if a mistake ever mounts it) can read in prod | **rejected**: not acceptable for an enterprise install; also against the push direction the platform already chose |
| L2 extend the notifications push: a trigger on Application spec change posts `{app, env, sources, plugin params}` to the relay; the broker serves the latest copy | no new credential | notifications trigger on status, not spec, so freshness is weak; for a switched Application glidepath would have to parse the Clearance plugin's private `sources` encoding (product separation, owner 11-22) |
| L3 **Clearance answers it.** The Clearance agent already `get`s and patches the Applications it switches, and knows the effective sources. Clearance exposes the effective render inputs per protected Application to the gate's existing Clearance token | no new glidepath RBAC; the read is by Clearance's own agent, already scoped by its gate rule / project list; glidepath sees normalised coordinates, never the plugin encoding | **recommended**; needs the Clearance interface in section 6 |

If Clearance does not provide L3, fall back to L2 for unswitched Applications only. For switched ones the parity check
stays `unknown`.

### 3.4 Warn or fail on a live mismatch

`differs` = any live effective render input other than the value files is not what the gate rendered head with: the chart
coordinates, the observability block, or `serviceNamespacePattern` (each compared on its own; one mismatch is enough).
The value files are excluded because head's are, by design, not deployed yet.

- **Fail.** No reviewer clears a tree that will never deploy. But it blocks every PR of the app over a platform fault
  (stale switch, unapplied cluster-defaults change) the author cannot fix.
- **Warn.** Safety is unchanged: the CMP renders nothing uncleared, so the worst case is today's second clearance at deploy.

**Recommendation: warn by default, as a visible check-summary line and PR-comment note (not only the register log). Add
a catalog value `clearanceGate.liveParity: warn | fail`.** Switch it to `fail` per cluster once M-68 is live and a week
of runs shows no `differs`. `unknown` (Clearance too old, Application not protected yet) is always a warning, never a
failure: an unprotected Application is not rendered by the CMP, so its parity says nothing about the deploy.

## 4. Recommended design

1. **Reorder the fetch step.** Run `policy_bundle_fetch` for every planned cluster before the planning loop. The bundle
   holds the pin, so the chart can be resolved from it. #321 left this restructuring undone.
2. **Resolve two pins per environment** in the planning loop:
   - `head_pin` = `identity.charts[env]` over `defaultChart` (H2). `cicd.yaml` at head is compared with it, and a
     disagreement is logged and summarised as a warning.
   - `base_pin` = the live effective chart from Clearance (B3) when it answers `ok`, else H2's pin with
     `/work/base/cicd.yaml` applied where `cicd.yaml` is the source (B2).
   - `base_values_rev` = the live `valuesRevision` (section 6) when B3 answers. If it is not `base_sha`, the fetch step
     checks out the PR's own repository at that commit (one more depth-1 fetch, same token) and the base side reads its
     value files there, using the reported `valueFiles` list in the reported order (not a fixed list and not the
     `/work/base` list), so the base tree matches what the live render used. If that commit cannot be fetched (force-pushed away), base uses `/work/base` and the summary says
     the diff does not cover value changes deployed outside this PR. Without B3, base value files come from `/work/base`, as today.
   - `pin_source` ∈ `live | git` per side and `base_values_rev`, recorded in `<cluster>__<env>.inputs.json`.
3. **Fetch at most one extra chart, and share fetches.** Key fetched charts by normalised coordinates
   (`repoURL|path|chart|targetRevision`), not by a counter `n`. Environments that share a pin share a directory. The
   baked default is used for either side when its coordinates equal `DEFAULT_CHART_*`. The extra cost is one depth-1
   `git fetch` or `oras pull` per *distinct* changed pin: a few seconds, and nothing in the normal case (base pin ==
   head pin). `valid_chart_source` applies to both pins.
4. **`plan.txt` gains a fifth column**: `cluster|env|head_chart|register|base_chart`. Only one direction is compatible.
   A newer render task reading a four-column plan (an older fetch) uses the third column for both sides, which is today's
   behaviour. An older render task reading a five-column plan is **not** safe: its `read -r cluster env chart protected`
   folds the fifth column into `protected`, which is then not `true`, so the environment is silently not rendered. So:
   the fetch also writes `/work/plan.version` (`2`); the new render task refuses a version it does not know; and the
   render change merges and ships in a catalog release **before** the fetch change that writes column 5 (rollout step
   2a then 2b). Both tasks come from the same `glidepath-catalog` version, so in steady state they move together; the
   order matters only for a catalog canary that pins them apart. `policy-validation-gate.yaml` and `validate-values.yaml`
   write three columns and are untouched.
5. **Inject per side, by two rules.** `render()` takes the side's chart and an injected-values file per side.
   - A side with `pin_source=git` (head always; base without B3): `serviceNamespacePattern` and the observability block
     are injected when that side's coordinates pass the `glidepath-app.isDefaultChart` predicate against the cluster's
     **current** `defaultChart` (what the ApplicationSet does), not `chart == default`.
   - Base with `pin_source=live`: no predicate. Inject exactly the `valuesObject.observability` and
     `valuesObject.serviceNamespacePattern` Clearance reports, and omit each key the report leaves out. The live chart
     may no longer be the current default (in the incident, v0.3.173 against a v0.3.180 default), but it is what renders.
     So in the incident, base gets the old observability block and head gets `{}`.
6. **Parity becomes two fields.** `chartParity` (head pin vs `cicd.yaml`, Git-only, as today) and `liveParity`
   (`match | differs | unknown`: head inputs vs live effective inputs). The register step's warning text names which
   one differs and says a second clearance will be needed at deploy until the Application catches up. The
   `clearanceGate.liveParity` value of 3.4 applies to `liveParity` only.
7. **Docs:** `docs/admin/clearance-gate.md` step 1 and the "chart rendered vs chart pinned" paragraph; `CHANGELOG.md`.

The tree registered stays the **head** tree rendered with the head pin. That is what the deploy renders once the
Application matches Git, so no new cleared-tree semantics are needed in Clearance.

## 5. Test plan

All tests run in catalog-ci with no cluster: stub broker, stub Clearance, the real airframe-application chart at two tags.

- `clearance_gate_parity_test.sh`, new cases:
  - head pin ≠ base pin (live base) → `base.yaml` rendered with the older tag, `head.yaml` with the newer; an object the
    newer chart adds appears in `change.json` `objects` with `op: create`. Against `main` this case fails (the object is in
    both trees).
  - live observability on, head off (the 12-10 shape, synthetic values) → base carries the block, head does not; the
    diff shows the change; `liveParity: differs`, check still passes under `warn`, fails under `fail`.
  - Clearance answers `unknown` / 404 / older core → `pin_source=git` for base, `liveParity: unknown`, warning only.
  - `cicd.yaml` chart ≠ identity pin → head renders the identity pin; `chartParity: differs` warning.
  - two environments sharing one pin → one fetch (count the stub's calls).
- `render-manifests` with a four-column `plan.txt` renders base and head with the same chart (compatibility).
- `clearance_gate_protection_test.sh` / `default_chart_revision_test.sh`: plan-line expectations updated for column 5.
- `tokenless_render_test.py` and the least-privilege tests: the render task still has no token or Secret. The fetch
  step's only new call is to Clearance, made with its existing token.
- Broker: no change needed for H2. A Go test pins that `defaultChart` and `identity.charts` stay in the answer.
- Live check (later, on the dev cluster): one PR in a test app whose identity pin was bumped out of band shows the chart's
  objects in its tiered diff. The deploy then needs no second clearance after M-68.

## 6. What Clearance must provide (interface only; the agent refresh is Clearance's M-68)

A read-only endpoint on the core, authorised for the token glidepath already uses for `/v1/clearances`, for example
`GET /v1/targets/{cluster}/{namespace}/{application}/render-inputs`. It returns what the CMP renders **now**, normalised:

```json
{"status": "ok | unknown | not-protected",
 "observedAt": "<RFC 3339>", "agentVersion": "<semver>",
 "switched": true,
 "chart": {"repoURL": "", "path": "", "chart": "", "targetRevision": "", "resolvedCommit": ""},
 "valuesObject": {"observability": {"namespace": "", "instrumentation": "", "runtime": ""}, "serviceNamespacePattern": ""},
 "valueFiles": ["<cluster>/base.yaml", "<cluster>/<env>/values.yaml", "<cluster>/<env>/release.yaml"],
 "valuesRevision": "<full commit of the value-file repository the render used>",
 "declaredDiffers": false}
```

- Coordinates only. Glidepath never parses the plugin's `sources` parameter, so the product separation holds.
- `declaredDiffers`: true when the agent sees that the generating ApplicationSet's template would produce other sources
  than the frozen ones (the M-68 condition). Glidepath uses it only for the warning text.
- `observedAt` freshness: the agent's report period. Glidepath treats data older than a bound (proposed 15 min) as
  `unknown`.
- An older core (404) is `unknown`. The gate never fails on it.
- **M-68 (Clearance's, not this note's):** refresh a switched Application's stored sources when the ApplicationSet's
  generated sources change. Until it ships, `liveParity: differs` is expected on clusters that changed `defaultChart`
  after switching.

## 7. Rollout

1. Clearance ships the endpoint (any order; glidepath treats 404 as `unknown`).
2. Glidepath PR 1a: the render task reads `plan.version`, accepts four- and five-column plans, and injects per side.
   Released in a catalog version first. PR 1b, in a later catalog version: reorder fetch, H2 head pin, write column 5
   and `plan.version`, `chartParity` reversed. Base falls back to B2 until step 3.
3. Glidepath PR 2: B3 base from Clearance, `liveParity`, `clearanceGate.liveParity: warn`.
4. After M-68 is live and a week of runs shows no `differs`: the owner flips `liveParity: fail` per cluster in the
   control-plane values (an apron change; prod needs the owner's OK).

## 8. Out of scope / open

- A `defaultChart` or `identity.yaml` pin change merged in the cluster or tenants repo has no app PR of its own. Every
  app's next deploy then needs a clearance with no PR to register it against. B3 makes the *next* app PR show the bump.
  Gating the bump itself (a cluster-repo gate) is a separate item.
- The broker reads the tenants and cluster repos at branch head, not at a commit tied to the PR. A pin merged while a PR
  is open changes that PR's head render on `/retest`. That is acceptable: the register step logs the inputs used.
