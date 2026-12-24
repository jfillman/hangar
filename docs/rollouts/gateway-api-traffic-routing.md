# Gateway API traffic routing for Argo Rollouts (RO-8 design)

Written 2026-12-24 for package RO-8 of the [Argo Rollouts 1.11 spec](../../specs/argo-rollouts-1-11/spec.md).
This is the design half of RO-8. **No lab spike has been run.** The spike is specified in
[Spike plan](#spike-plan) and runs later on hangar-dev, after RO-3 puts the controller on 1.11.0.
Every claim is marked as verified (with its source) or **Unverified**.

## Summary

| Question | Answer | State |
|---|---|---|
| Does `hangar-gateway` honour weighted `backendRefs`? | The Gateway is served by Traefik v3.7.6 (Gateway API bundle v1.5.1, standard channel). Traefik documents full support for core `HTTPRoute`, and weighted `backendRefs` are core. The plugin's own provider table lists Traefik 3.7.0 with Gateway API 1.5.1 as tested (with plugin 0.13.0). | Version facts verified live. Weight behaviour **Unverified** until the spike. |
| Is plugin v0.18.0 compatible with Argo Rollouts 1.11.0? | Not stated. v0.18.0 builds against the `argo-rollouts` v1.10.0 library (its `go.mod`); its notes name no controller version, and v0.17.0 says only "ping pong requires v1.10.0 or later". Argo Rollouts documents the plugin interface as stable. | **Unverified** until the spike runs on 1.11.0. |
| Does the Traefik-metric analysis still select the right series? | Not as written. Traefik metrics are not enabled today, so the checks pass vacuously. Once enabled, the `service=~` regex needs a per-Service form. | Verified (see [Analysis](#analysis)). Label values **Unverified**. |
| Does Tower need a change? | Mostly no. It already prefers `status.canary.weights` and falls back to the step weight. | Verified in source. |
| Abort | #4900 fixes a deadlock; it is not a general "shift first" feature. Test both the default and the explicit `abortScaleDownDelaySeconds` case. | Verified from the PR text. Behaviour **Unverified** until the spike. |

**Recommendation for decision 8.4:** adopt, as opt-in per app, with boarding-api first, **conditional on the spike
passing** (see [Recommendation](#recommendation-for-decision-84)).

## Current state (verified 2026-12-24)

- `hangar-dev`: Gateway `hangar` in namespace `hangar-gateway`, class `traefik` (controller
  `traefik.io/gateway-controller`), Programmed. Traefik runs as `docker.io/traefik:v3.7.6` with
  `--providers.kubernetesgateway=true`. The Gateway API CRDs are bundle v1.5.1, standard channel.
  `kubectl --context kiac-hangar-dev get gateway,gatewayclass -A`. hangar-prod was not checked here; RO-0 item 6 covers it.
- Traefik has no `--metrics.prometheus` flag and no ServiceMonitor for it was found, so
  `traefik_service_requests_total` does not exist (the airframe analysis templates say the same).
- `argo-rollouts` on hangar-dev is still `quay.io/argoproj/argo-rollouts:v1.9.1`. `argo-rollouts-config` carries no
  `trafficRouterPlugins`.
- The vendored apron `install.yaml` (`templates/10-crds-operators/argo-rollouts/install.yaml`) has no rule for
  `gateway.networking.k8s.io` in the controller ClusterRole. The plugin needs one (see below).
- Airframe `airframe-application` renders one Service `<app>` (plus `<app>-preview` for blueGreen) and an optional
  `HTTPRoute` `<app>` with one `backendRef` to `<app>` and no weights. The Rollout canary strategy sets neither
  `stableService`, `canaryService` nor `trafficRouting`. Today `setWeight` is therefore a pod ratio.
- Nodes: hangar-dev is arm64, hangar-prod is amd64 (the spec and memory notes say so; dev arch seen in `kubectl get nodes`).

## Plugin loading

The controller reads `trafficRouterPlugins` from `argo-rollouts-config` and, for an `http(s)` location, downloads the
binary at start (Argo Rollouts docs, `features/traffic-management/plugins.md`, verified). Facts from those docs that
drive the design:

1. **The controller will not start if the plugin cannot be downloaded or found.** A GitHub outage during any
   controller restart stops every Rollout on the cluster, not only opted-in apps. The docs recommend HA as a partial mitigation.
2. The config has an optional `sha256` and optional `headersFrom` (a Secret for download headers).
3. The location has no architecture templating. `gatewayapi-plugin-linux-arm64` and `-amd64` are separate assets, so a
   single ConfigMap cannot serve both clusters. The per-cluster version value RO-3 introduces in apron must also carry the arch.
4. `location` also accepts `file://`, which is what the init-container method uses.

Plugin v0.18.0 release assets and their published digests (from the GitHub release API):

| Asset | sha256 |
|---|---|
| `gatewayapi-plugin-linux-amd64` | `b18ffefd53416f3c630d655e938fdf5b5b38bbf724326e20a124556bb134720d` |
| `gatewayapi-plugin-linux-arm64` | `bf1a49a6bc052d4f1ad68b347bd0c365895f3d10cbe95b04f0ec015a558bf44a` |

The plugin also publishes a container image (`ghcr.io/argoproj-labs/rollouts-plugin-trafficrouter-gatewayapi:<tag>`,
ARM and x86, from v0.4.1 on, per its installation docs).

### Options

| | A. HTTP download + `sha256` | B. Init container from a mirrored image, `file://` |
|---|---|---|
| Startup egress | Controller needs egress to the download host on every start | None beyond the image pull the cluster already does |
| Outage risk | Host down + controller restart = controller down | Same as any image pull (node cache helps) |
| Integrity | `sha256` per arch | Image pinned by digest (multi-arch index digest) |
| Multi-arch | Two URLs and two checksums, chosen per cluster | One index digest serves both |
| Change to apron | One ConfigMap key (plus RBAC) | A patch to the vendored Deployment: init container, `emptyDir`, volume mount. One more local edit to re-apply at each re-vendor (RO-0 item 7 list) |
| Mirror Hangar controls | A release asset copied to a Hangar-controlled URL (host to be chosen) | The plugin image copied by digest into Hangar's registry (which one: **Unverified**; RO-0 does not answer it) |

**Recommendation:** use A for the spike only (smallest change, easy to remove). For production use B, with the image
mirrored into a registry Hangar controls and referenced by digest, because it removes the startup-download failure
mode that would otherwise hit every app. Whether B's init container conflicts with the controller's
`readOnlyRootFilesystem` or its plugin directory is **Unverified**; the spike tests only option A and does not check it.

**Egress plan.** With B there is no new egress. With A, the controller namespace needs egress to the chosen host; no
NetworkPolicy was found in the `argo-rollouts` namespace (the `kubectl get netpol -A` check found none for it), so today nothing blocks it, and
a future default-deny must allow the host.

**RBAC.** Add to the controller ClusterRole (from the plugin's installation docs):
`services: get`; `httproutes, grpcroutes` in `gateway.networking.k8s.io`: `get, list, update, patch`. Add TCP/TLS
routes only if used (not planned). This is another local edit to the vendored `install.yaml`.

## Gateway support

- Traefik's master-branch docs state support for Gateway API v1.7.0; the cluster CRDs are v1.5.1 (whether v3.7.6 targets that version: **Unverified**), and the
  docs state full support for core `HTTPRoute`. `backendRefs[].weight` is a core field.
- The plugin repository's provider table lists "Traefik 3.7.0, Gateway API 1.5.1, plugin 0.13.0, with an example".
  Hangar's versions are close but not identical (Traefik 3.7.6; plugin would be 0.18.0).
- A plugin v0.18.0 note matters if header routing is ever used: Traefik evaluates `RegularExpression` header matches
  unanchored; 0.18.0 now escapes and anchors prefixes. Hangar does not use `setHeaderRoute`, so no action.
- **Unverified until the spike:** that Traefik turns two weighted `backendRef`s into a proportional split (not 50/50 or
  pod-ratio) when the weights are 90/10, and how Traefik names the resulting services in its metrics.

## Chart changes in `airframe-application`

Off by default. A new key `rollout.trafficRouting.gatewayAPI` (the spec's name):

```yaml
rollout:
  strategy: canary
  trafficRouting:
    gatewayAPI:
      enabled: false        # default; an app that does not set it renders byte-for-byte as today
      # maxTrafficWeight: 100   # passthrough, see #4924/#4923 and plugin v0.17.0 notes
httpRoute:
  enabled: true             # required when gatewayAPI.enabled
```

When `enabled: true` and `strategy: canary`:

| Resource | Change |
|---|---|
| Services | Add `<app>-stable` and `<app>-canary` (same ports, same selector; the controller injects `rollouts-pod-template-hash` into each selector). Keep `<app>`. |
| Rollout | `strategy.canary.stableService: <app>-stable`, `canaryService: <app>-canary`, `trafficRouting.plugins["argoproj-labs/gatewayAPI"] = {httpRoute: <app>, namespace: <app namespace>}`. Existing `steps`, `analysis` and `maxSurge` are unchanged. |
| HTTPRoute | `backendRefs` become `<app>-stable` weight 100 and `<app>-canary` weight 0. The plugin rewrites the weights during a rollout. |

Render-time guards, following the chart's existing `fail` style:

- `gatewayAPI.enabled` without `httpRoute.enabled` fails (nothing to route).
- `gatewayAPI.enabled` with `strategy: blueGreen` fails (the combination is not designed; see #5238 below).
- `rollout.blueGreen` is already rejected for canary; no change there.

Points the implementation (RO-9) must settle:

1. **The plain `<app>` Service.** It selects all pods, so in-cluster callers that bypass the Gateway still get the
   pod ratio, not the weight. Keep it (callers depend on it) and document it. Whether any internal caller uses it for
   an opted-in app is **Unverified**; RO-9 checks per app.
2. **Argo CD will fight the plugin.** The plugin edits `HTTPRoute.spec.rules[].backendRefs[].weight`, so a self-healing
   Application would reset it. The Application needs `ignoreDifferences` on those fields (and `RespectIgnoreDifferences`
   if sync options are used). How Hangar's per-app Applications are generated, and so where that goes: **Unverified**.
3. **Values schema.** `values.schema.json` already has an `httpRoute` object; add the new key there, and Tower's Config
   tab only if it should be editable.
4. **Empty render diff.** The done-when for RO-9 (apps that have not opted in render unchanged) needs a render test
   that diffs a set of existing values files before and after.

## Analysis

Today `success-rate-check`, `error-rate-check` and `latency-check` select with:

```
traefik_service_requests_total{service=~".*{{args.namespace}}.*{{args.app}}.*|{{args.service-regex}}", ...}
```

(source: `analysis/success-rate-check.yaml` in airframe). Findings:

1. **The checks are vacuous today.** Traefik exposes no Prometheus metrics (no `--metrics.prometheus` flag, no
   ServiceMonitor), the series do not exist, and the success condition `len(result) == 0 || ...` passes on an empty
   result. Turning on traffic routing without first enabling Traefik metrics would give an automated canary that
   checks nothing. Enabling the metrics (Traefik entrypoint/service labels on, a ServiceMonitor in apron) is a
   prerequisite, and belongs in RO-9 or an apron package before any opted-in app gates on analysis. This is the biggest
   hidden cost.
2. **Series per Service.** Traefik names Gateway API services after the route and backend. With weighted backends it
   is expected to emit series for each backend and possibly for the weighted wrapper; the exact `service` label values
   are **Unverified**. The existing regex would match every one of them, so canary and stable traffic would be summed
   together and a bad canary at 10% would be diluted by 90% good stable traffic.
3. **Design.** Add a `canary-only` argument (or a narrower `service-regex` default). Narrowing `service-regex` alone is
   not enough, because the first branch of the `|` above still matches both stable and canary services. When canary-only
   analysis is selected, replace that first branch too, so the whole selector matches only the `<app>-canary` backend,
   and compute the ratio on that series. The spike records the real label values (the query in the spike plan)
   so the regex is written from evidence, not from this document.
4. At low weights the canary series has few samples (at 10% of a low-traffic app, a 2m window may hold only a handful of
   requests). Keep the vacuous-pass behaviour in mind: add a minimum-request-count metric so "no traffic" fails or
   holds instead of passing.

## Tower

Verified in `tower/src/useRolloutTopology.ts`: the topology already reads `rollout.status.canary.weights.canary.weight`
and only falls back to the current step's `setWeight` when that field is absent (the comment cites the 2026-09-24 bug).
So the weight on the canary edge will show the real value for opted-in apps with no Tower change. Remaining work:

- `CanaryRampChart` plots the step list, which stays correct (it shows plan, not measurement). Optional: show the
  live weight marker from `status.canary.weights`. Not required for 8.4.
- Show `stable` weight from `weights.stable.weight` instead of `100 - canary` (`RolloutTopologyDag.tsx` computes it by
  subtraction). Equal in the normal case; differs mid-abort if the two are not complementary.
- Tower's Rollout types may need `weights` added (verified `types.ts` only has `canaryServices`; not checked in full).

## Abort and the 1.11 fixes

- **#4900** (merged 2026-07-22, 1.11): fixes issue #4898, where an abort with `dynamicStableScale: true` and an
  explicit `abortScaleDownDelaySeconds` deadlocked: the canary never scaled down, traffic never returned to stable, and
  stable never returned to `spec.Replicas`. The PR description describes a circular wait among four code paths. It is **not**
  documented as a general guarantee that abort always moves traffic first; the spec's wording
  ("abort shifts traffic to stable before scale-down") is looser than the PR. Hangar sets neither field today, so the
  default path matters most; the spike tests the default and the explicit-delay path.
- **#5238** (cherry-pick of #5189, in 1.11.0): clears `status.canary.weights` after a switch from canary to
  blueGreen. It matters only if a traffic-routed app is ever switched strategy. The chart guard above forbids blueGreen with
  `gatewayAPI.enabled`; an app flipping from one to the other should disable traffic routing first.
- **#4924/#4923** (`maxTrafficWeight` validation): only relevant if `maxTrafficWeight` is used. Plugin v0.17.0 notes that
  values over 100 now work, and that `setWeight: 10` with `maxTrafficWeight: 1000` routes **1%**. Do not expose the
  passthrough until a use exists.
- Prod gitops changes for any of this pass through the G-ARGO gate (RO-0 item 4 confirms coverage).

## Spike plan

To be run by the manager on hangar-dev, serially, after RO-3 (controller on 1.11.0). Nothing here has been run.
**Not allowed on the Mac:** no kind/podman, no benchmark runs beyond the 1,000 requests below.

**Prerequisites.** Controller `v1.11.0`; the controller ClusterRole extended with the rules above; `argo-rollouts-config`
set per option A with the arm64 URL and sha256 (hangar-dev is arm64):

```yaml
data:
  trafficRouterPlugins: |-
    - name: "argoproj-labs/gatewayAPI"
      location: "https://github.com/argoproj-labs/rollouts-plugin-trafficrouter-gatewayapi/releases/download/v0.18.0/gatewayapi-plugin-linux-arm64"
      sha256: "bf1a49a6bc052d4f1ad68b347bd0c365895f3d10cbe95b04f0ec015a558bf44a"
```

Restart the controller and record the log lines `Downloading plugin ...` and `Download complete`, plus whether it
runs with the read-only root filesystem. Also record: the controller starting **fails** when the sha256 is changed to a
wrong value (a negative test that proves the pin is enforced), then restore it.

**Scratch app.** Namespace `ro8-spike` (delete it afterwards). Image `traefik/whoami` (small, multi-arch;
check that the tag publishes arm64). The `WHOAMI_NAME` env var setting its `Name:` line and the `v1.10.3` tag are
**Unverified**; confirm both before the run. The revision must be visible in every response.

```yaml
apiVersion: v1
kind: Service
metadata: {name: ro8-spike-stable, namespace: ro8-spike}
spec:
  selector: {app: ro8-spike}
  ports: [{name: http, port: 80, targetPort: http}]
---
apiVersion: v1
kind: Service
metadata: {name: ro8-spike-canary, namespace: ro8-spike}
spec:
  selector: {app: ro8-spike}
  ports: [{name: http, port: 80, targetPort: http}]
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: ro8-spike, namespace: ro8-spike}
spec:
  parentRefs: [{name: hangar, namespace: hangar-gateway, sectionName: web}]
  hostnames: [ro8-spike.hangar-dev.local]
  rules:
    - matches: [{path: {type: PathPrefix, value: /}}]
      backendRefs:
        - {name: ro8-spike-stable, port: 80, weight: 100}
        - {name: ro8-spike-canary, port: 80, weight: 0}
---
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: {name: ro8-spike, namespace: ro8-spike}
spec:
  replicas: 2
  selector: {matchLabels: {app: ro8-spike}}
  template:
    metadata: {labels: {app: ro8-spike}}
    spec:
      containers:
        - name: whoami
          image: traefik/whoami:v1.10.3   # pin to a digest before use
          env: [{name: WHOAMI_NAME, value: v1}]
          ports: [{name: http, containerPort: 80}]
  strategy:
    canary:
      stableService: ro8-spike-stable
      canaryService: ro8-spike-canary
      trafficRouting:
        plugins:
          argoproj-labs/gatewayAPI:
            httpRoute: ro8-spike
            namespace: ro8-spike
      steps:
        - setWeight: 10
        - pause: {}
```

The Gateway listener `web` allows routes from all namespaces, so no ReferenceGrant is needed. The `HTTPRoute` is not
under Argo CD in the spike, so there is no self-heal to fight. (The ro8-spike resources are applied by the manager
with `kubectl apply`, outside Argo CD, and removed with `kubectl delete ns ro8-spike`.)

**Reaching the Gateway.** Port 443 on the Mac is held by launchd (memory note), so use a port-forward to the Traefik
Service, which has a single pod:

```
kubectl --context kiac-hangar-dev -n hangar-gateway port-forward svc/traefik 18080:80
```

(Confirm the Service port; the Traefik `web` entrypoint is `:80` in the Deployment args.)

**Measurement method (1,000 requests).**

1. Wait until the Rollout is Healthy at v1 (2 stable pods). Request count check: 1,000 requests, all must be `v1`.
   This proves the counter sees `v1` and would see anything else.
2. **Baseline (control, no plugin routing).** Apply a second copy of the app (`ro8-spike-base`) with no `trafficRouting`,
   a single `ro8-spike-base` Service and an HTTPRoute with its own hostname `ro8-spike-base.hangar-dev.local` (distinct from the
   routed route's `ro8-spike.hangar-dev.local`; use a name the `web` listener accepts) that points at it, then change `WHOAMI_NAME` to `v2` and stop at
   `setWeight: 10`. Run the same 1,000 requests with `Host: ro8-spike-base.hangar-dev.local`. Expected: roughly 500 `v2` (one canary pod of two). This reproduces the
   spec's "pod ratio" claim with numbers. Delete the copy afterwards.
3. **Test.** On the traffic-routed Rollout, patch the pod template env to `WHOAMI_NAME=v2`. The Rollout pauses at step 1
   (`setWeight: 10`). Record `status.canary.weights`, the `HTTPRoute` weights, and the replica counts (canary 1,
   stable 2).
4. Run:

   ```
   for i in $(seq 1 1000); do
     body=$(curl -s -m 5 -w '\n%{http_code}' -H 'Host: ro8-spike.hangar-dev.local' http://127.0.0.1:18080/)
     code=${body##*$'\n'}
     name=$(printf '%s\n' "$body" | awk '/^Name:/{print $2; exit}')
     case "$code:$name" in
       200:v1|200:v2) echo "$name" ;;
       *) echo "BAD-$code" ;;   # HTTP failure, error page or unrecognized response
     esac
   done | sort | uniq -c
   ```

   For the baseline, send `Host: ro8-spike-base.hangar-dev.local` instead. Evaluate the split only if the `v1` and `v2`
   counts sum to exactly 1,000 (no `BAD-*` lines); otherwise the run is invalid, record the `BAD-*` counts and rerun.

5. **Pass** (only for a valid run with exactly 1,000 recognized responses): the `v2` count is between 70 and 130 of 1,000 (10% plus or minus 3 standard deviations; the binomial s.d. is about 9.5).
   **Fail:** anything near 500 (pod ratio) or 0. Quote the exact counts, and the same for a second run to show it is
   stable. If the load balancer is deterministic (weighted round-robin) the counts may be nearly exactly 100; record that too.
6. Record the Traefik metric label values if metrics have been enabled (query below), for the analysis regex.

Optional once Traefik metrics are scraped:
`count by (service) (traefik_service_requests_total{service=~".*ro8-spike.*"})`.

**Abort negative test.** Run it twice. The first run uses the Rollout as above (the default path). The second run
sets both `dynamicStableScale: true` and `abortScaleDownDelaySeconds: 30` on the canary strategy (the #4900 case).

1. Start a sampler that records one request every 200 ms with a timestamp (`date -u +%s.%N`), the HTTP status code and the `Name:` value.
2. Concurrently, run a watch that logs a timestamp with the canary ReplicaSet's `spec.replicas` and the HTTPRoute weights
   every second.
3. With the Rollout paused at `setWeight: 10`, abort it by patching `status.abort: true`
   (`kubectl patch rollout ro8-spike -n ro8-spike --subresource=status --type=merge -p '{"status":{"abort":true}}'`).
4. **Pass:** the HTTPRoute canary weight reaches 0 **before** the canary ReplicaSet `spec.replicas` falls to 0, the last
   sampled `v2` response is before the first sample in which `spec.replicas` is 0 (no `v2` after the scale-down begins),
   every sample during the abort returns a success status (200 with a recognized `Name:`), and stable returns to 2
   replicas. **Fail:** any non-success response during the abort, the canary `spec.replicas` reaching 0 while the route
   still weights the canary above 0, any `v2` response after the canary scale-down starts, or a canary that never scales
   down (the #4898 deadlock).
5. Sanity of the test itself: before the abort the sampler must show `v2` responses (about 1 in 10); if it shows none the
   run is vacuous and its result does not count.

**Cleanup and report.** Delete `ro8-spike`, restore `argo-rollouts-config`, restore the controller's original ClusterRole (removing the temporary
route permissions added in the prerequisites), and report: plugin load log lines, the
1,000-request counts (baseline, test, repeat), the abort timelines for both variants, and the Traefik `service` label values.

## Recommendation for decision 8.4

**Adopt Gateway API traffic routing as opt-in, boarding-api first (RO-9), conditional on the spike.**

Why: Traefik is already the Gateway implementation and the plugin lists Traefik with Gateway API 1.5.1 as tested. The
chart change is additive and can be off by default with a testable empty render diff. Without it, a "10%" canary sends about half of
the traffic to the canary at replicas 2, and canary analysis sees that mismatch.

The spike must pass all of: plugin loads on 1.11.0 (the compatibility Unverified item); the measured split is about 10%
(not about 500 of 1,000); the abort test passes in both variants. If compatibility fails, the fallback is to wait for a plugin release
that states 1.11 support or pin the controller at 1.10.x for opted-in clusters (not planned).

Open costs, for the owner:

1. **A binary loaded into the controller.** The controller will not start if the download fails, which affects every
   Rollout on the cluster. Mitigation: option B (init container, digest-pinned mirrored image). It adds one local
   patch to the vendored `install.yaml` and a mirror to keep current, and it needs a per-architecture decision for the controller.
2. **Controller RBAC grows** to read and write HTTPRoutes cluster-wide (`update, patch` on `httproutes`). A broader
   privilege on the controller than today.
3. **Analysis is not real until Traefik metrics are enabled and scraped.** That is new apron work (Traefik flag,
   ServiceMonitor), plus rewriting the three templates' selectors and adding a minimum-sample guard. Without it opted-in
   canaries pass analysis vacuously.
4. **Services and HTTPRoute change shape for opted-in apps** (two more Services, weighted `backendRefs`), and Argo CD
   needs `ignoreDifferences` for the weights. In-cluster callers of the plain `<app>` Service still see the pod ratio.
5. **Compatibility with 1.11.0 is unconfirmed**; the plugin is built against the 1.10.0 library.
6. **Lab time:** the spike needs 1.11.0 on hangar-dev first, one controller restart for the plugin and one for the
   revert.
