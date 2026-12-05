# OS series: two proposed packages (S-1 and S-2)

Status: proposal, 2026-12-05. Not applied to the spec body. The owner decides, through the Pending suggestions table in [Outstanding suggestions and decisions](../clearance-autopilot/spec.md#outstanding-suggestions-and-decisions), whether each becomes a package card (OS-14 and OS-15, the next free ids after OS-13).

Written for: the Clearance & Autopilot manager and the Clearance architect, who decide whether these join the OS series.

Both come from the install guide written in OS-6 (clearance#276). Each is a gap that OS-5 or OS-6 found and documented, not a new feature. Each is a known limit in the guide until one of these packages lands.

---

## S-1 · The PreSync wait Job runs under the restricted-v2 SCC

Found by: OS-5 (clearance#272) and OS-6. Documented as a known limit in `docs/install-openshift.md`.

**Problem.** The plugin builds the PreSync wait Job with UID and GID 65532 hard-coded. The admission policy's rule for that Job and the agent's exception scan both expect those values. Under the `restricted-v2` SCC, OpenShift assigns a UID from the namespace range and refuses the fixed one, so enforce mode cannot run its wait Job there. The guide's workaround (`nonroot-v2`) is unverified and widens the SCC.

**Proposed card (OS-14 · The PreSync wait Job takes the platform's IDs).**

- **Repos.** clearance (`providers/argocd/cmp` and the wait-Job builder, `providers/argocd/crd` admission rule, the agent's exception scan, `charts/clearance-argocd-agent`, docs).
- **Depends on.** OS-1 (the `podSecurity.ids` helper), OS-2 (the admission policy), OS-5 (merged).
- **Build.**
  - The wait Job's pod and container security contexts come from the same `podSecurity.ids: fixed|platform` setting as OS-1. `fixed`, the default, renders today's 65532 unchanged. `platform` omits `runAsUser`, `runAsGroup` and `fsGroup`. Everything else stays: `runAsNonRoot`, read-only root filesystem, all capabilities dropped, `allowPrivilegeEscalation: false`, seccomp `RuntimeDefault`.
  - The admission policy's rule for the wait Job identifies it by the plugin's label and the grant's reference, not by a fixed UID. In `platform` mode it accepts a wait Job with any UID in the namespace range and refuses one that sets a fixed UID.
  - The agent's exception scan keys off the same label, so it skips the wait Job whatever UID it runs as (the fix that clearance#95 made for the fixed UID, extended to the platform form).
  - Docs: the OpenShift guide's known-limit section is replaced by the platform setting and the SCC the Job needs (`restricted-v2`, no widening).
- **Done when.**
  - CI: a render in `platform` mode of the wait Job contains no `runAsUser`, `runAsGroup` or `fsGroup`, and keeps the other hardening settings (test).
  - CI: a render in `fixed` mode is byte-identical to the current wait Job (diff).
  - CI: the admission policy's envtest accepts a platform-form wait Job and refuses one that sets UID 65532 in `platform` mode (negative).
  - CI: the agent's exception scan skips a platform-form wait Job (test).
  - Live, test cluster, enforce mode, OpenShift GitOps: a release with a tier-2 change gets a wait Job that runs under `restricted-v2` (`oc get pod -o jsonpath` of the `openshift.io/scc` annotation quoted), and the Application reaches Synced after the grant is cleared.
- **Rollout.** Clearance release. The setting is chart values, which the architect records in the consumer contract. Defaults unchanged, so Apron's installs are unaffected.
- **User steps.** None beyond the test cluster.

---

## S-2 · The chart's DNS egress allows the OpenShift DNS port

Found by: OS-6. Stated as unverified in `docs/install-openshift.md`. The example works around it with `extraEgress`.

**Problem.** The chart's NetworkPolicy allows DNS egress on port 53 only. OpenShift's DNS pods run in the `openshift-dns` namespace and, per the platform documentation (not tested here), listen on 5353. With default-deny egress, pods then cannot resolve names on OpenShift unless the user adds an `extraEgress` rule.

**Proposed card (OS-15 · DNS egress that works on OpenShift).**

- **Repos.** clearance (`charts/*` NetworkPolicy templates, values schema, docs).
- **Depends on.** OS-1 (the OpenShift overlay).
- **Build.**
  - A DNS setting with a default that keeps today's behaviour: egress to port 53 (UDP and TCP) to any pod in `kube-system`, as now. The `openshift` preset adds an egress rule to pods in the `openshift-dns` namespace on ports 53 and 5353, UDP and TCP, and nothing else.
  - The rule selects the `openshift-dns` namespace by its name label, not all pods on a port, so no other namespace gains DNS access.
  - The example values in `docs/examples/openshift/` drop their `extraEgress` workaround for DNS.
- **Done when.**
  - CI: the default render of every chart is byte-identical to today (diff).
  - CI: the `openshift` preset renders an egress rule to `openshift-dns` on 53 and 5353, UDP and TCP, and no rule opens 5353 to any other namespace (test and negative).
  - Live, test cluster, OpenShift, default-deny egress applied: a Clearance pod resolves the core's service name (`nslookup` output quoted), and the 5353 path is shown to be used (the DNS pod's logs or a query count quoted).
- **Rollout.** Clearance release. Chart values are public contract; the architect records them.
- **User steps.** None beyond the test cluster.

---

## Not proposed here

- **Enforce-mode approvers on OpenShift** (manager's M-19, blocker 3): covered by OS-13 (a group directory from a file, architect A-23 c). Nothing to add.
- **Warn window and record-only** (M-19 question): a question for the architect, not a package.
- **`oidc.audience` for a non-Dex issuer**: a question for the architect. The guide marks it unverified.
