# A-17 step 5c: proving the wait Job reaches Clearance over https (hangar-dev)

Status: run and passed, 2026-12-23 (results at the end). Package SEC-3a (Hangar Hardening), Strip Board W-9. It closes the gap in
`a17-clearance-tls-rollout.md` section 7 with option (a), a temporary gated test app, and needs no new apron work.

## Why a test app

Since step 5c (gitops-hangar-dev#278, 2026-12-19) the plugin on hangar-dev injects wait Jobs with
`CLEARANCE_URL=https://clearance-core.clearance-system.svc:8443` and the cluster CA mounted at `/etc/clearance-ca/ca.crt`.
No wait Job has run since then:

- The plugin adds a wait Job only when the tree it renders is **held** for people. A tree that is already cleared (same app,
  environment, cluster and tree) gets none (clearance `docs/gate/plugin.md`, "The lookup by tree").
- hangar-dev runs no gated app of its own.
- On hangar-prod both GV-1 releases were cleared in their pull requests, before Argo CD synced them.

Waiting for a held release on hangar-prod is not a plan: a release is held there only when something is wrong with it.

## The test

OPS-2 used the same shape on 2026-12-12 (gitops-hangar-dev#253, `ops2-test/gated/`). This test copies it under a new name.

1. **Add the app (gitops-hangar-dev PR, James merges).** Add `w9-test/gated/applicationset.yaml`, a copy of OPS-2's renamed to
   `w9-test-gated`: an ApplicationSet in `argocd-apps` that generates the Application `w9-test-gated`. It uses project and
   namespace `w40-optin-test`, the source `w9-test/gated/workload` (one ConfigMap) and automated sync without prune or
   selfHeal. Also add `w9-test/README.md` with the removal steps. apron does not render it (it is not in `.apron-rendered`), and
   `hangar-dev-root` creates it through its `**/applicationset.yaml` glob.
2. **The gate holds it.** The platform's gate rule on hangar-dev (`clearance.gate.agent.rule`) selects that project and
   namespace. The agent switches the Application to the plugin, and the plugin finds a tree that nobody cleared. It then
   adds the PreSync wait Job `clearance-awaiting-approval`, and an approval request reaches Slack. The first sync may apply
   the ConfigMap once without the gate, before the agent switches the app; OPS-2 showed this. The second sync is the gated
   one. The change is held, not cleared at tier 0, because on hangar-dev the environment `dev` is held for this app: the
   run below held it at tier 2. (`a17-clearance-tls-rollout.md` section 2 says `dev` is not in `protectedEnvironments`;
   that note predates the gate rule and OPS-2, which both hold `w40-optin-test`.)
3. **Check the held state, before anyone clears it:**
   - The Job's pod: `CLEARANCE_URL` is the https 8443 URL, the `clearance-ca` volume is mounted, and the pod is Running.
     Use `kubectl -n w40-optin-test get jobs,pods -l clearance.hangar.io/injected=wait` and
     `kubectl -n w40-optin-test get pod -l clearance.hangar.io/injected=wait -o yaml`.
   - The wait's log shows that it read the change and is long-polling `.../wait?state=holding`, with no x509 or connection
     error.
   - Hubble shows the pod's flows to the core on 8443 and none on 8080. The 24-hour 8080 watch (W-9 log,
     2026-12-22T23:04Z) records any 8080 connection from `w40-optin-test`.
   - The agent reports no out-of-band wait Job, which means the injected Job matches its pin (the https URL and the CA
     volume). Check this in the agent's log.
4. **Clear it (a person other than the proposer).** The proposer is the author of the gitops merge, normally James's
   account, so James's own account cannot clear it. Clear it in Tower, or with the Slack button, signed in as a lab
   account that may clear it (a member of the app's team or of the admins group), as for GV-1's release 1. Then check
   that the wait Job exits 0, the sync ends `Succeeded`, and the ConfigMap carries the plugin's stamp.
5. **Remove the app (gitops-hangar-dev revert PR, James merges).** The ApplicationSet keeps resources on deletion. Delete
   the ConfigMap in `w40-optin-test` by hand, then check that no `w9-test` Application or Job is left. The finished wait
   Job keeps Argo CD's `argocd.argoproj.io/hook-finalizer` once its Application is gone, so its delete hangs: delete the
   Job before the ApplicationSet, or remove that finalizer. If the change in Clearance is still holding, close it there.

Optional negative case (only if James wants it): deny a second change instead of clearing it. The wait Job should exit 1,
the sync should fail, and nothing should be applied.

## What it does not need

- **No NetworkPolicy change.** The live `clearance-core` policy already admits pods labelled
  `clearance.hangar.io/injected: wait` from every namespace, on 8080 and 8443 (checked on 2026-12-23).
- **No apron or Clearance change.**
- **No hangar-prod change.**

## Risk and rollback

The test touches only the namespace `w40-optin-test`, which no other workload uses (its last user was OPS-2). An approval
request goes to Slack: clear it once, as step 4 says. If the wait Job cannot reach the core, that is the finding the test
looks for. Nothing else is affected, and the revert in step 5 removes the app.

## Owner steps

1. Merge the step 1 PR.
2. Clear the change as a person other than the proposer.
3. Merge the step 5 revert PR.

The Hardening manager prepares both PRs, runs the checks and writes the results in the W-9 log.

## Result (2026-12-23)

Run on hangar-dev with gitops-hangar-dev #281 (add) and #282 (remove).

- **The held change.** It held at tier 2. The plugin injected the wait Job with the https 8443 URL and the
  `clearance-ca` volume. The Job logged that the change was holding, and Hubble showed its flows to the core on 8443
  only.
- **A core restart.** While the change was held, the core restarted for an unrelated rollout. The Job logged
  "connection refused" for about 50 seconds, retried and carried on.
- **The clear.** Once a person other than the proposer cleared the change, the Job exited 0 ("cleared by people"). The
  sync ended `Succeeded`, and the ConfigMap carried the grant stamp.
- **Clean-up.** The app was removed; the hook finalizer above was the one snag.
