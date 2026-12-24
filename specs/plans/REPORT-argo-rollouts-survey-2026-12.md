# RO-0 · Pre-upgrade survey for Argo Rollouts 1.11

Run date: 2026-12-23 (the card says 2026-11; this run is 2026-12, as the card's file name is for the planned month).
Scope: read-only. Nothing was written to any cluster. Account ids, IPs and real hostnames are replaced with placeholders.

Repos read on `origin/main`: apron `ead70c5`, airframe `8baab67`, hangar `45d6415`. The gitops and tenants repos were shallow clones of their default branch, taken 2026-12-23. Cluster reads used the `kiac-hangar-dev` and `hangar-prod` contexts with `kubectl get/describe/get --raw` only.

---

## 1. `web:` providers, dashboards, and `kubectl argo rollouts dashboard`

Command (run on apron, airframe, all 32 `gitops-*` and `*-tenants` clones):

```sh
grep -rnIE '^\s*(-\s*)?web:|rollouts dashboard|rollouts-dashboard' <repo>
```

Negative check (the grep matches a known `web:` provider):

```
fixture/web-fixture.yaml:7:      web:
```

Results:
- No analysis provider of type `web:` is used in any Hangar repo. The only hits in `gitops-*/10-crds-operators/argo-rollouts/install.yaml` (lines 3496, 7194, 10767) are the `web:` property of the AnalysisTemplate/ClusterAnalysisTemplate CRD schema, not a use.
- `gitops-hangar-dev/55-identity/people-dex/dex.yaml` and airframe `functions/function-dex/function/fn.py` contain `web:` as Dex server config. These are unrelated to Argo.
- No `kubectl argo rollouts dashboard` command, and no dashboard Deployment, in any repo.
- The card's `tenant envs/*.yaml` path does not exist. Tenants live in `tenants/<app>/` (for example `tenants/gate-api/xr-requests/…`). The only `envs/*.yaml` files are `glidepath/envs/dev.yaml` in the two skyport repos.

**Answer:** No `web:` provider and no dashboard use in any repo. Dashboard binding change (127.0.0.1) does not affect Hangar. Re-checked after the 1.10.1 change.

---

## 2. CRD and RBAC diff, v1.9.1 → v1.11.0 `install.yaml`

Checksums (`sha256sum` of the release assets, downloaded with `gh release download`):

```
78c82343803c2bbc13a36049e269a532dd67f25b7e2cb3603c99e31d8d8a40b5  v1.9.1/install.yaml   (matches card)
8ba1b15e22b4d1a38b12893af295fa803a925ac456aac8dda97f7149fdddcffc  v1.11.0/install.yaml  (matches card)
```

Both files have the same 15 documents (5 CRDs, 4 ClusterRoles, 1 ClusterRoleBinding, 1 Deployment, 1 ConfigMap, 1 Secret, 1 Service, 1 ServiceAccount). The raw text diff is about 4,400 lines per CRD, mostly `description:` text. A structural diff, with `description` keys removed and each leaf compared, gives:

| Document | Added leaves | Removed | Changed | What changed |
|---|---|---|---|---|
| CRD `rollouts.argoproj.io` | 10 | 0 | 0 | New `status.duration` object: `rolloutStartedAt`, `manualPauseStartedAt`, `finishedAt` (date-time strings), `totalManualPauseDurationSeconds` (integer), `completionStatus` (string). Additive. |
| CRD `analysisruns`, `analysistemplates`, `clusteranalysistemplates` | 16 each | 0 | 0 | Provider fields: `web.authentication.basicAuth` and `web.authentication.google.scopes`; `prometheus.authentication.basicAuth` and `google`; `datadog.requestTimeout` (default `10s`); `newRelic.accountId`; `secretKeyRef.sharedSecret` (boolean). |
| CRD `experiments` | 1 | 0 | 0 | `secretKeyRef.sharedSecret` boolean. |
| ClusterRole `argo-rollouts` | 2 | 0 | 0 | Rule 21 (`apisix.apache.org`, `apisixroutes`): `create` and `delete` added to existing `watch get update`. Hangar does not use APISIX. |
| Deployment `argo-rollouts` | 0 | 0 | 1 | Image `v1.9.1` → `v1.11.0`. |
| all others | 0 | 0 | 0 | identical. |

Reproduce: `split.py` splits each file by document, and `struct.py` compares them with descriptions removed. Both are in the scratchpad (`ro0/scripts/`), not in the repo.

Note: the new `web` auth and the `secretKeyRef.sharedSecret` fields are additive schema fields. They change nothing for a Rollout that does not use them.

**Answer:** The CRD change is additive. The only RBAC change is `create`/`delete` on `apisixroutes`, which is unused. The controller image changes. No schema field was removed or changed in type.

---

## 3. Scraping of `argo-rollouts-metrics` and NetworkPolicy

Commands:

```sh
kubectl --context <ctx> -n argo-rollouts get svc,networkpolicy -o wide
kubectl --context <ctx> get servicemonitor,podmonitor -A -o json   # scanned for "rollout"
kubectl --context <ctx> get --raw "/api/v1/namespaces/observability/services/thanos-query-frontend:http/proxy/api/v1/query?query=up{job=~\".*rollouts.*\"}"
```

Facts:
- Service `argo-rollouts-metrics` exists on both clusters, port 8090 (`metrics`). The controller also listens on 8080 (`healthz`).
- No NetworkPolicy exists in the `argo-rollouts` namespace on either cluster. No Cilium or AdminNetworkPolicy CRD is installed on either cluster (`the server doesn't have a resource type`), so no other policy layer was checked.
- No ServiceMonitor or PodMonitor mentions rollouts on either cluster (24 monitors scanned on `kiac-hangar-dev`, 15 on `hangar-prod`). The Prometheus `serviceMonitorSelector` is `{}` on dev, so a ServiceMonitor would be picked up.
- `kiac-hangar-dev`: the Prometheus pod `prometheus-kube-prometheus-stack-prometheus-0` is 2/3 Ready with 39 restarts. The service has no ready endpoints, and the pod API proxy returns ServiceUnavailable. Thanos Query returns zero series, including for the control query `count by (job)(up)`. An empty result here therefore proves nothing.
- `hangar-prod`: the `observability` namespace has no Prometheus pods and no Prometheus object. ServiceMonitors exist there, but no server reads them.

**Answer:** Unverified. Neither cluster has a working Prometheus to run `up{job=~".*rollouts.*"}` against. The Thanos control query returned no series at all, so the query path is not proven. Config-level facts: no NetworkPolicy blocks the metrics port, and nothing is configured to scrape it.

---

## 4. G-ARGO gate coverage of the `argo-rollouts` Application on hangar-prod

Sources: `gitops-hangar-prod/cluster.yaml` (the `clearance.gate` block), `10-crds-operators/argo-rollouts/application.yaml`, apron README sections "Gated environments" and "The platform's gate rule", and a live read of the Application.

Findings:
- The Clearance agent covers `protectedNamespaces: [app-gate-api-prod, app-backstage-prod, app-flight-api-prod]`. Its gate rule selects Applications by project and destination namespace: `gate-api-prod`, `backstage-prod` and `flight-api-prod` only.
- `gate.apps: []` and `tenantPlugin: false`. The static plugin covers no Application.
- The `argo-rollouts` Application (live on hangar-prod: project `default`, destination namespace `argo-rollouts`, sync `Synced Healthy`) has no `clearance.hangar.io/protect` annotation. Its only annotations are the tracking id and `hangar.io/sync-manual-reason`.
- `kubectl get clearancegrants -A` on hangar-prod shows grants only in `app-backstage-prod`, `app-flight-api-prod` and `app-gate-api-prod`.

**Answer:** Not covered by G-ARGO. The argo-rollouts Application is outside the agent's rule and namespaces. A gitops-hangar-prod change to it therefore follows the normal path: a PR with all checks green, architect review, and the current merge rule. Its sync is manual by design (`hangar.io/sync-manual-reason`): sync it only when no release is mid-rollout.

Observation, not part of RO-0: the `app-gate-api-prod` ClearanceGrant reports `VALID false`, expiring 2026-12-22T01:59:30Z. Someone should check it.

---

## 5. Multi-arch index digest for `quay.io/argoproj/argo-rollouts:v1.11.0`

Command:

```sh
curl -s -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json" \
  https://quay.io/v2/argoproj/argo-rollouts/manifests/v1.11.0
```

Output: `docker-content-digest: sha256:33929dffd2f74bb328e16b0575c821a5afcee0c032465145b6ffd2ba491212fb`. The sha256 of the body matches it. Platforms: `linux/amd64` → `sha256:96f644b9…708d`, `linux/arm64` → `sha256:5f103e08…305a`.

**Answer:** Index digest `sha256:33929dffd2f74bb328e16b0575c821a5afcee0c032465145b6ffd2ba491212fb`. Both amd64 and arm64.

---

## 6. Gateway API implementation and weighted `backendRefs` (for RO-8)

Live state (both clusters):
- GatewayClass `traefik`, controller `traefik.io/gateway-controller`, Accepted True.
- Gateway `hangar-gateway/hangar`, Programmed True. Listeners on dev: `web:80`, plus three HTTPS listeners on 443. On prod: `web:80` only.
- Traefik image `docker.io/traefik:v3.7.6` on both.
- Gateway API CRDs: bundle `v1.5.1`, channel `standard`, on both.

Weighted backendRefs:
- Current HTTPRoutes on dev all have one backend with weight 1.
- Traefik's Gateway API docs (fetched, the edit link points to v3.8) show only single-backend examples and do not mention `weight`.
- The Gateway API conformance report for Traefik covers v3.8.0 and Gateway API v1.7.0. Its `supportedFeatures` list has no weight-related entry. Core-spec fields such as `weight` are not listed as features, so this does not settle it.

**Answer:** Unverified for weighted backendRefs on Traefik v3.7.6. The version in use is not the one tested by conformance, and no live weighted route exists to test. A test needs a dev-only HTTPRoute with two weighted backends, which is a cluster write and was out of scope for RO-0.

---

## 7. Apron local patches to vendored `install.yaml`

Command:

```sh
git -C /Users/jerf/projects/hangar/apron show origin/main:templates/10-crds-operators/argo-rollouts/install.yaml > vendored.yaml
diff -u assets/v1.9.1/install.yaml vendored.yaml > local-edits.patch
patch rebuilt.yaml < local-edits.patch && cmp rebuilt.yaml vendored.yaml
```

Local edits (three hunks, 7 changed lines):
1. Around the notification Secret `argo-rollouts-notification-secret`: a comment block and `#@if isControlPlane` before it, and `#@end` after it. The ExternalSecret in `notifications-external-secret.yaml` owns the Secret where notifications are on.
2. Controller container `requests`: `cpu: 100m`, `memory: 128Mi`.

**Answer:** The list reproduces the vendored file byte for byte when applied to the v1.9.1 asset. RO-3 and RO-4 must re-apply both edits. The vendored file's sha256 is `76a0951cf5b01dbd3544644d5c50c952774dfff41444927fc609c854d8208329`.

---

## Summary

| # | Answer |
|---|---|
| 1 | No `web:` provider and no dashboard in any repo. |
| 2 | CRD change is additive (`status.duration`, provider auth fields); RBAC adds create/delete on apisixroutes only. |
| 3 | Unverified: no working Prometheus on either cluster; Thanos control query empty. Config: no NetworkPolicy, no monitor. |
| 4 | Not covered by G-ARGO. Manual sync per annotation. |
| 5 | `sha256:33929dffd2f74bb328e16b0575c821a5afcee0c032465145b6ffd2ba491212fb` (amd64 + arm64). |
| 6 | Traefik v3.7.6, Gateway API v1.5.1 (standard). Weighted backendRefs unverified. |
| 7 | Two local edits (ytt conditional on notification Secret; controller requests). Reproduces byte for byte. |

Open items: 3 and 6 need either a healthy Prometheus or a dev-only weighted route. Both are outside read-only RO-0.
