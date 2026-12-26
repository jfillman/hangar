---
title: Hangar Hardening Build Specification
program: Hangar · platform hardening
board: https://claude.ai/artifact/T2UG8MVL7uTmv6hX939R33
updated: 2026-12-25
---

Status: approved by James, 2026-12-08 (A-16 on the Hangar Architect Board). SEC-9 to SEC-11 added 2026-12-12 from his
A-28 decision (2026-12-11). SEC-12 and OPS-7 added 2026-12-14 from his A-43 decision.
SEC-13 added 2026-12-25 from his A-82 decision.

This spec closes the security gaps and the operational blind spots left after the Clearance and Autopilot build. Most
of the work is small: a few policy and chart fixes, turning on TLS that is already built, and proving live a set of
changes that are merged but have never been observed working. It is for the manager session that runs it and the
workers that each take one card.

## How to use this spec {#how-to-use}

**Roles.**
- **James** approves this spec. He also approves every change to a `gitops-*` repository, every change to a public
  contract, and every step marked under User steps.
- **The architect** owns this file. It answers `needs-architect` issues, and it alone changes a card's Build or Done
  when.
- **The manager** turns cards into tasks, tracks them on the spec's Strip Board, and keeps each package line's status
  true.
- **A worker** takes one card and opens one pull request. A worker is given its card and the cross-cutting rules, and
  nothing else. It is not told to read this file.

**Cards.** Each package is a card with the same fields in the same order: Repos, Depends on, Build, Done when, Rollout,
User steps, Evidence. Status lives only in the line under the heading.

**Series in this spec.**

| Prefix | Series | What it covers |
| --- | --- | --- |
| `SEC` | Security | Policy fixes and TLS on in-cluster links that carry credentials |
| `OPS` | Operations | Failures that are silent or that stall a cluster, found in the lab |
| `CON` | Contracts | Rules data that consumers copy because no published contract carries it |
| `VER` | Verification | Merged work that has never been shown working live |

Ids from other boards (`I-28`, `W-55`) refer to strips on the Clearance and Autopilot spec board. Each card names
the strip it closes, so the history stays findable.

## Context and product boundaries {#context-and-product-boundaries}

The Clearance and Autopilot build (its waves W1 to W4) left 45 Hangar items on its board. They were moved to the
Hangar Architect Board on 2026-12-07 (M-19), and each was checked against `main` on 2026-12-08. Three items
from an earlier handoff audit (M-8) and three found while rolling out Clearance 0.64.0 are added. Items that turned out
to be fixed, stale or Clearance's own are listed under Outstanding suggestions and decisions, not built here.

This spec touches `apron`, `airframe`, `glidepath`, `autopilot` and the lab `gitops-*` repositories. It changes no
Clearance repository.

**Boundary check.** This spec does not make Hangar depend on anything Clearance does not publish. SEC-3 uses the
Clearance chart's TLS listener and its `CLEARANCE_CA_FILE` client setting. Both are published in the chart (the
listener since 0.54.0). Whether every Clearance client in 0.64.0 still honours `CLEARANCE_CA_FILE` is asked of the
Clearance architect (Q3) before SEC-3 starts. Three items that need Clearance changes are taken to the Clearance architect
instead of built here: I-26 (slow coverage reads), I-70 (the audit-mode annotation) and I-88 part 2 (a warning when an
owner group is empty). The Clearance core's own read of the people-dex signing keys over https (the part of SEC-2 that
is not Hangar's) is asked of Clearance the same way.

## Current state {#current-state}

Checked against `main` on 2026-12-08 (apron 151a400, airframe 162d43c, glidepath dd819aa, autopilot 9822527) and the lab
clusters' `cluster.yaml`.

