# Clearance core: three generic features for a per-tenant hosted cell

Written 2026-11-28. Strip A-24, option (a), approved by the owner: the Clearance core gets three generic capabilities so
that the same binary and chart can run as a hosted, per-tenant cell. A plan only: no code, nothing applied, no repo other
than this one changed. Per the rule for specs, it gets owner approval as this PR before any code is written.

Read at: clearance `origin/main` (chart 0.0.0-dev, core v0.58.x), clearance-cloud `origin/main` (provisioning, `celladapter`,
`pgconn`) and `origin/feat/cell-chart` (`docs/cell-chart.md`, `charts/cell/values.yaml`), and `specs/clearance-cloud/spec.md`
(CS-1, section 2 "Rules the cloud keeps").

## 0. The rule this plan keeps

Product separation (owner, 2026-11-22: "We MUST maintain separation"): Clearance gets generic concepts only. Nothing in
this plan names a tenant, a portal, a plan, a control plane or a cloud service of ours. Each feature below is useful to a
self-hosted install on its own, is off by default, and has a name a stranger would understand. "Hosted-recorder" is the
one name the cloud already uses; this plan defines it as a preset over the three generic features, not as a product
branch (section 2).

Existing installs are unaffected by construction: every new setting defaults to today's behaviour, the chart renders
byte-identical output with defaults (a render-diff test, section 6), and no migration changes an existing table.

## 1. What is asked, and what the code does today

The cloud's cell chart (clearance-cloud `feat/cell-chart`, "Gaps", R-4) lists what a cell from the 0.58.0 core cannot do:

| Gap | Today in the core | Needed |
| --- | --- | --- |
| No signing-key publication | The ledger's log key is a signed-note Ed25519 secret key read once from `CLEARANCE_LEDGER_KEY_FILE`; `clearance ledger keygen` makes it, the chart mounts a Secret the operator made. Retired keys are a hand-kept file (`CLEARANCE_LEDGER_RETIRED_KEYS_FILE`). Nothing serves the key as data | The core mints the log key on first start, keeps the private half, publishes the public half and its history (feature 1) |
| No IAM database auth | `CLEARANCE_DSN` (and `CLEARANCE_API_DSN`) come from a Secret that holds a password-bearing URI | A token minted per connection, no stored password (feature 2) |
| Cluster-scoped binding | The chart binds the core and api ServiceAccounts to `system:auth-delegator` (a ClusterRoleBinding) so `WorkloadAuthenticator` can call `TokenReview` | A namespace-scoped install can authenticate in-cluster callers (feature 3) |

Two facts from the code that shape the design:

- There are **two different signing keys** and only one is in scope. The clearance token key (ECDSA P-256, `signing.*`,
  published at `GET /v1/keys`) signs tokens and packet credentials. The **ledger log key** (Ed25519, signed-note,
  `ledger.key`) signs checkpoints of the evidence log. The cloud's "log signing key" with raw 32-byte Ed25519 keys in
  its adapter is the **ledger log key**. The token key is untouched by this plan.
- `GET /v1/keys` already shows the pattern for publishing public key history (table, window, kid = thumbprint). Feature 1
  follows that pattern for the log key rather than inventing a second one.

## 2. Hosted-recorder mode: a preset, not a branch

**Definition.** A *recorder* is a core instance whose job is to keep a verifiable record, not to make decisions: it holds the
evidence chain and its ledger, signs checkpoints, and serves the read side. It does not issue clearance tokens and needs
no token signing key. Today's core is the *standard* mode: it decides, issues tokens, and records.

**Setting.** `CLEARANCE_MODE` = `standard` (default; exactly today) or `hosted-recorder`. The chart value is `mode` (the
cell chart already sets `mode: hosted-recorder` at its top level; a core chart that accepts the same key lets the cell chart
pass it straight through to the dependency).

`hosted-recorder` is **only** a validated preset. It changes no code path that the three features do not already expose:

| Setting | `standard` | `hosted-recorder` |
| --- | --- | --- |
| `ledger.enabled` | optional (off by default) | required: the core refuses to start without it |
| `ledger.key.source` | `file` (default) or `minted` | `minted` only: the core refuses `file` (the operator never holds the key) |
| Key publication endpoint (feature 1) | on when `minted` | on |
| Clearance token signing (`signing.*`) | as today | not configured; the token routes answer `501 not-in-this-mode` with a body naming the mode, and `/readyz` reports `mode` |
| `database.auth` | `password` (default) or `iam` | any (the cell chart sets `iam`) |

What `hosted-recorder` does **not** define here: how records arrive. The append and sync API (the cloud's CS-2 ingest
and the audit outbox drainer's proposed `Append(tenant, entries) -> acked` with `<tenant id>/<outbox row id>` idempotency
keys) is a separate Clearance design, to be agreed in its own spec PR. This plan reserves the mode name and lands the
parts that do not depend on it. Until the append API exists, `hosted-recorder` starts, mints and publishes its key, serves
the read side, and records nothing new except through the existing registered-provider routes. That is an acceptable
first deliverable because the cloud's `cellkey` provisioning step only needs the key.