| Area | State | Notes |
| --- | --- | --- |
| Break-glass debug-container policy | Built, defective | Image and hardening checks run on every ephemeral container, not only the one being added (I-91). Mitigated by keeping a retired digest admitted. |
| people-dex over https (I-28) | Built, off | Listener, certificates and gateway CA support are merged. Every lab cluster still sets `autopilot.plainHttp.jwks: true`. |
| Clearance over https (I-43) | Built, off | The chart's 8443 listener and apron's `clearance.tls.*` are merged. Render defaults are still `http://…:8080`, and `hack/check.py` forces `plainHttp.clearanceApi`. The rollout steps are in `hangar/specs/plans/a17-clearance-tls-rollout.md`. |
| Airframe Dex gRPC admin API (I-97) | Built, unprotected | Port 5557 has no TLS and no client certificate. A NetworkPolicy admits any pod in Dex's namespace. |
| Argo CD repo credentials | Defective | The bootstrap token Secret is never retired. It shadowed the GitHub App credential on both lab clusters when it expired (apron#339, fixed by hand 2026-12-08). |
| Expired release approvals | Silent | A tier-3 change that nobody approves within 24h applies nothing. That is correct, but nothing tells anyone, and Argo CD will not retry the same commit. Three prod apps sat like this for six days (A-15). |
| Tekton webhook | Fragile | One replica, no PodDisruptionBudget, failurePolicy Fail. Builds fail while it restarts (I-7). |
| Fresh-cluster drift | Defective | `glidepath-catalog` shows OutOfSync on a fresh cluster (I-98). `cdevents-broker-auth` misses its progress deadline (I-99, cause unknown). |
| Promote task | Fragile | No retry on a transient failure from the token broker (I-54). |
| Airframe rules in the contract | Missing | `contract/airframe-contract.json` has no rules section, so autopilot keeps hand copies (`AF_RULES` in Python and Go), held in step by a drift test. |
| Glidepath trust and chaining (I-52, I-62, W-28, W-48, W-79) | Built, unverified | All merged. None has been observed on a live release. |
| Tower and Autopilot fixes (I-5, I-21, W-61, I-40, W-27, I-79, I-84) | Built, unverified | Merged. Each waits on a release or a live check. |

## Target architecture {#target-architecture}

When this spec is done:
- Every in-cluster link that carries a token or a signing key uses TLS on the lab clusters, with plain http off.
- The break-glass policy judges only the container being added.
- Airframe's Dex admin API accepts only clients that present a certificate.
- A cluster never keeps two Argo CD credentials for the same URL prefix, and Apron's checks refuse one that does.
- An expired release approval raises an alert that names the app and the change. The way to retry is documented.
- Build infrastructure survives one pod restart: the Tekton webhook and the promote task.
- Airframe publishes its rule ids in its contract, and autopilot reads them from there.
- Every item merged in the last build is either shown working live or reopened with what failed.

## Gap analysis {#gap-analysis}

| Gap | Closed by |
| --- | --- |
| Break-glass policy checks existing containers | SEC-1 |
| people-dex keys fetched over http | SEC-2 |
| Gate tokens sent to Clearance over http | SEC-3 |
| Dex gRPC admin API without client auth | SEC-4 |
| Most gitops repositories have no ruleset | SEC-6 |
| Cross-cluster callers reach Clearance on plain http through the gateway | SEC-7 |
| The gateways offer https for the Clearance hosts only | SEC-13 |
| A URL change refuses in-flight wait Jobs on an enforcing cluster | SEC-8 |
| Bootstrap repo credential shadows the App credential | OPS-1 |
| Expired approvals are silent | OPS-2 |
| Tekton webhook is a single point of failure | OPS-3 |
| Fresh-cluster drift in the catalog and broker | OPS-4 |
| Promote fails on a transient broker error | OPS-5 |
| Pipeline identity can still create, patch and delete any ConfigMap in its namespace | SEC-5a, SEC-5b |
| Rules missing from the Airframe contract | CON-1, CON-2 |
| Merged work never observed live | VER-1, VER-2 |

## Work packages, SEC-series: security {#work-packages-sec}

These four cards close every open security item from the backlog. SEC-1 is a small policy fix. SEC-2 and SEC-3 turn
on TLS that is already built. SEC-4 is the only new design work.

### SEC-1 · Break-glass policy judges only the added ephemeral container
<!-- pkg status=done wave=H1 -->

- **Repos.** `apron`.
- **Depends on.** None.
- **Build.** In `templates/30-policy/breakglass/policies.yaml`, the `tower-breakglass-debug-container` policy already
  defines `variables.addedEphemeral` and uses it for the process-access check. The image and hardening check still
  iterates `object.spec.ephemeralContainers`, which includes containers added earlier under an older policy. Change
  that check to iterate `variables.addedEphemeral`. Add a policy test case: a pod that already carries a debug
  container with a retired image is admitted when a new, compliant container is added, and refused when the new
  container is non-compliant. Leave the retired digest in the image allow-list; removing it is a later clean-up once
  no pod carries it.
- **Done when.** `bash tests/run.sh` passes, including the new cases, and the new cases fail against the old
  expression. A rendered lab cluster's policy shows the changed expression.
- **Rollout.** Apron release, then render to the lab clusters by PR.
- **User steps.** Merge the lab render PRs.
- **Evidence.**
- Render merged as gitops-hangar-prod#86 (9a7b0a4).
  - Live check on hangar-prod, 2026-12-08 21:48Z: the ValidatingAdmissionPolicy `tower-breakglass-debug-container` uses `variables.addedEphemeral.all` in both ephemeral checks and `object.spec.ephemeralContainers.all` in none.
  - Tests: apron#342 (f9a086b, merge 8b3a5da) adds `tests/policy/test_breakglass_debug_container.py`, run as case `breakglass-debug-container`, against a real kube-apiserver. The "policy and CEL" job, which requires envtest, passed it 6/6: https://github.com/jfillman/apron/actions/runs/47995932177/job/147239151163. The suite is green on main (a5bb2e0: `test` run https://github.com/jfillman/apron/actions/runs/48163398747).
  - Against the old expression: the PR body records 5/6, with "a new compliant debug container is admitted" failing against the `origin/main` policy of the time. That run was the PR author's; it was not repeated here (no envtest binaries locally).
  - hangar-dev: its break-glass policy is the Kyverno copy, so apron#349 (merge ae4d74b) changed `templates/30-policy/kyverno-policies/tower-breakglass.yaml` to use `variables.addedEphemeral` and added a parity test over both copies (7/7; 5/7 against the old file). The full suite passed (1918) and apron's test, fresh-cluster and install-checks workflows are green on main at ae4d74b. Rendered to hangar-dev as gitops-hangar-dev#232 (353cd77). At 01:36Z on 2026-12-09 hangar-dev's ValidatingPolicy `tower-breakglass-debug-container` and its VAP had no `object.spec.ephemeralContainers.all` checks left (live read by the manager); the rendered file at gitops-hangar-dev main has none either.

### SEC-2 · people-dex signing keys over https on the lab clusters
<!-- pkg status=verified wave=H2 -->

- **Repos.** `gitops-hangar-dev`, `gitops-hangar-prod`. These are cluster.yaml changes rendered with apron; there is
  no apron code change.
- **Depends on.** SEC-3 step 2 (the cluster CA Bundle) on the same cluster. James's approval for each gitops PR. The
  Clearance architect's answer on whether the core can read the keys over https with a CA file (asked 2026-12-08). If
  it cannot, `plainHttp.jwks` stays on for the core alone, and this card says so in Evidence.
- **Build.** Follow step 6 of `hangar/specs/plans/a17-clearance-tls-rollout.md` on hangar-dev, then on hangar-prod:
  set `autopilot.peopleTls` and `peopleTlsClusterCA`, render, and open the PR. After a sign-in check passes, set
  `autopilot.plainHttp.jwks: false` in a second PR.
- **Done when.**
  - The gateway and the read API log key fetches from the https URL.
  - A person signs in through the gateway and makes one read API call.
  - With `jwks` off, the Go gateway and read API refuse a plain-http key set (they no longer start with an http key URL).
    Reworded 2026-12-23 (James, Hardening board A-15): people-dex's http listener stays, since it serves the public issuer
    route and glidepath-api read keys from it until 2026-12-24, when it moved to https (see Evidence).
- **Rollout.** hangar-dev first, a day's soak, then hangar-prod.
- **User steps.** Approve and merge each PR. Do the sign-in check.
- **Evidence.**
  - 2026-12-12: the Repos line above proved incomplete: part 1 (`peopleTls`, `peopleTlsClusterCA`) is cluster.yaml only and is live on hangar-dev, but the core and the read API fetch the keys through the shared `oidc.jwksURL`, which needed an apron change: apron#371 merged (https://github.com/jfillman/apron/pull/371), part 2, rendered only while Slack is off (M-50). hangar-dev keeps Slack on, so part 2 waits on CF-22 there. No hangar-prod render yet. The sign-in and refused-fetch checks are not yet observed.
  - 2026-12-16: part 2 no longer waits. The Slack setting (CF-22) shipped in Clearance 0.71.0, and hangar-dev runs 0.73.0. The render for hangar-dev follows the orchestrated gates test.
  - 2026-12-20: live on hangar-dev (https://github.com/jfillman/apron/pull/414, https://github.com/jfillman/gitops-hangar-dev/pull/279). A Slack sign-in link was verified with the keys fetched over https. hangar-prod has no people sign-in, so nothing renders there. Still owed before `verified`, all three Done-when checks: the gateway and read API logs show the key fetch from the https URL; a person signs in through the gateway and makes one read API call; and the refusal check with `jwks` off (https://github.com/jfillman/gitops-hangar-dev/pull/285 turns `jwks` off on hangar-dev).
  - 2026-12-23: `plainHttp.jwks` off on hangar-dev (https://github.com/jfillman/gitops-hangar-dev/pull/285, merged 6bbd33f). The gateway and read API rolled Ready on gateway-go v0.12.0 with no `AUTOPILOT_JWKS_ALLOW_HTTP` and an https key URL (people-dex 5557, named CA). At 04:50Z James signed in with `hangar_login.py` and made two calls with the token: the gateway's `GET /v1/human/requests` and the read API's `GET /v1/agents`, both 200. Neither pod logged a failed fetch or a plain-http warning since the 04:43Z start, and the only key URL either has is https. Check 1 is met by equivalence, not by a log line: the Go code logs only failed fetches, so the two 200s on signed calls are what show the keys were fetched and checked from that https URL. Check 3 (refusal) is also covered by the gateway's unit test `gateway/cmd/autopilot-gateway/authconfig_test.go` in autopilot (cases "plain http, public host" and "plain http, .local host, default": an http key URL is refused without `AUTOPILOT_JWKS_ALLOW_HTTP`), and the live render no longer sets that variable. All three Done-when checks are met on hangar-dev; hangar-prod has no people sign-in to roll out to (architect, 2026-12-23: status verified).
  - 2026-12-24: the follow-up is closed, and with it H2's one named exception. glidepath-api reads the people-dex keys over https 5557 with the cluster CA on hangar-dev (Glidepath https://github.com/jfillman/glidepath/pull/382, apron https://github.com/jfillman/apron/pull/421, render https://github.com/jfillman/gitops-hangar-dev/pull/288 merged 60cbd61). It rolled 2/2 Ready at 23:47Z on 2026-12-23 with `OIDC_JWKS_URL` https and `OIDC_JWKS_CA_FILE` set, and has logged no key-fetch or plain-http warning since. At 00:30Z James signed in with `hangar_login.py` (client glidepath-api) and `GET /v1/whoami` answered 200. hangar-prod has no people sign-in.

### SEC-3 · Clearance over https on the lab clusters, then https by default
<!-- pkg status=verified wave=H2 -->

- **Repos.** `gitops-hangar-dev` and `gitops-hangar-prod` (steps 1 to 5 and 7 of the A-17 plan), then `apron` for
  the default change. That makes three pull requests, which the manager tracks as SEC-3a (dev), SEC-3b (prod) and
  SEC-3c (apron).
- **Depends on.** SEC-7 before step 7 on hangar-dev; SEC-8 before SEC-3c. Approval for each gitops PR. Approval of the
  default change, which changes a public contract. James answered the A-17 plan's open questions on 2026-12-08: the
  gateway re-encrypts cross-cluster traffic to 8443 (SEC-7); the CA Bundle goes to all namespaces; people-dex leaf
  certificates last 90 days and renew at 30; the one-release previous URL is built before any enforcing cluster moves
  (SEC-8). Section 1 of the plan records the earlier decisions (Y-40).
- **Build.**
  - **SEC-3a and SEC-3b.** Run steps 1 to 5 and 7 of the plan on each cluster: trust-manager, the CA Bundle, the
    8443 listener alongside 8080, clients to https, then wait Jobs, then plain http off. The Bundle targets all
    namespaces. On hangar-dev, step 7 waits for SEC-7, because hangar-prod's wait Jobs and agent reach this core
    through the gateway.
  - **SEC-3c.** In `hack/render.py`, make `clearance.tls.enabled` true and `clearance.gate.url` the https URL by
    default, and stop `hack/check.py` forcing `plainHttp.clearanceApi`. Document the change in the release notes as
    a default change with the value that restores the old behaviour.
- **Done when.**
  - On each cluster, no Clearance client connects to port 8080. Check with the core's connection log or a
    NetworkPolicy deny log for 8080.
  - A gated release completes end to end: the wait Job reads the verdict over https.
  - SEC-3c: `bash tests/run.sh` passes, and a default render has no `http://` Clearance URL.
- **Rollout.** hangar-dev, then hangar-prod, then the apron default.
- **User steps.** Answer the plan's open questions. Merge the PRs.
- **Evidence.**
  - SEC-3a steps 1-3 live on hangar-dev (gitops-hangar-dev#234, https://github.com/jfillman/gitops-hangar-dev/pull/234): CA Bundle in every namespace, core and API on 8443 verified with the CA, 8080 still on. Step 4: apron#357 (https://github.com/jfillman/apron/pull/357) adds the CA and https URL settings for the audit collectors and the agent; gitops-hangar-dev#236 (https://github.com/jfillman/gitops-hangar-dev/pull/236) merged.
  - 2026-12-16: step 5c on hangar-dev no longer waits. Clearance gives each application's wait Job its own name since 0.71.0 (CF-32), and hangar-dev runs 0.73.0. The wait Jobs there still use http on 8080; step 5c and then step 7 follow the orchestrated gates test.
  - SEC-3a, 2026-12-23: step 5c is proven live on hangar-dev. A held change's wait Job called the core at https 8443 with the cluster CA and exited 0 once the change was cleared (plan https://github.com/jfillman/hangar/pull/247; test app https://github.com/jfillman/gitops-hangar-dev/pull/281, removed by https://github.com/jfillman/gitops-hangar-dev/pull/282). clearance-slack trusts the cluster CA (https://github.com/jfillman/apron/pull/417, rendered by https://github.com/jfillman/gitops-hangar-dev/pull/280). Left: step 7, plain http off, after the 24 h no-8080 check ending 2026-12-23T23:04Z (draft https://github.com/jfillman/gitops-hangar-dev/pull/284). SEC-3b (hangar-prod) was verified live on 2026-12-12; SEC-3c (https by default, https://github.com/jfillman/apron/pull/369) is merged and rendered on both clusters.
  - SEC-3a, 2026-12-24: step 7 is live on hangar-dev (https://github.com/jfillman/gitops-hangar-dev/pull/284, merged 315e957 at 23:42Z on 2026-12-23). The clearance application renders `plainHttp` false; the clearance-core, clearance-api and core-status Services expose 8443 only; core, api and slack restarted Ready. In the 40 minutes after the restart (to 00:25Z) the core answered every caller over https with no 5xx and no TLS errors: the autopilot gateway's gate evaluations and decision outcomes, the hangar-dev agent, collectors and targets Job, and from hangar-prod the Argo CD sidecar (`/v1/clearances`), the agent, collectors and targets Job, through the gateway (SEC-7). clearance-slack holds its `/v1/stream` to the API over https with the cluster CA, and its public URL answers over a verified certificate. A glidepath gate call from a pipeline (rr3-check) was served at 00:15Z. The only remaining 8080 listener is clearance-grant-expiry's own metrics port, a separate release that no Clearance client calls. The 8080 evidence before the change (A-19 a): a 17 h SYN watch and a 26-minute all-flows check saw only Prometheus scraping clearance-grant-expiry. With SEC-3b verified and SEC-3c rendered, all three Done-when checks are met on both clusters.

### SEC-4 · Airframe Dex gRPC admin API requires a client certificate
<!-- pkg status=done wave=H3 -->

- **Repos.** `airframe`.
- **Depends on.** None. Q1 was decided on 2026-12-08 (A-17 a): a cert-manager Certificate for the function, mounted
  through Crossplane's DeploymentRuntimeConfig.
- **Build.**
  - Server side, in `functions/function-dex/function/fn.py`: the Dex config's `grpc:` block gets `tlsCert`, `tlsKey`
    and `tlsClientCA`, from a cert-manager Certificate that the composition renders. Narrow the NetworkPolicy on 5557
    to the function's pods.
  - Client side: a cert-manager Certificate for the function (short-lived, renewed by cert-manager) from the same CA,
    mounted into the function pod through its DeploymentRuntimeConfig. Find where that runtime config is rendered
    (airframe's package or apron's Crossplane templates) and put the mount there; if that is apron, the card is two PRs.
    The function's two `grpc.aio.insecure_channel` calls become secure channels that read the certificate files on
    each call, so a renewal needs no restart.
  - Keep the XRD unchanged if a platform-wide issuer is assumed. If it gains an issuer reference, the field is
    additive and optional.
- **Done when.**
  - Function tests cover the TLS config and the secure channel.
  - On hangar-dev, a Dex component reconciles. A grpcurl from another pod in Dex's namespace, without a client
    certificate, is refused.
- **Rollout.** Airframe release, then the catalog pin in apron, then the lab.
- **User steps.** None.
- **Evidence.**
  - 2026-12-12: airframe#161 (TLS and client certificate on Dex's gRPC API), function-dex v0.1.13, apron#367 and apron#377 (the client certificate in its own app) merged; apron#376 (Dex turns the cluster CA on, A-30) is in the merge queue. Rendered to the labs by gitops-hangar-dev#251 and gitops-hangar-prod#98 (merged 2026-12-12).
  - 2026-12-12, hangar-dev: function-dex v0.1.13 with its client Certificate (Ready, from `hangar-cluster-ca`); all three app Dex XRs reached `DexAttachReady` ("dex attach ready, outcome confirmed") after the Dex server restarted with `tlsClientCA` set. From a throwaway pod in Dex's namespace, without a client certificate: grpcurl (TLS and plaintext) got no service list, and `openssl s_client` connected over TLS 1.3 and was refused with `tlsv13 alert certificate required` (alert 116). hangar-prod renders function-dex and its certificate (Synced/Healthy) and has no Dex XRs.

### SEC-5 · pipeline-runner reads ConfigMaps only
<!-- pkg status=superseded wave=H1 -->

Split on 2026-12-08 into SEC-5a and SEC-5b (A-22 a): an app's glidepath-app chart and its cluster's catalog roll out
separately, so a new app chart on an old catalog breaks outcome and rollback runs. The catalog goes first.

### SEC-5a · The catalog stops needing ConfigMap writes from pipeline-runner
<!-- pkg status=done wave=H1 -->

- **Repos.** `glidepath` (catalog chart).
- **Depends on.** None. Shape decided by James on 2026-12-08 (A-20 a, then A-22 a).
- **Build.**
  - Change the catalog defaults to `gateLedger.writer=api` (the gate-verdict API, glidepath-api 0.14.0 and later) and
    `gateReports.transport=log`.
  - `release-outcome-notify` and `release-rollback-notify` always contain `itsm-close` and `itsm-close-rolled-back`,
    guarded by a `when` on the change-management provider: Skipped when it is `none`. Today they render only with a
    provider, and Tekton refuses a run whose `taskRunSpecs` names a task its Pipeline lacks (glidepath#315).
  - The release notes say: this release needs glidepath-api 0.14.0 or later; an app on an older glidepath-api fails its
    gate-verdict step with a 404. To keep the old behaviour, set `gateLedger.writer=direct` and
    `gateReports.transport=configmap`.
- **Done when.**
  - The catalog tests pass, with a test of the two new defaults and one that both pipelines contain their close task
    with its `when` guard whatever the provider.
  - On hangar-dev, after the catalog pin: one release completes end to end, its gate verdict reaches the ledger through
    the API and its gate report appears in the logs; one outcome notification run with no provider shows `itsm-close`
    Skipped.
  - Every app on the lab clusters runs glidepath-api 0.14.0 or later before the pin lands (list them in Evidence).
- **Rollout.** Check glidepath-api versions, then the Glidepath release and the catalog pin on every cluster.
- **User steps.** None.
- **Evidence.**
- glidepath#317 merged (83b5b0c); the hangar-dev `glidepath-catalog` application is Synced at it.
  - Tests (item 1 of Done when): `charts/glidepath-catalog/tests/sec5a_catalog_defaults_test.py` (7 tests: the two new defaults with and without the keys set, the old behaviour one value away, both pipelines always containing their close task with a provider `when` guard) passes at main; re-run here, exit 0. catalog-ci is green on main (78b8dac): https://github.com/jfillman/glidepath/actions/runs/48189952556. The Tekton cases in `pipeline_least_privilege_test.py` (`test_the_close_tasks_are_mapped_and_not_refused_by_a_catalog_without_a_provider`) also pass.
  - glidepath-api 0.14.0 (item 3): the route the catalog now calls was added in glidepath#284 (the "Gate verdicts" entry in CHANGELOG). On main, `charts/glidepath-control-plane/values.yaml` pins `apiImage` to sha-71b177a, which is glidepath#310 and so contains #284. hangar-dev's control-plane and catalog Applications both track glidepath `main`. The API image each app's cluster is actually running is not read here.
  - Pending (superseded by the three entries below): one release end to end on hangar-dev with the gate verdict through the API and the gate report in the logs, one outcome notification run with no provider showing `itsm-close` Skipped, and the running glidepath-api version per app.
  - Release end to end (item 2, first part): PASS, 2026-12-14 (PDT), on the flight-api 2.0.16-af15eeb release (gitops-flight-api#66). glidepath-api logged `recordGateVerdict` with status 200 for each gate, called as the app's `pipeline-runner` (19:58-20:02 PDT), so the gate verdicts reached the ledger through the API. The api-compat and policy-validation reports reached their PR comments from the gate steps' logs, and the CI namespace has no gate-report ConfigMap.
  - glidepath-api version (item 3): PASS. hangar-dev runs one glidepath-api for every app (`platform-system`). Before the catalog pin (2026-12-08 13:23 PDT), it ran image sha-71b177a: that ReplicaSet was created 2026-11-28 and stayed current until 2026-12-11, and sha-71b177a contains glidepath#284 (the gate-verdict route). Today it runs sha-c8f972c, which also contains #284. hangar-prod has no glidepath catalog (see SEC-5b).
  - No-provider `itsm-close` Skipped (item 2, second part): cannot be observed on the lab as configured. hangar-dev's catalog has a change-management provider (the mock ITSM) for every app, so the rendered `release-outcome-notify` guards `itsm-close` with a `when` that is always true. The chart test `test_the_close_tasks_are_mapped_and_not_refused_by_a_catalog_without_a_provider` and the catalog tests cover the no-provider render.
  - Item 2, second part: covered by the catalog chart tests, not observed live (no lab cluster without a provider); architect decision 2026-12-14 21:32 PDT. The risk (glidepath#315, Tekton refusing a run that names a missing task) is in the rendered shape, which those tests check.

### SEC-5b · pipeline-runner's Role reads ConfigMaps only
<!-- pkg status=done wave=H1 depends=SEC-5a -->

- **Repos.** `glidepath` (glidepath-app chart).
- **Depends on.** SEC-5a, live on every cluster's catalog. Merge only then: a new app chart on an old catalog fails
  every outcome and rollback run.
- **Build.**
  - Map `itsm-close` and `itsm-close-rolled-back` to `release-record-writer` unconditionally in the outcome and rollback
    triggers. Keep `itsm.enabled` as an accepted value that no longer changes the mapping; say so in its comment.
  - Cut the `pipeline-runner` Role in `charts/glidepath-app/templates/identity/pipeline-runner.yaml` to `get, list` on
    ConfigMaps, and correct the comment above the rule (it says the grant is used to delete release-tracking records;
    nothing deletes them).
  - If any task still needs a ConfigMap write as `pipeline-runner`, stop and ask on a `needs-architect` issue.
- **Done when.**
  - The chart tests pass. Tests assert that `pipeline-runner` has no write verb on ConfigMaps and that neither close
    task maps to `pipeline-runner`, whatever the values.
  - Evidence lists each cluster's catalog version, showing SEC-5a on all of them before the merge.
  - On hangar-dev, after the apps' onboarding resync: one release completes end to end, and
    `kubectl auth can-i create configmaps --as system:serviceaccount:<ci-ns>:pipeline-runner` answers no.
- **Rollout.** Merge after SEC-5a is live everywhere; the apps pick it up on their onboarding resync.
- **User steps.** None.
- **Evidence.**
- glidepath#320 merged (54c4e75).
  - Tests (item 1): `charts/glidepath-app/tests/pipeline_least_privilege_test.py` (30 tests) passes at main; re-run here, exit 0. It includes `test_pipeline_runner_reads_configmaps_and_writes_none` and `test_the_close_tasks_are_mapped_and_not_refused_by_a_catalog_without_a_provider`. app-chart-ci is green on the merge commit: https://github.com/jfillman/glidepath/actions/runs/48171700282.
  - Catalog before the merge (item 2): glidepath#317 (SEC-5a) merged at 2026-12-08T21:16Z and SEC-5b (#320) at 22:01Z. Before #320 merged, hangar-dev's `glidepath-catalog` Application was read as Synced and Healthy at glidepath revision 83b5b0c (SEC-5a) and gitops revision cbb67e4; its sync operation started 21:23:15Z and finished Succeeded (a live read by the manager). hangar-prod has no glidepath catalog: its gitops repository's main has no `50-glidepath` tree. hangar-dev is therefore the only cluster catalog, and it carried SEC-5a before the merge.
  - Pending (live release check owed), superseded by the live check below: one release end to end on hangar-dev after the apps' onboarding resync, and `kubectl auth can-i create configmaps` as `pipeline-runner` answering no, plus `itsm-close` Skipped. The `itsm-close` Skipped case (an app with no ITSM provider) was not exercised live: the release below has ITSM on. It is not a Done-when item; the chart test `test_the_close_tasks_are_mapped_and_not_refused_by_a_catalog_without_a_provider` covers it.
  - Live check (item 3): PASS, 2026-12-14 (PDT). flight-api 2.0.16-af15eeb was released end to end: build, deploy and test stages, then the Release Record PR (gitops-flight-api#66, merged by the owner), the prod sync at 20:18 PDT, and the outcome PipelineRun `release-outcome-…` Succeeded at 20:19 PDT. In that run `itsm-close` ran as `release-record-writer` (ITSM is on for this app, so it ran rather than skipped) and every other task ran as `pipeline-runner`. On hangar-dev, `kubectl auth can-i create configmaps --as system:serviceaccount:<ci-ns>:pipeline-runner -n <ci-ns>` answers `no`, and `get` answers `yes`.

### SEC-6 · Rulesets on every gitops repository
<!-- pkg status=done wave=H1 -->

- **Repos.** `hangar-architect` (private; `tools/rulesets/`). The app repositories' guardrail comes from glidepath's
  own script.
- **Depends on.** None. Scope decided by James on 2026-12-08 (A-18 b).
- **Build.** VER-2 found the gitops guardrail ruleset on only two of 27 private `gitops-*` repositories.
  - App gitops repositories (those Glidepath writes releases to) get Glidepath's guardrail ruleset, applied with
    glidepath's `hack/apply-guardrail-ruleset.sh`. List which repositories it was applied to in Evidence.
  - Cluster and tenant gitops repositories get a baseline: pull request required, no force-push, no deletion, no
    required status checks (they have no Glidepath gates).
  - The `*-tenants` repositories get the baseline without the pull-request rule (James, 2026-12-08, A-21 a): Crossplane
    commits to their `main` directly with a token, which a pull-request rule would refuse. Record that shape in the
    baseline file so the drift check expects it. Before the pull-request rule goes on a cluster repository, check that
    nothing else commits to its `main` directly; any that does comes back as a question. Add them to `tools/rulesets/repos.tsv` and the baseline file
    the weekly review checks, so drift is reported.
  - The repositories are configuration: take the list from the owner's repositories by name pattern, not a hard-coded
    list in code.
- **Done when.**
  - `gh api repos/<owner>/<repo>/rulesets` shows an active ruleset on every `gitops-*` repository.
  - The weekly review's collector reports no ruleset drift.
  - A direct push to `main` of one cluster repository is refused.
- **Rollout.** App repositories first, then the cluster and tenant repositories.
- **User steps.** Run the apply scripts (repository settings are James's), or give the manager a go to run them.
- **Evidence.**
- Related fix: glidepath#318 merged (78b8dac). The image-promotion gate now reports n/a on non-release pull requests. The live check on a docs-only pull request is pending. 
  - Guardrail rulesets were applied with the cluster catalog values (`hack/apply-guardrail-ruleset.sh -f`) on every onboarded gitops repository, and verified correct with no drift. The baseline is committed in the architect repository.
  - Known gap: five app repositories (air-traffic-api, flight-attendant, sky-marshall, smoke-ecs, travel-agent-api) are not onboarded on hangar-dev, so their pull requests cannot pass the required gates.
  - Done-when item 1, checked read-only on 2026-12-09: `gh api repos/<owner>/<repo>/rulesets` lists an active ruleset on all 26 non-archived `gitops-*` repositories: `Glidepath Guardrail Checks` on the 12 app repositories, `hangar-baseline` on the cluster, tenant and infra repositories, and the existing `clearance-baseline` on gitops-clearance-cloud. The four archived `gitops-cluster-*` repositories have none and cannot take a push.
  - Item 2: the collector (`tools/weekly-review/collect.py`, at hangar-architect main 205d53f) was run by hand on 2026-12-09. Its "Gitops repository rulesets" section reported all 26 repositories as matching baseline, and every other repository's ruleset line as matching baseline. The Monday 07:17 scheduled run has not happened since the baseline was recorded.
  - Baselines: the cluster and tenant rows are in `tools/rulesets/repos.tsv` (the `*-tenants` rows carry `nopr`), generated by `tools/rulesets/gitops.sh` from the owner's repositories by name prefix. Tenant baselines hold deletion and non-fast-forward rules only, as decided in A-21.
  - Pending: a refused direct push to `main` of one cluster repository (item 3). It needs an attempted write, so it was not tried here.
  - glidepath#318 stays here because it fixed a required check that never reported.
  - 2026-12-15, closing checks. Item 1 again: `gh api repos/<owner>/<repo>/rulesets` lists an active ruleset on all 26 non-archived `gitops-*` repositories (`Glidepath Guardrail Checks` on the 12 app repositories, `hangar-baseline` on the cluster, tenant and infra repositories, `clearance-baseline` on gitops-clearance-cloud).
  - Item 2: the first scheduled Monday run of the collector (2026-12-14, 07:17 PDT) reported all 26 gitops repositories as matching baseline. (It reported drift on the glidepath source repository's own rulesets, from the release-tag ruleset added by the Hangar architect's W-29. That is outside this card and goes to the architect.)
  - Item 3: a direct push of an empty commit to `main` of a cluster repository, gitops-eks-man (idle since the AWS lab closed), was refused: `GH013: Repository rule violations found for refs/heads/main. Changes must be made through a pull request.` Remote `main` was unchanged afterwards. The ruleset has no bypass actors (`current_user_can_bypass: never`).
  - glidepath#318 live: on non-release pull requests, `Glidepath / image-promotion-` reports neutral `n/a: not a release PR` while the other ten gates report: gitops-flight-api#57 (2026-12-09) and gitops-backstage#364 (2026-12-15, after the CG-8 resync).

### SEC-7 · The gateway re-encrypts cross-cluster Clearance traffic to 8443
<!-- pkg status=in-progress wave=H2 -->

- **Repos.** `apron`.
- **Depends on.** SEC-3a steps 1 to 3 on hangar-dev (the CA Bundle and the 8443 listener). Decided by James on
  2026-12-08 (A-17 plan question 1, a).
- **Build.** hangar-prod's wait Jobs and Clearance agent reach hangar-dev's core and API through hangar-dev's gateway,
  on plain http to backend port 8080. Make those routes terminate TLS at the gateway and re-encrypt to 8443:
  - An https listener on the gateway for these routes, with a certificate from the cluster's issuer.
  - A Gateway API `BackendTLSPolicy` for the core and API Services, validating against the cluster CA Bundle and
    the Service's DNS name. Check that the pinned Traefik version supports `BackendTLSPolicy`, and cite its
    documentation in the PR. If it does not, stop and ask the architect.
  - Point the cross-cluster callers' URLs (rendered for hangar-prod) at the https listener, with the CA they need to
    trust it.
- **Done when.**
  - `bash tests/run.sh` passes. A test renders the BackendTLSPolicy and the https route only when Clearance TLS is on.
  - On hangar-prod, a gated change clears end to end against hangar-dev's core, and hangar-dev's core sees the
    connection on 8443, not 8080.
- **Rollout.** Apron release, then hangar-dev's render, then hangar-prod's.
- **User steps.** Merge the renders.
- **Evidence.**
  - apron#354 merged (https://github.com/jfillman/apron/pull/354): https listeners on the gateway, a gateway certificate from the cluster CA, and clusterCA.trustedCAs for the calling cluster. The pinned Traefik v3.7.6 supports BackendTLSPolicy. Live check pending.
  - 2026-12-12: gitops-hangar-prod#97 merged (https://github.com/jfillman/gitops-hangar-prod/pull/97); Argo synced a4c6229. hangar-prod's agent, grant-expiry, observe and publisher call the core over https with the cluster CA: 0 x509 errors in 20 minutes, the publisher printed `published 3 targets`, the agent took its lease. A gated change cleared end to end on 8443 is not yet observed.
  - 2026-12-13: gitops-flight-api#64 merged (https://github.com/jfillman/gitops-flight-api/pull/64) as a probe. hangar-prod's wait Job for flight-api-prod carried an https core URL (gateway 443, re-encrypted to 8443), the CMP registered the change over https, and hangar-dev's core logged `GET /v1/clearances/<id>/wait` 200 every 30 seconds from that Job's service account. Transport passes. The change itself did not clear: it held at tier 3, because of I-5 (the gate and the CMP render different charts) and because dev's evidence ledger cannot checkpoint, which freezes every tier-3 change (Clearance CF-33). The owner denied it, and the revert (gitops-flight-api#65) holds the same way. So the end-to-end clear in Done when waits on CF-33 and I-5.
  - End to end: PASS, 2026-12-14 (PDT), after Clearance 0.70.0 (ledger checkpointing, CF-33) and apron#388 (one chart source for the gate and the CMP, I-5). The flight-api 2.0.16-af15eeb release (gitops-flight-api#66, cleared at the gate and merged by the owner) synced on hangar-prod at 20:18:25-20:18:30 PDT with no wait Job: hangar-prod's CMP POSTed `/v1/clearances` to hangar-dev's core over https and got 200 both times (core log principal `<prod-cluster>/argocd-apps/argocd-apps-repo-server`), so the change was cleared once and not held a second time at deploy. The prod pod runs 2.0.16-af15eeb. On hangar-dev the route that serves those calls (`clearance-gate`) has every backendRef on `clearance-core:8443`, with a BackendTLSPolicy for `clearance-core`, so the gateway reaches the core on 8443 and not 8080.
  - 2026-12-26: reopened for one remaining caller.

### SEC-8 · Wait Jobs accept the previous Clearance URL for one release
<!-- pkg status=done wave=H2 -->

- **Repos.** `apron`.
- **Depends on.** None. Decided by James on 2026-12-08 (A-17 plan question 4, a).
- **Build.** The `clearance-protected-writes` policy pins one core URL for injected wait Jobs. When the URL changes
  (plan step 5c), a wait Job or cached manifest that still carries the old URL is refused on a cluster that enforces.
  Add a one-release `previousURL` to the policy, the same way `previousWaitImage` works today: rendered from the
  previous release's value, admitted alongside the current one, and dropped one release later. If the Clearance agent
  pins the URL too and has no matching setting, that part is a Clearance change: say so on a `needs-architect`
  issue, and do not work around it.
- **Done when.** `bash tests/run.sh` passes. A test shows that a wait Job with the previous URL is admitted for one
  release, and refused once the previous URL is dropped.
- **Rollout.** Apron release, before SEC-3c and before any enforcing cluster moves to https.
- **User steps.** None.
- **Evidence.**
  - previousURL already existed (A-19). apron#353 (https://github.com/jfillman/apron/pull/353) adds the test that the previous URL is refused once dropped. The Clearance agent's exception scan pins only the current URL; Clearance tracks that change, and the step 5c URL move on an enforcing cluster waits for it.
  - 2026-12-16: the Clearance agent has the matching setting (`--wait-previous-url`, in the 0.70.0 release and later), so nothing is left for this card. The URL move itself is step 5c in SEC-3.
  - 2026-12-23: Not yet met: the tests in https://github.com/jfillman/apron/pull/353 check only that the rendered policy drops the previous URL. No test submits a wait Job with the previous URL and checks that it is refused, which Done when asks for; that test is owed. No live use is planned: hangar-dev is not enforcing and `previousURL` is unset everywhere.
  - 2026-12-23: https://github.com/jfillman/apron/pull/418 (merged 6f92278) tests Apron's half: with `clearance.gate.previousURL` set the agent values carry `waitJob.previousURL`; once dropped, the old URL appears in no rendered file. It also fixed a render bug: the value was rendered only with grant expiry on, so without it the old-URL wait Job was refused. In Clearance, the admit-while-set path is tested against a real kube-apiserver (`test_admission.py`, CI job admission-policy); refuse-once-unset is added by https://github.com/jfillman/clearance/pull/557 in the next minor. SEC-8 moves to done when that ships.
  - 2026-12-26: accepted as done. The refuse-once-unset test is https://github.com/jfillman/clearance/pull/559 (merged 2026-12-23, in Clearance 0.76.0); it runs against a real kube-apiserver and closed clearance#557, which is an issue, not a pull request as written above. The agent's exception scan accepts the previous URL since https://github.com/jfillman/clearance/pull/354.

### SEC-9 · Autopilot trusts a named CA for its Clearance URLs
<!-- pkg status=done wave=H2 -->

- **Repos.** `autopilot`.
- **Depends on.** None. Decided by James on 2026-12-11 (A-28 a on the Hangar Architect Board): each product states
  how it trusts a private CA, as Clearance (`CLEARANCE_CA_FILE`) and Autopilot's own key-set client
  (`AUTOPILOT_JWKS_CA_FILE`) already do.
- **Build.**
  - Add an optional `CLEARANCE_CA_FILE` to the Go gateway: a PEM file of extra CA certificates, added to the system
    roots (not replacing them), trusted by every HTTP client that calls `CLEARANCE_CORE_URL` or `CLEARANCE_API_URL`,
    in both `serve` and `api`. Behave like `AUTOPILOT_JWKS_CA_FILE` in
    `gateway/cmd/autopilot-gateway/authconfig.go`: a missing, unreadable or certificate-free file is a configuration
    error at start; unset changes nothing.
  - The core is called through Clearance's published client (`github.com/jfillman/clearance/client`, see
    `gateway/go.mod`). If that client cannot take a caller-supplied `http.Client` or TLS configuration at the pinned
    version, stop and ask on a `needs-architect` issue. Do not copy or fork the client.
  - List the variable in `gateway/envtable.json` and `docs/admin/go-gateway-env.md`, and add a CHANGELOG entry: a new
    optional setting, so a minor release.
  - If any Python process in Autopilot still calls these URLs, it honours the same variable. If none does, say so in
    the PR.
- **Done when.**
  - A test serves the core URL and the API URL over https with a certificate from a throwaway test CA. Each call is
    refused without `CLEARANCE_CA_FILE`, and accepted with it.
  - A test shows a certificate from the system roots is still trusted with the variable set.
  - A test shows the start-up error for an unreadable or empty file.
  - The gateway's tests and the env-table check pass.
- **Rollout.** An Autopilot release; Apron pins it in SEC-11.
- **User steps.** Merge the PR and cut the Autopilot release.
- **Evidence.**
  - 2026-12-12: autopilot#134 merged (https://github.com/jfillman/autopilot/pull/134, 2f7e2e1). Tests cover refused without the file, accepted with it, system roots kept, and the start-up errors; all checks green. Released as gateway-v0.11.0 and gateway-go-v0.7.0.

### SEC-10 · Glidepath's catalog trusts a named CA for its Clearance URL
<!-- pkg status=done wave=H2 -->

- **Repos.** `glidepath`.
- **Depends on.** None. Decided by James on 2026-12-11 (A-28 a).
- **Build.**
  - Add `agentGates.clearanceCAConfigMap` (default empty) and `agentGates.clearanceCAKey` (default `ca.crt`) to the
    `glidepath-catalog` chart. The value names a ConfigMap present in every app's `-cicd` namespace. Apron's
    trust-manager Bundle is such a ConfigMap, because it targets all namespaces.
  - When it is set, every catalog Task and StepAction that calls `agentGates.clearanceUrl`, and so `CLEARANCE_URL`,
    mounts the ConfigMap read-only and gives the file to those curl calls with `--cacert`. Today these are
    `clearance-gate`, `agent-definitions`, `agent-release`, `classify-change` and the `lib/protection.sh` and
    `lib/release-source.sh` helpers; grep for `CLEARANCE_URL` to find them all. Calls to other hosts keep the
    system roots.
  - Unset, the rendered catalog is unchanged.
  - Document both values in the chart's values file and the admin docs.
- **Done when.**
  - `helm template` with the value unset is byte-identical to `main`.
  - With the value set, every Clearance-calling Task and StepAction has the volume and mount, and no other does.
  - A test runs one of the curl calls against an https server with a test-CA certificate, and it succeeds only with
    the file.
  - `catalog-ci` passes.
- **Rollout.** Merge to glidepath `main`. Glidepath cuts no catalog release; Apron pins `versions.glidepath: main`, so
  SEC-11 picks the merge up. Done once a byte-identical default `helm template` against the previous `main` is
  recorded (decided by the Hangar architect, 2026-12-12, M-62 a).
- **User steps.** None.
- **Evidence.**
  - 2026-12-12: glidepath#327 merged (https://github.com/jfillman/glidepath/pull/327, a1366fa); catalog-ci green on it, and it runs `charts/glidepath-catalog/tests/clearance_ca_test.py`: `test_set_mounts_exactly_the_clearance_callers` and `test_every_clearance_curl_has_the_file_and_no_other_does` (item 2) and `test_curl_trusts_the_ca_only_with_the_file` (item 3). Item 1: `helm template` of `charts/glidepath-catalog` with `tests/values.example.yaml`, the CA value unset, is byte-identical at a1366fa^ and a1366fa (26,220 lines, 110 objects; also with `agentGates.clearanceUrl` set to an https URL), checked 2026-12-12.
  - Release: Glidepath cuts no catalog release tags; Apron pins `versions.glidepath: main`, so the merge is what SEC-11 picks up. The Rollout and User-steps lines were amended to match (M-62 a).

### SEC-11 · Apron defaults Autopilot and Glidepath to https Clearance URLs
<!-- pkg status=done wave=H2 -->

- **Repos.** `apron`.
- **Depends on.** SEC-9 released, SEC-10 merged to glidepath `main`, and SEC-3c. Changing a default is a public contract change, which James
  approved for these components on 2026-12-10 (A-26 a) and 2026-12-11 (A-28 a).
- **Build.**
  - Pin the Autopilot release that carries SEC-9. Apron keeps `versions.glidepath: main`, which carries SEC-10.
  - Where `clearance.tls.enabled` is true, which is the default after SEC-3c:
    - Default the gateway's and read API's `CLEARANCE_CORE_URL` and `CLEARANCE_API_URL` to the https 8443 URLs.
    - Mount the cluster CA ConfigMap as `CLEARANCE_CA_FILE`, replacing SEC-3c's opt-in `SSL_CERT_FILE` mount.
    - Drop the http allowance (`CLEARANCE_API_ALLOW_HTTP`).
    - Default the Glidepath catalog's `agentGates.clearanceUrl` to https, with `agentGates.clearanceCAConfigMap` set
      to the cluster CA's ConfigMap.
  - Keep `autopilot.gateway.clearanceCoreURL`, `clearanceApiURL` and `clearanceCAConfigMap` as overrides.
  - The release notes name each default change and the values that restore http.
- **Done when.**
  - `bash tests/run.sh` passes, and a default render has no `http://` Clearance URL anywhere. This completes SEC-3c's
    own check, which SEC-3c met for Clearance's clients only.
  - On hangar-dev, the Autopilot gateway and one gated pipeline run reach Clearance on 8443, shown by the core's
    connection log or a NetworkPolicy log.
- **Rollout.** Apron release, then the hangar-dev render, then the hangar-prod render.
- **User steps.** Merge the Apron PR and the two lab render PRs.
- **Evidence.**
  - 2026-12-12: apron#380 open (https://github.com/jfillman/apron/pull/380): https 8443 defaults with `hangar-cluster-ca`; `bash tests/run.sh` passes and a default render has no `http://` Clearance URL. Review fix in progress: a check.py floor of gateway-go-v0.7.0.
  - 2026-12-13, live on the dev lab cluster. Gated pipeline run: a probe PR on the flight-api gitops repo (closed unmerged; https://github.com/jfillman/gitops-flight-api/pull/63) ran `clearance-gate`. Its register step used `https://clearance-core.clearance-system.svc:8443`, and the core logged `POST /v1/clearances` 200 from the gate's own account (tier 0, cleared by policy). Gateway: its `CLEARANCE_CORE_URL` is the https 8443 URL with no http allowance, and its start-up publish to the core succeeded. Caveat on the done-when's wording: the core's request log has no port or TLS field, and no NetworkPolicy log is enabled. The proof is the caller's configured https URL plus the core's matching 200, not a connection log. The owner accepted this as the proof on 2026-12-13: done.

### SEC-12 · Dex client secrets can be rotated through the platform
<!-- pkg status=done wave=H2 -->

- **Repos.** `airframe` (function-dex, the Dex component's XRD, docs).
- **Depends on.** James approves the new XRD field (it is a public contract). Added 2026-12-14 from A-43 (a).
- **Build.** In attach mode, function-dex adopts the secret the Dex server already holds and never calls
  `DeleteClient`, so an app's Dex client secret cannot be rotated (airframe#163). Add an explicit trigger:
  - A `rotation` integer in the Dex component's spec, default 0, documented in the XRD schema.
  - When it differs from the value function-dex last acted on (kept in the composite's status), function-dex calls
    `DeleteClient`, then `CreateClient` with a newly generated secret, writes the new secret to the
    `<name>-oauth-credentials` Secret, and records the value it acted on.
  - The outcome is reported in the ComponentReady condition. A failure leaves the recorded value unchanged, so the next
    reconcile retries.
  - `docs/user/dex-check-ride-credentials.md` gains a "Rotating the client secret" section.
- **Done when.**
  - function-dex tests show: an unchanged counter makes no admin call; a raised counter makes `DeleteClient` then
    `CreateClient` with a different secret and records the counter; a failed `DeleteClient` leaves the counter
    unrecorded.
  - On hangar-dev: raising `rotation` on one app changes the client secret in Dex, the app's credentials Secret and
    the CI namespace's copy, and the app still signs in.
- **Rollout.** Airframe release, then the lab pins.
- **User steps.** Approve the XRD field; merge the PRs.
- **Evidence.**
  - airframe#167 merged (https://github.com/jfillman/airframe/pull/167), released as v0.3.181 with function-dex v0.1.14; pinned by apron#398 (https://github.com/jfillman/apron/pull/398).
  - hangar-dev: gitops-hangar-dev#264 merged (https://github.com/jfillman/gitops-hangar-dev/pull/264), live 2026-12-15 11:21 PDT; all four Dex resources Ready and nothing rotated by the upgrade.
  - Rotation: PASS, 2026-12-15. flight-api#54 (https://github.com/jfillman/flight-api/pull/54) raised `rotation` from 0 to 1 at 12:19:20 PDT. By 12:21:26 PDT `observedRotation` was 1, and the app's credentials Secret and the CI namespace's copy had both changed and were equal (compared by hash). Dex answered a token request with the old secret 401 `invalid_client`, and one with the new secret 200. The next check ride used the new copy and passed, 6 of 6.
  - The app after a restart: the flight-api pod running since 12:36 PDT, after the rotation, holds the current secret (its hash equals both Secrets'). At 12:37 PDT a check ride fetched a Dex token with the new secret and this pod accepted it on `/api/flights`, which refuses a caller without a token; 6 of 6 passed. That is how a client signs in to flight-api: it has no browser sign-in.
  - Known limit: a running pod reads the secret at start, so the app holds the refused secret until its pod restarts (airframe#168, https://github.com/jfillman/airframe/issues/168).
  - hangar-prod: gitops-hangar-prod#103 merged 2026-12-15 15:09 PDT; function-dex v0.1.14 is installed and healthy there. Rotation was not tried on hangar-prod.

### SEC-13 · https for every platform host on the gateway
<!-- pkg status=not-started wave=H2 -->

- **Repos.** `apron`, one pull request. Then the two lab clusters' repositories, and the portal's own.
- **Depends on.** SEC-7, whose gateway certificate and `clusterCA.trustedCAs` this extends. Added 2026-12-25 from A-82 (a).
- **Build.** Today the gateway has https listeners for Clearance's hosts only. Offer https for the other platform hosts
  as well, so that a caller on another cluster never needs plain http.
  - In `apron`: one `cluster.yaml` key, off when unset, that adds an https listener for the platform's hosts, with a
    certificate from the cluster's issuer. It works on a cluster with Clearance and on one without. The hosts are
    glidepath-api, argocd-apps, the two Autopilot hosts, MinIO's S3 host, Rekor, and Clearance's witness. One
    listener for the wildcard host of the cluster's domain, with one certificate, is intended. Routes that name no
    listener, Grafana's or Infisical's for example, then answer over https too. Clearance's existing listeners keep
    working as they are.
  - The http listeners stay, and nothing redirects. A caller moves when its own address changes.
  - The hop behind the gateway, inside the cluster, is not part of this card. The worker reports to the architect how it
    stands, and not in the pull request.
  - The callers' addresses are configuration, so they change in the clusters' and the portal's repositories.
  - **Before the portal's addresses change**, find out for each one whether only the server calls it, or whether the
    portal also shows it to a browser as a link. A browser does not trust the cluster's CA. If one setting serves both
    uses, stop and ask the architect.
  - **The witness.** The core's witness address, its egress port, and the CA it trusts change together. Its host's
    https is proven from the core's cluster before that change.
- **Done when.**
  - `bash tests/run.sh` passes. Its cases show: unset renders the same, byte for byte; set renders the listener, the
    certificate and every host above; a cluster without Clearance renders too.
  - On both lab clusters, each host answers over https with a certificate that verifies against the cluster CA.
  - Every server-side address of another cluster in the portal's settings is https. A sign-in, a release page, an
    Argo CD sync, a break-glass recording and an Autopilot page each work once through the portal.
  - The core reports its witness `ok` over https, and its ledger `checkpointing`.
  - No setting on either cluster holds an http address for one of these hosts on the other cluster, checked in the
    running portal, core and agents.
- **Rollout.** Apron, then hangar-dev's gateway, then hangar-prod's, then the portal's addresses, then the witness.
  Each step is undone by reverting its own change, because http stays available. A tier 3 change can wait while the
  witness's address changes, so do that step when no release is waiting.
- **User steps.** Merge the renders, the portal's release and the witness change.

## Work packages, OPS-series: operations {#work-packages-ops}

Each card here comes from a failure seen in the lab that stalled something without telling anyone.

### OPS-1 · Retire the bootstrap repo credential, and refuse duplicate prefixes
<!-- pkg status=done wave=H1 -->

- **Repos.** `apron`.
- **Depends on.** None.
- **Build.** Closes apron#339.
  - `apron up` asks for a bootstrap Secret, `argocd/argocd-repo-creds-<owner>`, holding a token. Once
    `github-app-repo-creds` is Ready, nothing removes the bootstrap Secret, and Argo CD then holds two repo-creds
    for the same URL prefix with no defined winner.
  - Add a post-step to `apron up`, and to the after-up document for clusters already running: wait for the
    ExternalSecret `github-app-repo-creds` to be Ready, check that Argo CD can list a private repository with it,
    then delete the bootstrap Secret.
  - Add an install check that fails when two repo-creds Secrets in one Argo CD namespace share a URL.
- **Done when.**
  - `bash tests/run.sh` passes. A test fails if the post-step deletes before the App credential is Ready.
  - The fresh-cluster test ends with one repo-creds Secret per Argo CD namespace.
  - The install check fails on a cluster given a second Secret with the same URL.
- **Rollout.** Apron release. The lab clusters already had the bootstrap Secret removed by hand on 2026-12-08.
- **User steps.** None.
- **Evidence.**
- Live state on both lab clusters, 2026-12-08: exactly one repo-creds Secret (`github-app-repo-creds`) in each of the `argocd` and `argocd-apps` namespaces; the bootstrap Secret is retired.
  - Delivered by apron#341 (merge 4db1608), closing apron#339. All checks passed on the PR, including the fresh-cluster job: https://github.com/jfillman/apron/actions/runs/48072262806.
  - Tests: case `repo-creds-retire` (`tests/cases/67-repo-creds-retire.sh`) re-run here, exit 0: the install check fails on a second Secret with the same URL (9 tests, `tests/repo-creds/test_check_repo_creds.py`), the App-only access check (10 tests), and `tests/cli/test_retire.sh` (10 passed). `test_retire.sh` asserts the order wait for Ready, then the App-only read, then the delete, and that nothing is deleted when the ExternalSecret is not Ready or the repository cannot be read with the App credential alone (the PR body records 3 of 5 scenarios failing when the wait and check are removed).
  - Fresh-cluster test: step 6c runs `hack/check_repo_creds.py --max-per-namespace 1` and fails the job otherwise. The fresh-cluster workflow is green on main (a5bb2e0): https://github.com/jfillman/apron/actions/runs/48163398963. That cluster has no real secret store, so the App credential never becomes Ready there. It shows one repo-creds Secret per namespace, not the retirement itself. The retirement's real-Argo-CD read was exercised only with a fake `argocd` in tests and is shown live only by the 2026-12-08 hand removal above.

### OPS-2 · An expired release approval raises an alert
<!-- pkg status=done wave=H2 -->

- **Repos.** `apron`.
- **Depends on.** Q2: confirm that the alert relay on each lab cluster is running. Prod had observability reduced on
  2026-12-06 (A-12).
- **Build.**
  - When the gate's wait Job ends with "still holding after 24h; nothing was applied", the Argo CD Application keeps
    a `SyncError` and is never retried.
  - Add a PrometheusRule next to apron's existing Argo CD sync alerts. It fires when a gated Application has had a
    failed sync for more than one hour, and its labels carry the Application name and the target revision.
  - Add a section to apron's operations document: how to see the held change, and how to retry (approve, then
    sync).
  - Do not change the gate's behaviour. An expired approval applies nothing, as designed.
- **Done when.**
  - `bash tests/run.sh` passes, with a rule unit test (`promtool test rules`) for firing and not firing.
  - On hangar-dev, a test change left unapproved past its timeout raises the alert in the relay.
- **Rollout.** Apron release, then the lab clusters.
- **User steps.** None beyond merging the renders.
- **Evidence.**
  - apron#356 merged (https://github.com/jfillman/apron/pull/356): ArgoCDSyncFailed fires when an Application's last sync has failed for over an hour; promtool test in CI; 'A held change' section in docs/sync-policies.md. Q2: the alert path runs on hangar-dev; hangar-prod has no Prometheus since 2026-12-06, so the alert cannot fire there. Live check pending.
  - 2026-12-14: PASS on hangar-dev. A gated test change left unapproved for 24 hours ended its wait Job with "still holding after 24h0m0s; nothing was applied", and its sync failed. An hour and five minutes later Alertmanager showed ArgoCDSyncFailed active for that Application (phase Failed). Clearance logged no decision on the change. This supersedes "Live check pending" above. One gap remains: Alertmanager on the lab cluster sends every alert to its `null` receiver, so the alert is visible in the relay but nobody is notified.
  - Done (2026-12-14, PDT): both Done-when items are met. Item 1: apron's test workflow, which runs `bash tests/run.sh` (with the promtool rule test), passed on the apron#356 merge commit ad578c6 (https://github.com/jfillman/apron/actions/runs/48623893449). Item 2: the alert raised in the relay on hangar-dev, above. The `null` receiver is outside this card: OPS-2 asks for the alert in the relay, not for a notification.

### OPS-3 · Tekton webhook survives a pod restart
<!-- pkg status=done wave=H1 -->

- **Repos.** `apron`.
- **Depends on.** None.
- **Build.**
  - The Tekton Pipelines webhook runs one replica with `failurePolicy: Fail`. While it restarts, every PipelineRun
    creation is refused, and builds fail (I-7). The Tekton operator ignores probe overrides, so do not try to fix
    the probes.
  - In `templates/50-glidepath/tekton-operator/tektonconfig.yaml`, set the webhook's replicas (or its HPA minimum) to
    2 through the TektonConfig options the operator supports.
  - Add a PodDisruptionBudget with `minAvailable: 1`.
  - Check the operator version's documentation for the supported field, and cite it in the PR.
- **Done when.**
  - `bash tests/run.sh` passes.
  - On hangar-dev, two webhook pods run. Deleting one while a PipelineRun is created does not refuse the creation.
- **Rollout.** Apron release, then the lab clusters.
- **User steps.** None.
- **Evidence.**
- Render merged as gitops-hangar-dev#231 (cbb67e4).
  - Live check on hangar-dev, 2026-12-08 21:48Z: the `tekton-pipelines-webhook` HPA has minReplicas 2, the PDB has minAvailable 1, and 2 pods are ready. One webhook pod was deleted, and all 20 server-side dry-run PipelineRun creates were admitted while it terminated.
  - Tests: apron#340 (merge 54279b0) adds case `tekton-webhook-ha`, which renders the lab and eks profiles and asserts HPA `minReplicas` 2 and a PDB with `minAvailable` 1. Re-run here, exit 0. The PR's CI is green, including the full `run` job: https://github.com/jfillman/apron/actions/runs/47997647587.
  - Operator documentation, cited in the PR body: tektoncd/operator v0.81.0 `docs/TektonConfig.md`, "Additional fields as `options`" and "HorizontalPodAutoscalers" (`spec.minReplicas`, `spec.maxReplicas`). Probes are not touched because the operator ignores probe overrides.

### OPS-4 · Fresh clusters come up in sync: catalog drift and the broker deadline
<!-- pkg status=done wave=H1 -->

- **Repos.** `apron`, and `glidepath` if the broker cause is in its chart. That could make two PRs; the manager
  splits the card if it does.
- **Depends on.** None.
- **Build.**
  - I-98: find which fields Tekton defaults on the catalog's objects. Diff the live object against the rendered one
    on a fresh cluster. Add a narrow `ignoreDifferences` for exactly those fields to
    `templates/50-glidepath/glidepath-catalog/application.yaml`.
  - I-99: on a fresh cluster, find why `cdevents-broker-auth` misses its progress deadline (describe and logs). Fix
    the cause, not the deadline, unless the cause is a slow first start; then raise the deadline with the measured
    start time in a comment.
- **Done when.** The fresh-cluster test ends with `glidepath-catalog` Synced and `cdevents-broker-auth` Available,
  three runs in a row.
- **Rollout.** Apron or glidepath release.
- **User steps.** None.
- **Evidence.**
  - 2026-12-10: apron#343 merged (https://github.com/jfillman/apron/pull/343). Not yet done: the three runs cited for step 6b (https://github.com/jfillman/apron/actions/runs/48017855851, https://github.com/jfillman/apron/actions/runs/48030347274, https://github.com/jfillman/apron/actions/runs/48042859774) each ended in failure overall, because the step 6 gate timed out with other apps still failing. The done condition (three runs in a row with `glidepath-catalog` Synced and `cdevents-broker-auth` Available) is not yet shown.
  - 2026-12-12 (I-8): apron#377 and apron#378 merged; apron#373 (timeouts and port retry) and apron#379 (slim fresh-cluster profile) in the merge queue. Three dispatched runs on #379 succeeded: https://github.com/jfillman/apron/actions/runs/48980018500, https://github.com/jfillman/apron/actions/runs/48980041517, https://github.com/jfillman/apron/actions/runs/48986492562.
  - 2026-12-13 (I-8 closed): done. Three full fresh-cluster runs in a row on main since the fix set, each with every step of both jobs passing (the positive run ends with every app Synced and Healthy, `glidepath-catalog` and `cdevents-broker-auth` included): the nightly runs https://github.com/jfillman/apron/actions/runs/49020389591 and https://github.com/jfillman/apron/actions/runs/49153778294, and the dispatched run https://github.com/jfillman/apron/actions/runs/49159259814. Runs that skipped the positive job (path filter) are not counted.

### OPS-5 · Promote retries a transient broker failure
<!-- pkg status=done wave=H1 -->

- **Repos.** `glidepath`.
- **Depends on.** None.
- **Build.** The promote task fails the release when the token broker answers with a connection error or a 5xx, even
  when the broker recovers seconds later (I-54). Add a bounded retry to the broker call: three attempts, exponential
  backoff from 2s, retrying only on connection errors and 5xx. A 4xx fails at once.
- **Done when.** A unit or task test covers three cases: a broker that fails twice then succeeds (promote passes), one
  that always fails (promote fails after three attempts), and a 4xx (fails at once).
- **Rollout.** Glidepath release; apps get it with the catalog pin.
- **User steps.** None.
- **Evidence.**
- Live check 2026-12-08: PASS. The hangar-dev `glidepath-catalog` application was Synced at a revision containing the fix (e4e37be).
  - Tests: glidepath#314 extends `charts/glidepath-catalog/tests/promote_test.sh` with scripted-broker cases: `broker-flaky` (connection error, 503, then 200: promote passes after 3 calls), `broker-down` (connection error always: fails after 3 attempts, reason says "after 3 attempts"), `broker-5xx` (502 always: fails after 3 attempts), and `broker-4xx` (403: fails after 1 call, reason "refused a dispatch token"). Re-run here at main, prints `ok`, exit 0. The PR body records the cases failing with the attempt limit set to 1. catalog-ci runs the test and is green on main: https://github.com/jfillman/glidepath/actions/runs/48189952556.

### OPS-7 · clearance-gate never registers a change before the other gates finish
<!-- pkg status=done wave=H2 -->

- **Repos.** `glidepath` (catalog: the clearance-gate Pipeline's `wait-checks` and register steps).
- **Depends on.** None. Added 2026-12-14 from A-43 (a). The gate orchestration spec replaces this wait later (its
  GO-3 starts clearance-gate last); this card is the fix until then.
- **Build.** Under the Repository's `concurrency_limit`, clearance-gate can start while other gates are still queued
  behind it. `wait-checks` then ends `stalled` or `timeout`, the change is registered with `ci=pending`, and Clearance
  holds it at tier 2; a later `/retest` re-registers the same change id and the tier stays 2 (glidepath#335).
  - When `wait-checks` ends `stalled`, `timeout` or `incomplete`, clearance-gate does not register. It fails its
    check with a reason that names the checks still pending and says to comment `/retest clearance-gate` once they
    finish.
  - A queued check (not started) does not count toward `stalled`; only a started check with no change does.
  - Registration happens only when `wait-checks` ends `complete`, so the first registration of a change carries the
    final `ci` value.
- **Done when.**
  - Catalog tests cover: `complete` registers; `stalled`, `timeout` and `incomplete` do not register and fail with the
    reason; a queued check does not trip `stalled`.
  - On hangar-dev: one image-bump release PR on a gated app, with the lab's concurrency limit of 3, either clears at
    tier 1 or fails clearance-gate without registering, and after `/retest clearance-gate` clears at tier 1 by policy
    with no person in Tower. One PR only: do not open several on the lab at once.
- **Rollout.** Glidepath release, then the catalog pin.
- **User steps.** Merge the PRs.
- **Evidence.**
  - glidepath#345 merged (https://github.com/jfillman/glidepath/pull/345), live on hangar-dev 2026-12-14 23:26 PDT.
  - First half: PASS, 2026-12-15. On the flight-api release PR gitops-flight-api#69, with the concurrency limit of 3, clearance-gate started while seven other gates were queued. It failed in under two minutes with "not registered, other checks have not finished", named the seven, and registered nothing with Clearance.
  - Second half: PASS, 2026-12-15. After the change request was approved, the itsm gate and then clearance-gate were retested on the same PR. Clearance cleared it at tier 1 by policy at 15:38 PDT, with no person in Tower. The PR merged at 15:59 PDT and hangar-prod was Healthy on the new image by 16:02 PDT.
  - Found in those runs, since fixed: `wait-checks` did not wait in either one. Its `kubectl --request-timeout` call failed in a pod, so it took the no-wait fallback. That was safe (nothing registered early), but a gate that started early then needed a `/retest`. glidepath#361 (https://github.com/jfillman/glidepath/pull/361) fixed it; the run below shows the wait.
  - Seen waiting, 2026-12-16: on gitops-flight-api#72 (https://github.com/jfillman/gitops-flight-api/pull/72) the gate waited 732 seconds, until every other check had ended, and only then registered the release. glidepath#361 was live by then.

## Work packages, CON-series: contracts {#work-packages-con}

Autopilot keeps its own copies of Airframe's rule ids, because Airframe's published contract does not carry them. This
series makes Airframe publish them, so that autopilot no longer copies them.

### CON-1 · Airframe publishes its rules in the contract
<!-- pkg status=done wave=H1 -->

- **Repos.** `airframe`.
- **Depends on.** James's approval. This adds a top-level key to a published contract. It is additive, but it is a
  public contract.
- **Build.** In `tools/gen_contract.py` (and `tools/contract.py`), emit a `rules` section in
  `contract/airframe-contract.json`. It maps each rule id to its title and description, taken from where
  `tools/airframe-validate` and `tools/deadend_rules.py` define them. Update the JSON schema for
  `airframe-contract/v1` with the new optional key, and regenerate the contract.
- **Done when.**
  - CI's contract freshness check passes.
  - The schema validates the new file.
  - Every rule id that the validator can emit appears in `rules`, enforced by a test.
- **Rollout.** Airframe release.
- **User steps.** Approve the contract change.
- **Evidence.**
- airframe v0.3.180 is the airframe#159 merge commit (071f961). It is pinned by apron#344, rendered to both lab repos, and Synced and Healthy on hangar-dev (`airframe-service-catalog`) and on hangar-prod (manual sync at 2026-12-08 22:17Z).
  - Done when, all three: `tools/gen_contract.py --check` (contract freshness) and `tools/test_rule_catalog.py` are steps of airframe-chart-ci, green on the merge commit: https://github.com/jfillman/airframe/actions/runs/48002292163. Re-run here at 071f961: `gen_contract.py --check` ok, and `test_rule_catalog.py` ok with 15 validator rule ids all in the catalog and the contract. That test also validates the contract against the new `contract/airframe-contract.schema.json` (with `rules` and without it, since the key is optional) and collects rule ids from `tools/airframe-validate` and `tools/deadend_rules.py` rather than from a hand list.
  - Approval: the PR body states that the owner approved the contract change (A-1 option a). That record is on the architect board, which was not read here.

### CON-2 · Autopilot reads Airframe's rules from the contract
<!-- pkg status=done wave=H2 -->

- **Repos.** `autopilot`.
- **Depends on.** CON-1 released.
- **Build.** Bump the vendored Airframe contract to the release that carries `rules`. Replace `AF_RULES` in
  `src/autopilot/airframe_tools.py` and its Go copy in `gateway/internal/airframe/capabilities.go` with reads from the
  contract. Replace the drift test with one that fails if the contract has no `rules` key.
- **Done when.** Both test suites pass. Explaining a rule id returns the contract's text, and `grep AF_RULES` finds no
  table in either language.
- **Rollout.** Autopilot and gateway release, then the apron pin.
- **User steps.** None.
- **Evidence.**
- apron#345 merged (a5bb2e0): gateway-v0.10.0 pin; the gateway image lines are fixed after drifting at v0.9.1.
  - This is the release pin only. Still to record: the `AF_RULES` tables replaced by contract reads in both languages (this card depends on CON-1 released).
  - 2026-12-13: done. autopilot#132 (https://github.com/jfillman/autopilot/pull/132) replaced both tables with reads of the contract's `rules` (Python `airframe_tools.py`, Go `capabilities.go`), bumped the vendored contract and replaced the drift test with one that fails if the contract has no `rules`. Its pytest and Go gates (`go test -race ./...`) passed. `git grep AF_RULES` on main finds only the changelog line. The dev lab cluster runs the gateway release that contains the change (gateway-go-v0.7.0); the prod lab cluster runs no gateway. Not checked: a live `airframe.explain` call, which needs an authenticated client.

## Work packages, VER-series: verification {#work-packages-ver}

These two cards build nothing. Each runs live checks on merged work and records the result. An item that fails is
reopened on the board as an issue with what was observed. These cards have no pull request; their evidence is the
record on the board's log.

### VER-1 · Glidepath trust and chaining, observed on a release
<!-- pkg status=done wave=H1 -->

- **Repos.** None; the lab clusters and the app gitops repositories, read-only, except the resyncs below.
- **Depends on.** James's approval for the onboarding resync PRs, which are gitops changes.
- **Build.** On hangar-dev:
  - I-52: re-run a test pipeline that has a when-skipped task, and see the release pipeline start.
  - I-62 and W-48: on the next flight-api release, the provenance check counts the app-signed deploy commit and
    lists the older unsigned commits as not counted.
  - W-28 and W-79: resync each app's onboarding. Since glidepath#310 that is `POST /v1/apps/{app}/onboarding/resync`
    on glidepath-api, as a platform admin. It runs a resync PipelineRun that opens a PR on the app's repository (not
    its gitops repository). James makes the admin calls, or gives the manager a platform-admin token for them. Then
    check that a machine-written release-file push
    skips propose-merge-check, and that a hand PR to a gitops repo runs every gate.
  - I-64: a cicd-validate run under load passes within the new timeouts.
  - W-8: checked 2026-12-08. Step 6 had not landed; it is now SEC-5.
- **Done when.** Each item above has a pass or a reopened issue, linked in Evidence.
- **Rollout.** None.
- **User steps.** Merge the resync PRs. Re-apply the guardrail ruleset if W-79's check shows it missing.
- **Evidence.**
- flight-api 2.0.16 released and Healthy on hangar-prod. It needed a second Clearance approval at deploy; the cause is traced in glidepath#319.
  - H2 follow-up (existing series, no new card): glidepath#319, the second approval needed at deploy, is carried here and is to be closed out in H2.
  - Checked 2026-12-08: I-52 PASS. W-28 and W-79 PASS (probe PRs). I-62 and W-48 PASS on the 2.0.16 release.
  - W-8: reopened as SEC-5 (checked 2026-12-08).
  - I-64: PASS (2026-12-10). Six cicd-validate-check runs started together on hangar-dev across two apps all completed; the slowest took 108 s against the 13-minute pipeline and 9-minute task timeouts, with node CPU at 90%.

### VER-2 · Tower, Autopilot and Airframe fixes, observed live
<!-- pkg status=done wave=H1 -->

- **Repos.** None; read-only against the lab clusters and the repositories' releases.
- **Depends on.** The gateway release that carries autopilot#117, for I-40.
- **Build.** Run each of these checks and record the result:
  - I-5: with the Clearance API scaled to zero on hangar-dev for one minute, the Tower plugin shows the outage
    message, not a spinner. This is a live change; ask first.
  - I-21: the next Backstage release PR's image scan passes.
  - W-61 M-6: each of Tower's four fleet views takes its clusters from the registry. (Reworded 2026-12-14 by the Hangar architect, M-75: the old wording said list both clusters, which views without a cluster list cannot do. In Tower's source only Airspace lists every cluster. The Ops Wall and Environments name a cluster only on an item or note, and the Add environment picker lists only the clusters that can run a Flight environment, the upper ones.)
  - I-40: the gateway serves OAuth protected-resource metadata at both paths.
  - W-27: a flight-api test stage gets its check-ride credentials, and a rotation reaches the CI namespace.
  - I-79: one rollout-order hook run on hangar-dev completes and cleans up.
  - I-84: the guardrail ruleset is active on the private gitops repositories.
- **Done when.** Each item has a pass or a reopened issue, linked in Evidence.
- **Rollout.** None.
- **User steps.** Approve the I-5 outage minute.
- **Evidence.**
- I-5: PASS (2026-12-08).
  - I-84: PASS (2026-12-09). `gh api repos/<owner>/<repo>/rulesets` shows an active ruleset on every non-archived `gitops-*` repository (26 of 26); see SEC-6.
  - I-40, partly (superseded by the live PASS below): the merged code serves the protected-resource metadata at all three paths (`/.well-known/oauth-protected-resource/mcp`, the root path, and `/mcp/.well-known/oauth-protected-resource`). `TestAllThreeMetadataPathsAnswer` and `TestTheAdvertised401MetadataURLIsServed` in `gateway/internal/mcpserver/metadata_test.go` pass at autopilot tag gateway-v0.10.0 (re-run here, exit 0); autopilot#117 merged 2026-11-19, and apron pins gateway-v0.10.0. This is not the live observation the item asks for, so I-40 stays pending.
  - I-40: PASS live (2026-12-10). All three protected-resource metadata paths return 200 with JSON on the gateway's http listener.
  - I-79: the rollout-order hook ran on 2026-12-10 but hit its deadline because the Clearance agent was crash-looping under node load; to re-check.
  - I-79: PASS (2026-12-10, about 21:19 UTC): the rollout-order hook completed and cleaned up.
  - W-61 M-6: PASS (2026-12-13), checked in Tower by the owner. The Ops Wall shows no "cluster is not registered" item. Airspace's Cluster chips list both lab clusters. The flight-api Environments tab shows no unregistered-cluster note. Add environment's Cluster picker offers the registered upper cluster. Only Airspace shows both cluster names. The other three views show that the registry is their source in other ways: no unregistered-cluster warning for either cluster, and the upper cluster offered from the registry.
  - W-27, test stage: PASS (2026-12-14, on the flight-api af15eeb release). The test stage found `dex-check-ride-credentials` in the CI namespace, and its Testkube check ride passed (6 of 6 JUnit cases). The CI-namespace copy matched the source Secret.
  - W-27, rotation: at first there was no rotation procedure for the Dex check-ride credentials (Hangar architect, M-77; airframe#163). SEC-12 added one, and a rotation was seen end to end on hangar-dev, including the CI namespace's copy.
  - I-21: PASS (2026-12-16). The portal's release PR, gitops-backstage#365 (https://github.com/jfillman/gitops-backstage/pull/365, head 182251b), scanned the new image with 0 HIGH or CRITICAL findings and 0 accepted exceptions.

## Sequencing {#sequencing}

Wave H1 is independent small work plus the verification runs, so a broken assumption shows up early. H2 turns on TLS
and the alert, which need James's approvals and the lab. H3 is the one card that needs a design decision first.

| Wave | Packages | Starts when | Gate at the end |
| --- | --- | --- | --- |
| H1 | SEC-1, SEC-5a, SEC-5b, SEC-6, OPS-1, OPS-3, OPS-4, OPS-5, CON-1, VER-1, VER-2 | The spec is approved | Apron, glidepath and airframe releases carry H1. The lab renders are merged. VER-1 and VER-2 have every item passed or reopened. |
| H2 | SEC-3, SEC-7, SEC-8, SEC-2, SEC-9, SEC-10, SEC-11, SEC-12, SEC-13, OPS-2, OPS-7, CON-2 | H1's apron release is in the lab | On both lab clusters, no Clearance or people-dex link uses plain http, and no other platform link between the two clusters does. A test expiry raised the alert. Autopilot has no rule tables. |
| H3 | SEC-4 | Q1 decided | On hangar-dev, Dex's admin API refuses a client without a certificate, and Dex components still reconcile. |

**Parallel tracks.** SEC and OPS run side by side in apron, one PR each, so they conflict only in tests. CON runs in
airframe, then autopilot. VER is read-only and can start on day one.

**Critical path.** SEC-3a steps 1 to 3, then SEC-7, then SEC-3a step 7 and SEC-2 on hangar-dev, then the same on hangar-prod, then SEC-8 and SEC-3c. SEC-9 and SEC-10 run in parallel with all of that; SEC-11 comes last.

## Cross-cutting rules {#cross-cutting-rules}

- One card, one pull request, branched from `main`, signed off where the repository's CONTRIBUTING.md asks.
- No cluster names, GitHub owners, account ids, hostnames or IP addresses in code, tests, commits or PR text. They
  are configuration.
- A change to a `gitops-*` repository is a PR for James to merge. Never apply to a cluster directly, except the
  read-only checks the card names.
- Hangar uses Clearance only through its published chart, images and documented settings at the pinned version. If a
  card seems to need more, stop and ask the architect on a `needs-architect` issue.
- A public contract change (chart values, XRD fields, the Airframe contract, API endpoints) is called out in the PR
  description, with the value that restores the old behaviour.
- Done means demonstrated. A check that could not be run is named as skipped, with the reason.

## Open questions and risks {#open-questions-and-risks}

| Id | Question or risk | How to settle it |
| --- | --- | --- |
| Q1 | SEC-4: how the function gets its Dex client certificate. | Decided 2026-12-08 (A-17 a): cert-manager, mounted through the DeploymentRuntimeConfig. |
| Q2 | OPS-2 needs an alert relay on each lab cluster. Prod's observability was reduced on 2026-12-06. | Check what runs on prod before OPS-2 starts. If the relay is off on prod, OPS-2 proves itself on dev only and says so. |
| Q3 | The Clearance core's key fetch over https, and whether every 0.64.0 Clearance client honours `CLEARANCE_CA_FILE`. | Asked of the Clearance architect on 2026-12-08. |
| R1 | The TLS rollout can break sign-in or the release gate if a client is missed. The A-17 plan's rollback order is the fallback. Each cluster keeps 8080 open until step 7. | Planned rollout per the A-17 plan; no extra build. |
| R2 | The lab's hangar-prod runs on a laptop and was overloaded on 2026-12-06. Two Tekton webhook replicas and TLS add a little load. | Watch node CPU during H2. |

## Outstanding suggestions and decisions {#outstanding-suggestions-and-decisions}

**Left out of this spec, with where they go:**

| Item | Why it's not here | Where it goes |
| --- | --- | --- |
| W-55 CG-7, propose a config change (glidepath-api, pipeline, Tower action) | Feature work, and a public API change | The next feature spec |
| W-46 slices S3 to S7, handover-window guard | Blocked on I-70 (Clearance) | Next spec, after Clearance answers I-70 |
| W-44, SLO XRs in the environment namespace (the real fix for I-41) | Changes the gateway's xr.request API | The next feature spec |
| Runtime probe agents (M-8) | Needs its own design, probably including Clearance | A design note first |
| Autopilot gateway logs on prod (M-8) | Needs a decision on a log backend for a laptop-sized cluster | An ask to James, then a card |
| A Dex public client for MCP (I-40 follow-up) | Optional; the token helper is the supported path | Suggestion only |
| I-26, I-70, I-88 part 2 | Clearance's own changes | Sent to the Clearance architect, 2026-12-08 |
| W-56 resume note | Stale coordination item | Close on the board |
| I-11, R-2, R-6, I-80, I-2 | Fixed or stale | Closed on the board |
| I-60, hostAliases in prod's render | Lab-only setting, rendered on a lab host as designed | Re-check when prod moves off the laptop |

**Changes since approval** (2026-12-08, architect, from the manager's M-23 and VER-1 findings): SEC-5 added (W-8 step 6
had not landed); VER-1's resync item restated to match glidepath#310; the board link set. Then, from James's answers
the same day (A-17, A-18, and the A-17 plan questions on the manager's board): SEC-4 follows A-17 a; SEC-6 adds
rulesets to every gitops repository; SEC-7 and SEC-8 add the gateway re-encryption and the previous URL that SEC-3
needs. Then SEC-5 restated from A-20 a, and split into SEC-5a (catalog) and SEC-5b (app chart) from A-22 a after the
worker found the two roll out separately. SEC-6: the tenants repositories get the baseline without the pull-request
rule (A-21 a).

**Proposed, not yet accepted** (architect, 2026-12-08, from the manager's M-28):

| Id | Section | Change | Reason | State |
| --- | --- | --- | --- | --- |
| P-1 | OPS-series | Add OPS-6: the fresh-cluster test plants stand-in Infisical values so its step 6 can pass | Step 6 fails on every run, main's nightly included, because Infisical-backed ExternalSecrets have no values on a fresh cluster; a test that is always red hides the next regression | Waiting on James |