Why a preset and not a separate binary or build tag: the owner's separation rule wants the open core to stay one product,
and the cloud spec (section 4) already says the cell is "the same binary against a hosted Postgres". A preset keeps
that true and turns a misconfigured cell (a file key, a missing ledger) into a start-up refusal instead of a quiet
weakening.

## 3. Feature 1: cell-minted log key and a read-only key-publication endpoint

### 3.1 Behaviour

`ledger.key.source` (`CLEARANCE_LEDGER_KEY_SOURCE`) is `file` (default; today's behaviour, `CLEARANCE_LEDGER_KEY_FILE`) or
`minted`. With `minted`:

1. At start, after the database migrates and the writer lock is held, the core looks for the **current** log key. A key is
   *current* when a row in the new table `clearance_ledger_keys` has `not_after` null and `not_before <= now`.
2. None exists: the core generates an Ed25519 key with `crypto/rand` (the standard library; no custom crypto), wraps
   it as a signed-note secret key under the log's name (`CLEARANCE_LEDGER_ORIGIN`, default today's `clearance-ledger`),
   **stores the private half first**, then inserts the row. If the process dies between the two, the next start finds a
   stored private key with no row and adopts it (the key id is derived from the key, so the check is exact), never a second
   key. Minting is guarded by the writer lock (one core, one replica, Recreate), so there is no mint race; the store's
   create is also create-only, so even a lock bug cannot overwrite a key.
3. The key id is `k` plus the first 16 hex of SHA-256 of the raw public key (1 to 64 of `A-Z a-z 0-9 . _ -`, the cloud
   adapter's own rule, never reused because it is derived from the key).
4. The core signs checkpoints with the current key and puts every earlier key's verifier in `Verifiers`, from the table, so a
   rotation no longer needs `CLEARANCE_LEDGER_RETIRED_KEYS_FILE` (that setting is refused with `minted`, to keep one source of truth).
5. The private key is never printed, logged, put in a metric, put in `/readyz`, or returned by any route. Errors name the
   store and the key id, never the bytes (the existing `LoadLogKey` rule).

### 3.2 Where the private key lives: a `KeyStore` interface, two backends

The core calls a small interface: `Create(keyID, secret)`, `Get(keyID)`, and for signer-held backends `Signer(keyID)`.
Backends are chosen by `ledger.key.store` (`CLEARANCE_LEDGER_KEY_STORE`):

- **`secret` (built in C-19).** A Kubernetes Secret `<release>-ledger-key-<keyID>` in the core's own namespace (read from
  the ServiceAccount's namespace file), written by the core with its own token, create-only, labelled, never updated. The
  chart adds a namespaced **Role** (not a ClusterRole): `create` on `secrets`, and `get` on `secrets` (the names do not
  exist before the first mint, so `resourceNames` cannot narrow either verb). The Role is bound to the core's ServiceAccount
  only and nothing in it names another namespace; the namespace is the core's own. It needs the cluster's etcd encryption
  at rest (the chart's NOTES say so). This is the lowest
  common denominator: it works on any Kubernetes.
- **`kms` (later, the shared KMS signer; no package yet, see section 7).** The private key never exists in the process. The core holds a KMS reference and signs through
  the KMS `Sign` API; the public key comes from the KMS `GetPublicKey`. This is the `token.Signer` shape the core already
  reserved for `signing.kms` (`CLEARANCE_SIGNING_KMS` is refused today because the signer is not built; this plan builds the
  signer once and the ledger and the token key both use it). **Dependency to verify before committing to it:** the KMS must
  offer Ed25519 (AWS KMS `ECC_NIST_EDWARDS25519` signing, Google Cloud KMS `EC_SIGN_ED25519`); the ledger's signed-note
  format is Ed25519-only, and the repo's own docs record that Ed25519 support across KMSes is uneven. If a target KMS lacks
  it, the fallback is envelope encryption (the private key sealed under a KMS data key, kept in the Secret): same interface,
  weaker than a non-exportable key. Recommendation: ship `secret` first, treat `kms` as the production target for a
  multi-tenant host (open question 1).

Both backends keep the public side identical, so the endpoint and the cloud adapter do not care which one runs.

### 3.3 The publication endpoint

`GET /v1/ledger/keys` on the core's existing listener (the same server that serves `GET /v1/keys`).

- **Auth: none, like `GET /v1/keys`.** The response is public key material, the same bytes the verify page and any witness
  already hold. Exposure is a deployment decision, not an application one: in a cell the core's Service is reachable only
  from namespaces the NetworkPolicy allows (the cell chart already restricts callers of the core to one namespace). The
  cloud adapter sends no credentials (`Accept: application/json` only), so requiring a token would also need an adapter
  change; the plan avoids it. A deployment that wants a gate sets `ledger.key.publish.readers` (principal globs,
  `CLEARANCE_LEDGER_KEYS_READERS`), after which the route requires a workload or person principal matching one of them.
  Default empty: public.
- **Response, matching the cloud adapter's strict decoder exactly** (`DisallowUnknownFields`, so no extra field may be added):

  ```json
  {"keys":[{"key_id":"k0123456789abcdef","public_key":"<base64 of the raw 32-byte Ed25519 key>",
            "not_before":"2026-11-28T10:00:00Z","not_after":null}]}
  ```

  `keys` is **oldest first** and holds **every key that ever signed**, including retired ones (so old checkpoints stay
  verifiable). `public_key` is standard base64 of the raw 32 bytes. Times are RFC 3339 UTC. `not_after` is `null` (or omitted)
  for the current key and a time for a retired one. The body is capped well under the adapter's 1 MiB; 10,000 keys would
  still fit, and the rotation limit (3.4) makes that unreachable.
- **Not-ready contract.** While the core has no key yet the route answers `503` with `{"error":"ledger key not minted"}`
  (the adapter treats 404 and 503 as "empty, keep waiting"); `404` only when the route is off (source is `file`). The adapter then waits; it never creates a key (a GET never mints).
- **Companion, for verifiers that speak signed notes:** `GET /v1/ledger/vkeys` returns `text/plain`, one C2SP vkey per line,
  oldest first, with the origin. It is a separate route because the JSON contract above cannot grow a field without
  breaking the adapter.
- **Caching:** `Cache-Control: no-cache` (a rotation must be seen at once); `ETag` of the body, `If-None-Match` honoured.
- **clearance-api** (the read-only service) serves the same two routes from the same table, so the read side does not need
  the core for them, exactly as it serves `GET /v1/keys`.
- Added to `docs/core.md` and `docs/clearance-api.md` and the OpenAPI/contract schemas under `contract/` and `schemas/`.

### 3.4 Rotation, `not_before` and `not_after`

- **Trigger.** An admin calls `POST /v1/ledger/keys/rotate` (admin principal, the existing `CLEARANCE_ADMINS`; recorded in the
  chain as `ledger.key.rotate`) or runs `clearance keys rotate` (the ledger arm of the single N-series rotation command, not a separate `clearance ledger rotate`) which calls it. Optionally `ledger.key.maxAge`
  (`CLEARANCE_LEDGER_KEY_MAX_AGE`, 24h to 8760h, default unset: never) rotates on schedule from the expiry loop.
- **Two phases, so the witnesses can learn the new key first** (the existing rule in `docs/core.md`, "add the new vkey to every
  witness's logs file *first*"). Rotation mints the new key and publishes it with `not_before` set in the future
  (`ledger.key.rotationLead`, default 10m, `CLEARANCE_LEDGER_KEY_ROTATION_LEAD`). The core keeps signing with the old key
  until `not_before`, then switches in the expiry loop, and sets the old key's `not_after` to that same instant in the one
  transaction. The cloud's `ApplyCellKey` closes the open key at the new key's `not_before`, so the published times and its
  rule ("a new key that starts at or before the key it replaces is refused; periods may not overlap") already match.
- **Invariants.** Exactly one key has `not_after` null at a time once the switch has happened; a pending key is the only
  one with `not_before` in the future. Rows are immutable except `not_after`. A key id is never reused. At most one pending
  rotation (a second request while one is pending answers 409). A hard cap of 1,000 keys per log.
- **A witness that has not learned the new vkey** rejects the first new-key checkpoint; the existing behaviour holds: the
  core publishes nothing the witness rejected and reports it (`state: witness-unavailable`). Tier 3 changes then wait per
  `ledger.tier3Wait`. The lead time exists to avoid this; whether a hosted witness is told automatically is open
  question 3.
- **Compromise** (a leaked key, not a routine rotation): rotate with `--emergency` (`not_before` now, no lead), and list the
  key's vkey with its checkpoints as suspect; a revoked-key flow like `POST /v1/keys/{kid}/revoke` for log keys is **out of
  scope** and noted as a later item.

### 3.5 Schema

One migration: `clearance_ledger_keys (key_id text primary key, origin text not null, public_key bytea not null
check (octet_length(public_key) = 32), not_before timestamptz not null, not_after timestamptz null, created_at ...)`,
the "one open key per origin" rule is enforced inside the store's transaction (a partial unique index on `(origin)` where
`not_after is null` covers the open key, and the pending key is the one row with `not_before` in the future), tested the way the
checkpoint table's rules are. Additive; the existing migrations' rules (`migrate_rules_test.go`) apply.

### 3.6 Config and chart

| Setting | Env | Chart value | Default |
| --- | --- | --- | --- |
| mode | `CLEARANCE_MODE` | `mode` | `standard` |
| key source | `CLEARANCE_LEDGER_KEY_SOURCE` | `ledger.key.source` | `file` |
| key store | `CLEARANCE_LEDGER_KEY_STORE` | `ledger.key.store` | `secret` |
| log name | `CLEARANCE_LEDGER_ORIGIN` | `ledger.origin` | `clearance-ledger` |
| rotation lead | `CLEARANCE_LEDGER_KEY_ROTATION_LEAD` | `ledger.key.rotationLead` | `10m` |
| max key age | `CLEARANCE_LEDGER_KEY_MAX_AGE` | `ledger.key.maxAge` | unset |
| readers | `CLEARANCE_LEDGER_KEYS_READERS` | `ledger.key.publish.readers` | `[]` (public) |

The existing `ledger.key` (the Secret *name* for the file source) is renamed under `ledger.key.existingSecret` with the old
key (a plain string, detected with `kindIs "string"`) kept accepted as `existingSecret` until the next MAJOR chart version,
with a deprecation line in the chart's NOTES (decided 2026-11-29); the chart's render-diff test (section 6) proves the old
values still render the old manifests. With `source: minted` the chart renders no key mount, adds the namespaced Role and RoleBinding for the `secret`
store, and the core's `CLEARANCE_LEDGER_KEY_FILE` is not set. Any `CLEARANCE_LEDGER_KEY_*` setting with the ledger off is
refused (the existing "would silently do nothing" rule).

### 3.7 Tests and done tests

Unit and property tests: key id derivation; mint-then-crash-then-restart adopts the stored key; two concurrent mints produce
one key (store create-only); `file` + `minted` together refused; the JSON round-trips through a copy of the cloud adapter's
strict decoder (checked in as a conformance fixture with the exact struct); `ParseCheckpointNote` verifies a checkpoint
signed by a retired key after a rotation; the table's immutability rules; fuzz the JSON writer's output through the
decoder. Integration: `hosted-recorder` start with a fake `KeyStore`; a real Postgres run of mint, rotate, switch.

**Done when**
- A fresh core with `source: minted` serves `503` then `200` with exactly one key; the body decodes with the cloud adapter's
  decoder (fixture test) and `clearance verify` accepts a checkpoint signed by it, offline, from the published vkey.
- After a rotation with a lead, the response lists both keys oldest first, the old key's `not_after` equals the new key's
  `not_before`, checkpoints on both sides of the switch verify, and a consistency proof across the switch verifies.
- No test, log or metric output contains the private key (a canary key's bytes are searched for in all captured output).
- With every new setting at its default the chart renders byte-identically to the previous release (golden render diff).
- A core started with `hosted-recorder` and `file` refuses to start with a message naming both.

### 3.8 Security notes

- The only thing that leaves the core is a public key. A GET cannot create a key. The route has no parameters.
- A key Secret holds a signing key whose compromise lets an attacker forge checkpoints, not alter the chain (the witnesses
  still hold the last checkpoint they cosigned, and the chain's own hashes are independent). Hence: create-only, never
  updated, Role limited to the core's namespace, and the `kms` backend as the target for hosted production.
- The `create secrets` permission is a real grant: anyone who can run code as the core's ServiceAccount can create
  Secrets in that namespace. The cell's pods run restricted, read-only root, non-root; the Role is the narrowest the API allows.
- Private key bytes: zeroed after use where the type allows; never in `/readyz`, which shows only the key id and `not_before`.

## 4. Feature 2: database IAM authentication

### 4.1 Behaviour

`database.auth` (`CLEARANCE_DB_AUTH`) is `password` (default, today) or `iam`. With `iam`:

- The DSN carries host, port, user and database and **no password**; the core refuses a password in the URL, `PGPASSWORD` or a
  passfile (the cloud's `pgconn.Config` refuses the same three), a unix-socket host, more than one host (no fallbacks),
  and any `sslmode` except `verify-full`. A token is only ever sent to a server whose certificate chain **and name** were
  verified.
- A `BeforeConnect` hook mints a short-lived token for every new physical connection and sets it as the password. Nothing is
  cached, written or logged; minting is local signing with the ambient credentials, so no network call of its own.
- **Pinned CA.** `CLEARANCE_DB_SSL_ROOT_CERT_FILE` (or `sslrootcert=` in the DSN) names a PEM bundle; with `iam` it is **required**
  and is the only trust root (`RootCAs` is exactly that bundle, not the system pool). The core embeds no bundle: a CA list
  baked into a release goes stale and is a second thing to patch. The chart mounts it from a ConfigMap
  (`database.tls.caConfigMap`, key `ca.pem`). `ServerName` is the DSN host. Minimum TLS 1.2.
- **Providers.** The token mechanism is a small interface (`TokenSource.Token(ctx, endpoint, region, user)`), selected by
  `CLEARANCE_DB_IAM_PROVIDER`. One is built: `aws-rds` (a SigV4-presigned `connect` request, 15-minute token, the AWS SDK's
  default credential chain, which includes pod-level role bindings). The interface is what lets another Postgres that
  issues IAM-style tokens (a managed Postgres on another cloud) be added without touching the pool code. Region comes
  from the endpoint host name or `CLEARANCE_DB_IAM_REGION`.
- **Who.** The same switch applies to the core's DSN and clearance-api's read-only DSN (`CLEARANCE_API_DSN`), with the API's
  own user and role, and to any other pgx pool (the Slack component's pool). The api's connection stays read-only
  (`default_transaction_read_only`), as today.

### 4.2 The writer's lock connection

The core's `pg.go` holds the **advisory writer lock on one dedicated, long-lived connection** and runs every write on it;
a separate pool serves reads. IAM changes two things there, and the plan must handle both:

- A token authenticates only the handshake, so the established lock connection outlives its token. That is fine and the
  plan does not recycle it. The pool's `MaxConnLifetime` is capped at 10 minutes in `iam` mode (the cloud's value), so pooled
  reads rotate onto fresh tokens and role changes.
- When the lock connection drops, today's core reconnects and retakes the lock (see the comment at `pg.go:479`). With `iam`
  the reconnect must mint a fresh token (`BeforeConnect` on the dedicated `pgx.ConnConfig` as well, not only the pool's).
  A test kills the lock connection and asserts the retake uses a new token. A failed mint is a failed reconnect (the
  core goes not-ready and retries), never a fallback to a password.

### 4.3 Chart

With `database.auth: iam` the chart renders `CLEARANCE_DSN` as a **plain env value** built from `database.connection.{host,port,name,user}`
and `sslmode=verify-full` (it contains no secret, so it needs no Secret), mounts the CA, sets `CLEARANCE_DB_AUTH=iam`,
`CLEARANCE_DB_IAM_PROVIDER` and the region, and **fails the render** if `database.existingSecret`, `cnpg.enabled` or
`externalSecrets.database.dsn` is also set (a clear message, like the existing "the core needs a database" `fail`). With the
default the `dbSecretName` helper is unchanged. The cell chart's top-level `database.{host,port,name,user,auth}` map onto
these one for one, so cloud-worker's rendered values need no translation layer beyond key paths.

### 4.4 Tests and done tests

Table tests lifted from the cloud's `pgconn_test.go` pattern (password present, no host, socket, fallbacks, `sslmode=require`,
`verify-ca`, no CA, region from host, region from env, missing region); an injected `TokenSource` proving a distinct token
per physical connection and that none is reused after it is minted; a pool-config test for the lifetime cap; the lock
reconnect test above; and an integration test against a Postgres configured for token auth is **not** possible in CI without
a cloud, so the done test that needs one is a live one (below).

**Done when**
- All refusals above are tests with the message asserted; `password` mode output is unchanged (render diff and the existing suite).
- The AWS provider's token passes the SDK's own `BuildAuthToken` shape check against a fake credential provider.
- **Live (a cell on a real database, run by the cloud's staging, not by Clearance CI):** the core starts with no password
  anywhere in its environment, Secret or ConfigMap; kill its lock connection and it recovers; the database log shows token
  logins; the CA pin fails closed against a wrong CA. This is the same "live verification expected" bar as every other feature.

### 4.5 Security notes

The token is a 15-minute credential and is sent only after `verify-full` succeeds. No password exists to leak, rotate or
scan for. The pinned CA is the only trust root, so a public CA cannot impersonate the database. The role the token maps to
should own only its database; that part is the deployment's (the cloud's provisioning already creates a role with no
privilege beyond its database). The AWS SDK enters `go.mod` (config and `feature/rds/auth`): it is isolated in
`internal/store/pg/iamauth` so no other package imports it, and the `go.sum` diff is reviewed on the PR.

## 5. Feature 3: no cluster-scoped binding for workload authentication

### 5.1 Why it exists

`internal/authn.WorkloadAuthenticator` authenticates an in-cluster caller by posting its projected ServiceAccount token to the
API server's `TokenReview` (audience-bound), using the core's own token to authorize that call. `create` on
`tokenreviews.authentication.k8s.io` is a cluster-scoped, non-namespaced permission, which is why the chart binds the core
and api ServiceAccounts to the built-in `system:auth-delegator` ClusterRole with a **ClusterRoleBinding**. A Role in a
namespace cannot grant it. A tenant namespace installed by a worker that may not create cluster-scoped objects therefore
cannot authenticate callers (today it sets `rbac.authDelegator: false` and every caller gets 401).

### 5.2 The design: a second, namespace-free way to verify the same token

`auth.workload.mode` (`CLEARANCE_WORKLOAD_AUTH`) is `tokenreview` (default, today's behaviour, needs the binding) or `jwks`.
With `jwks` the core verifies the projected token **locally**, as a JWT, against the cluster's own service-account issuer
keys, and calls no authentication API at all:

- The signing keys come from the API server's issuer discovery endpoints (`/.well-known/openid-configuration` and
  `/openid/v1/jwks`), fetched with the pod's own token and the cluster CA. Kubernetes' default RBAC already lets every
  ServiceAccount read those two paths (the built-in `system:service-account-issuer-discovery` binding), so **this adds no
  RBAC at all**. The issuer is taken from the discovery document at start (or pinned with `CLEARANCE_WORKLOAD_ISSUER`,
  recommended, so a discovery response cannot change it later).
- The core already contains this machinery: `NewForeignWorkloadAuthenticator` verifies a ServiceAccount token against an
  issuer's JWKS for a *different* cluster (the Tower path). `jwks` mode reuses it for the local cluster with the principal in
  the local form `<namespace>/<serviceaccount>` (not `<cluster>/<ns>/<sa>`), so provider, verifier, delegate and admin globs
  keep working unchanged. New code is the discovery fetch and the local-form mapping, not a new verifier.
- The checks are the same ones a federated token gets: signature, `iss`, `aud` equal to `CLEARANCE_AUDIENCE`, `exp`/`nbf`
  with the existing clock skew, `sub` of the form `system:serviceaccount:<ns>:<name>`.

**The honest difference.** `TokenReview` also asks the API server whether the token's bound object (the pod, the
ServiceAccount) still exists, so a token of a deleted pod is refused at once. A JWT check cannot see that. The plan keeps
the difference small instead of hiding it: `jwks` mode **requires** audience-bound, expiring projected tokens (a token with
no `exp`, or an `exp - iat` over `CLEARANCE_WORKLOAD_MAX_TOKEN_AGE`, default 1h, is refused), so a stolen token of a deleted
pod works for at most its remaining lifetime. This is the same exposure as the Tower path and every federated caller today.
A deployment that needs instant revocation of pod tokens stays on `tokenreview`. This is stated in `docs/install.md` and
in the chart's `values.yaml` comment next to the switch, not buried (open question 4).

**Alternatives considered.**

1. *Keep TokenReview, make the binding opt-in only* (it already is: `rbac.authDelegator`). Rejected as the whole answer: it
   documents the problem without solving it, and the "one ClusterRoleBinding for the group `system:serviceaccounts`" fix
   the cloud notes is the broad grant we want to avoid.
2. *A per-namespace ClusterRoleBinding generated by an admission policy* (what the cloud notes as the narrow infra option).
   Still valid as a deployment choice and needs no Clearance change; it just is not available to a plain namespace-scoped
   install, which is the requirement.
3. *`SubjectAccessReview`/other APIs*: all cluster-scoped, same problem.

`jwks` mode is the only option that works with a namespace-scoped install and no infrastructure cooperation.

### 5.3 Chart

`auth.workload.mode: tokenreview|jwks` (default `tokenreview`). With `jwks`: `rbac.authDelegator` is forced false (the
ClusterRoleBinding is not rendered, and setting both `jwks` and `rbac.authDelegator: true` fails the render, so the
unnecessary grant cannot be left behind); the core and api get `CLEARANCE_WORKLOAD_AUTH=jwks`, the issuer and max age;
the NetworkPolicy keeps its API-server egress rule (discovery uses the same endpoint; the comment on the rule
changes from "TokenReview" to "TokenReview or issuer discovery"). With the default, nothing changes.

With the three features on, **the chart renders no cluster-scoped object**: a render test asserts that no `ClusterRole`,
`ClusterRoleBinding`, `Namespace` or other cluster-scoped kind appears (the cloud's cell chart already runs this check on the
parent chart; the same check lands in the core chart's `tools/charttest`).

### 5.4 Tests and done tests

Table tests for the verifier: wrong `iss`, wrong `aud`, expired, `nbf` in the future, no `exp`, over-age, wrong key, `none`
algorithm, a key rotated out of the JWKS, a `sub` that is not a ServiceAccount, a token for another cluster's issuer;
principal mapping equality with the `tokenreview` result for the same token (the same table runs against both and asserts
the same principal string); JWKS refresh on an unknown `kid` with the existing rate limit; discovery failure at start
makes the core not-ready, never open. The existing fuzz targets extend to the new discovery document parser.

**Done when**
- The chart renders with no cluster-scoped object and the core serves authenticated in-cluster calls (live, a plain namespace
  where the installer has no cluster-admin).
- The same call is refused with the audience wrong, with an expired token, and with a token of another cluster.
- `tokenreview` mode, its RBAC and its tests are unchanged (golden render diff and the existing suite).

### 5.5 Security notes

The discovery endpoints are public to every ServiceAccount in the cluster by default, so reading them leaks nothing new.
The trust anchor moves from "the API server said so" to "the issuer's published keys said so"; both rest on the cluster CA
the pod already trusts, and the issuer is pinned by `CLEARANCE_WORKLOAD_ISSUER`. A cluster whose issuer is shared with
another cluster (two clusters, one issuer) would accept the other's tokens: the `sub` carries no cluster, so the plan
adds `CLEARANCE_WORKLOAD_ISSUER` as **required** with `jwks` and documents that a shared issuer is unsupported.

## 6. Cross-cutting: compatibility, tests, release

- **Compatibility.** Defaults equal today: `mode: standard`, `ledger.key.source: file`, `database.auth: password`,
  `auth.workload.mode: tokenreview`. A golden render of the chart with the previous release's values is compared byte for
  byte in `tools/charttest`; a start-up test boots the previous release's environment variables and expects no new refusal.
  The one rename (`ledger.key` to `ledger.key.existingSecret`) keeps the old key working for one release with a notice in
  `NOTES.txt`, and `docs/upgrade.md` says so. Existing migrations are untouched; the new table is additive and created on
  start like the others.
- **Order independence.** Each feature lands and releases alone and works in `standard` mode; `hosted-recorder` is the last
  PR and only composes them. A self-hosted install can take feature 2 or 3 without feature 1.
- **Docs** (the house rule: docs with the code): `docs/core.md` (env table, the evidence ledger "Keys" section), `docs/install.md`,
  `docs/upgrade.md`, `docs/clearance-api.md`, `docs/provider-protocol.md` if the principal form is touched.
- **Public repo hygiene.** No account ids, ARNs, hostnames or bucket names in code, fixtures or docs; examples use
  `example.invalid`, `region-a`, `<key arn>`.

## 7. Proposed PR split for jfillman/clearance

Since 2026-11-29 (decision A-33, no new series) these are packages of the main spec, in its C-series
(`specs/clearance-autopilot/spec.md`). Each is one reviewable PR, a minor-version release, every one default-off. They are
ordered by what the cloud needs first.

| Package | Contents | Depends | Release gate |
| --- | --- | --- | --- |
| C-22 | Feature 3: `auth.workload.mode=jwks`, local-cluster issuer discovery (AW-3's single helper), principal mapping, chart switch and the no-cluster-scoped-object render test, docs | AW-3 | unit and fuzz tests, golden render diff, live check in a plain namespace |
| C-18 | Feature 2: `database.auth=iam`, `iamauth` package, the lock-connection reconnect, chart DSN and CA mount, docs | none | tests above; live check by the cloud's staging |
| C-19 | Feature 1a: `clearance_ledger_keys`, `KeyStore` interface, `secret` store, mint on first start, `GET /v1/ledger/keys` and `/vkeys`, api routes, contract and schema, namespaced Role, `ledger.key` map, docs | none | adapter-decoder fixture, retired-key checkpoint test |
| C-20 | Feature 1b: rotation (`POST /v1/ledger/keys/rotate`, the ledger arm of `clearance keys rotate`, lead and max age, the expiry-loop switch) | C-19 | rotation and consistency-across-switch tests |
| C-21 | `CLEARANCE_MODE=hosted-recorder` preset: the validations in section 2, `/readyz` `mode`, the token routes' `501`, chart `mode` key | C-18, C-19, C-20, C-22 | refusal tests, standard-mode golden diff |
| (later) | The `kms` key store and the shared KMS signer (also `signing.kms`). No new package: noted under N-8 and C-13 | C-19, the Ed25519-in-KMS check | needs the Ed25519 check; its own spec update |

Former label to package, for readers of the PR discussion:

| Former label | Package |
| --- | --- |
| CC-1 | C-22 |
| CC-2 | C-18 |
| CC-3 | C-19 |
| CC-4 | C-20 |
| CC-5 | C-21 |
| CC-6 | none (the shared KMS signer, bullets under N-8 and C-13) |

C-22, C-18 and C-19 are independent and can be built in parallel by separate sessions; each touches different packages
(`internal/authn`, `internal/store/pg`, `internal/ledger`) and `charts/clearance` templates in different files, with the
shared `values.yaml` merged in order. A tag and a chart release follow each merge; the cloud takes C-19, C-18 and C-22 as
they ship (section 8). The append and sync API is its own spec PR, started right after C-19.

## 8. What clearance-cloud does afterwards

Nothing here is built now; the cloud work follows the Clearance releases and is listed so the contracts are agreed once.

1. **Cell chart** (`charts/cell`): bump the core dependency and the image digest to the first release with C-19; set
   `cellKeys.path` to `/v1/ledger/keys` and give the worker `CLOUD_WORKER_CELL_KEYS_URL_TEMPLATE=http://clearance-core.{namespace}.svc:8080/v1/ledger/keys`
   (the adapter already accepts plain http to an in-cluster `*.svc`); set `clearance.ledger.enabled`, `ledger.key.source: minted`,
   `clearance.database.auth: iam` with the CA ConfigMap, `clearance.auth.workload.mode: jwks`, and `clearance.mode: hosted-recorder`
   when C-21 ships. Remove the `rbac.authDelegator: false` workaround and the gap list in `docs/cell-chart.md` item by item.
   The chart's "no cluster-scoped object" CI check keeps passing and now also means callers authenticate.
2. **Worker and adapter.** No adapter change is needed: the JSON is the adapter's own contract. Confirm in a test that the
   adapter accepts a future `not_before` for a pending rotation key and that `ApplyCellKey` closes the open key at it (section
   3.4); if either refuses, fix it there. The `cellkey` step's rotation pickup stays "the next run"; a push is separate.
3. **Policy.** The tenant key policy and the cell role grant are unchanged for `secret` (the key lives in a Secret, not KMS).
   When the shared KMS signer lands, the cell role gains `Sign` and `GetPublicKey` on a dedicated log-signing key and the key-policy module
   and the drift check (`keypolicy`) change in the same PR. The database role keeps no password; the `rds_iam` membership the
   provisioning step already makes is what feature 2 uses. The cell's NetworkPolicy keeps API-server egress narrowed to the
   endpoint addresses, now used for issuer discovery rather than TokenReview.
4. **Docs.** `docs/provisioning.md` ("The interface the clearance hosted-recorder must implement") is replaced by a link to
   the Clearance docs and this plan's section 3.3, since the contract it described now exists.

### Rollout order

1. Merge this plan (owner approval). 2. C-19, C-18, C-22 in any order (parallel). 3. Clearance release; cloud bumps its chart
dependency and digest and sets the three switches in a staging gitops overlay. 4. Live: provision a staging tenant from
nothing; the `cellkey` step completes; the tenant isolation suite and the 10-minute budget run (CS-1's done tests, which
are still pending the staging deploy). 5. C-20 (rotation) and a staged rotation drill. 6. C-21 (`hosted-recorder`) and
the cell chart's mode check. 7. The KMS signer once the KMS Ed25519 question is settled.

## 9. Open questions for the owner

1. **Where the log private key lives in a hosted cell.** Ship the `secret` store first (any Kubernetes; the key is a Secret the
   core creates in its own namespace, protected by etcd encryption at rest) and move to a `kms` signer (non-exportable)
   later (the shared KMS signer, no package yet)? Or hold the cell for the KMS signer? It depends on the KMS offering Ed25519 signing in our region, which
   needs a check before that signer is scoped; if it does not, the choice is envelope encryption or an ECDSA log key (which the
   signed-note ledger format does not support).
   **Decided 2026-11-29.** The `secret` key store ships first. The `kms` signer comes later, after the Ed25519-in-KMS check. It is not a package yet: N-8 and C-13 carry the shared-signer bullet.
2. **Is a namespaced `create secrets` Role acceptable** for the core's ServiceAccount in a tenant namespace, given the cell's
   restricted pods? If not, the key must go to KMS first or into the database sealed under a data key (a third backend).
   **Decided 2026-11-29.** Yes: a namespaced `create secrets` Role for the core's ServiceAccount in a tenant namespace.
3. **Witness onboarding on rotation.** Should the hosted witness learn a pending key automatically (a registration call the
   core makes at rotation, outside this plan's scope), or stay an operator step with the lead time as the window?
   **Decided 2026-11-29.** The witness learns a pending cell key automatically, but never from the core. It reads the cloud's own record of cell keys, the one the cloud-worker's `cellkey` step writes with its no-overlap rule. Two separate windows, so a late `cellkey` run cannot make a valid rotation fail: the witness accepts a pending key whose `not_before` is still at least a **minimum witness notice** away when it learns it (`witnessMinNotice`, a cloud setting, for example 2m: enough to load the key before the switch, and much shorter than the lead); the core's `rotationLead` must be at least the `cellkey` run interval plus `witnessMinNotice` plus a margin, so the worst-case pickup still leaves the notice. Emergency rotations stay an operator approval. The core makes no registration call, so this plan's core scope does not change; the cloud side is a Clearance Cloud CS-series item, and its done test rotates with a deliberately delayed `cellkey` run (the pickup arriving after most of the lead has passed) and shows the witness still accepts before the switch, plus a negative where the pickup arrives after `not_before - witnessMinNotice` and the core reports `witness-unavailable` instead of publishing. The cloud sets both values for the hosted cell.
4. **`jwks` mode and instant revocation.** Is a token lifetime bound (default 1h) acceptable for the cell, given that
   `TokenReview` would also catch a deleted pod? If not, the cell keeps `tokenreview` and the infrastructure grants
   `system:auth-delegator` per namespace (alternative 2).
   **Decided 2026-11-29.** `jwks` mode with the 1h token bound, as recommended.
5. **Unauthenticated `GET /v1/ledger/keys`.** Public like `GET /v1/keys`, protected by NetworkPolicy in a cell. Or require a
   service-account token and add a token to the cloud adapter?
   **Decided 2026-11-29.** Unauthenticated `GET /v1/ledger/keys`, guarded by NetworkPolicy in a cell.
6. **Scope of `hosted-recorder`.** Is "no clearance tokens, ledger required, minted key only" the right definition, and
   may the append and sync API (CS-2) be a separate spec, or should it be part of C-21?
   **Decided 2026-11-29.** The hosted-recorder definition stays as written. The append and sync API is its own spec PR, started right after C-19, because staging's outbox drain already fails without it.
7. **The AWS SDK in the open core.** Isolated in one package, off by default. Acceptable, or should the token source be an
   external helper process the core execs (more moving parts, no SDK in `go.mod`)?
   **Decided 2026-11-29.** The AWS SDK goes in-process, isolated to the `iamauth` package behind the `TokenSource` interface, used only when `database.auth=iam`.
8. **Rotation policy.** Default never (`maxAge` unset), or a default maximum age for `minted` keys (for example 1 year)?
   **Decided 2026-11-29.** The core default is never. The hosted cell chart sets `maxAge` 8760h, plus a `rotationLead` of at least the `cellkey` interval plus the witness's minimum notice plus a margin (decision 3), in the same release as the decision-3 witness path.
9. **Renaming `ledger.key`** to `ledger.key.existingSecret` with a one-release alias, or leave `ledger.key` and add
   `ledger.keySource`: a smaller change to existing values files, a less tidy chart.
   **Decided 2026-11-29.** Rename `ledger.key` to a map with `ledger.key.existingSecret`. A string value stays accepted as `existingSecret` (detected with `kindIs "string"`) until the next MAJOR chart version, not just one release, with a NOTES deprecation line and the render-diff test.
