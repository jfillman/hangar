# Clearance core: the append and sync API for a hosted recorder

Written 2026-11-29. Owner decision 6 in [clearance-core-hosted-cell.md](clearance-core-hosted-cell.md) (2026-11-29): the append and
sync API of `hosted-recorder` mode is its own spec PR, started right after C-19, because staging's audit outbox drain already
fails with "the cell client is not configured". A plan only: no code, nothing applied, no repo other than this one changed.
Per the rule for specs, it gets owner approval as this PR before any code is written, and neither `spec.md` is edited here
(section 8 proposes the package cards; the owner approves the plan first).

Read at: hangar `origin/main` (the hosted-cell plan, `specs/clearance-cloud/spec.md` sections 4 and 8, the C-series of
`specs/clearance-autopilot/spec.md`), clearance `origin/main` (`internal/evidence`, `internal/ledger`, `internal/store`,
`internal/server/records.go`, `docs/core.md`), and the cloud's published provisioning docs, used only to learn the shape of
the contract it expects (section 2.4). No private code or identifier is copied here.

## 0. The rule this plan keeps

Product separation (owner, 2026-11-22: "We MUST maintain separation"): Clearance gets generic concepts only. Nothing here names
a tenant, a portal, a plan, a control plane or a cloud service of ours. The open core learns three generic things, each
useful to a self-hosted install on its own and off by default:

1. A **registered appender**: a named, authenticated caller that records batches of claimed events with idempotency keys.
2. A **mirrored stream**: a verified, verbatim copy of another Clearance chain, kept beside the instance's own chain.
3. A **receive** setting (`sync.receive.enabled`) that turns the two on. `hosted-recorder` is still a validated preset
   (section 2 of the hosted-cell plan): it requires `sync.receive.enabled`, and defines nothing else.

A stranger can read these as "a collector that accepts batches" and "an archive that holds another instance's chain". A
central collector for several self-hosted installs is a legitimate use. "Tenant" appears below only as the word the
cloud's idempotency key uses; the cell does not interpret it.

Existing installs are unaffected by construction: every setting defaults to today's behaviour, the new tables are additive,
and the chart renders byte-identical output with defaults (the same render-diff test as the hosted-cell plan, section 6).

## 1. What is asked, and what the code does today

| Need | Today in the core | Needed |
| --- | --- | --- |
| Many records in one call | `POST /v1/records` takes one record per call, from a registered provider (`internal/server/records.go`) | A batch route with per-entry results and one durable commit |
| Idempotent delivery | `POST /v1/records` de-duplicates by provider, kind, `source.name` and `source.event_id` (O-1, `store.EventRecord`), one record at a time, under `eventMu` | The same de-duplication, per entry, in a batch, with a refusal when a key is reused for a different body |
| Records of another chain | None. The core has one chain, one writer (the advisory lock) and a ledger whose entry `i` is chain record `seq i`. `evidence.Seal` assigns `seq` and `prev_hash` itself | A way to hold a chain sealed elsewhere without re-sealing it (section 3.2) |
| Verifying a chain a caller sends | `evidence.Verifier` (`Resume`, `Add`) checks `seq`, `prev_hash` and the recomputed hash, but only the core's own startup and `clearance verify` use it | The same verifier on the receive path, from a held head, and in a package the cloud can import (section 3.1) |
| Checkpoint of another chain | The ledger signs the core's own checkpoints; `clearance verify` checks signed notes offline | Accept and verify a signed checkpoint of a mirrored stream (section 4.3) |
| Back-pressure | None on writes | `429` with `Retry-After`, per caller |
| A caller that is a machine in another namespace | `WorkloadAuthenticator` (`tokenreview`) or, after C-22, `jwks` | Use them; no new authentication mechanism (section 5) |

Facts from the code that shape the design:

- **A sealed record cannot be appended to another chain.** A record carries its chain's `seq`, `prev_hash` and `hash`, and the
  hash covers all of it. The cell's own chain has its own head. So "records arrive in the cell" means two different things
  (section 2): events the cell seals itself, and records someone else sealed that the cell must keep exactly as they are.
- **The ledger holds hashes of the cell's own chain only.** `ledger.Service.feed` adds chain hashes to the log in `seq`
  order and the log must never be ahead of the chain (`ErrChainBehind`). It is a single log per core.
- **The chain signs nothing per record.** Integrity is the hash chain; the signatures are on ledger checkpoints (a signed
  note over a Merkle root) and on attestations. The cloud spec's wording "each record's hash chain and signature" is read
  here as the hash chain plus the signed checkpoint that covers it (open question 4).
- **The provider registry already is the authorization model for writes.** A provider has a name, principal globs and an
  optional `kinds` list (`prov.matches`, `prov.mayWrite`). The new appender reuses it rather than inventing a second.

## 2. Two producers, one API surface

### 2.1 The two producers

| | Producer A: the operator's audit outbox drain | Producer B: a customer's in-cluster core (CS-2) |
| --- | --- | --- |
| What it sends | Events *about* the instance: a person was added, a key policy drifted, a tenant was provisioned. Unsealed, claimed, no chain of its own | The core's own sealed evidence chain, record by record, and its signed ledger checkpoints |
| Who seals | The receiving instance, into its own chain | The sender, already; the receiver must not change a byte |
| Ordering | Per sender, by the sender's rows; the receiver sees an opaque key | By the chain's own `seq`, gap-free |
| Resumable by | The sender's own bookkeeping (it deletes nothing, marks acked) | The receiver's held head (`GET /v1/sync/streams/{id}`) |
| Idempotent by | An opaque per-entry key | The `(seq, hash)` itself: re-sending a held record is a no-op, a different hash at a held `seq` is a fork |
| Trust | The sender is trusted to say what happened, no more: every field is **claimed** | The sender is trusted for nothing: the chain and the checkpoint signature are verified |
| Identity | One workload (the drain) | One workload per stream (the sender, or the front door acting for it) |

### 2.2 One route or two: two routes, one layer

**Decision proposed: two routes** that share everything under them (authentication, limits, back-pressure, error shape,
acknowledgement semantics, the batch verifier library and the chart settings):

- `POST /v1/sync/entries` for producer A (section 3.1).
- `POST /v1/sync/records` and `POST /v1/sync/checkpoints` for producer B (section 3.2, 4.3), the names the cloud spec's
  section 4 already publishes.

Why not one route with a discriminator: the two differ in the one thing a route's contract is about, who owns the sequence.
For A the receiver mints `seq` (the record joins the receiver's chain, the ledger sees it, it can be a "decision-adjacent"
fact). For B the sender owns it and the receiver must refuse to renumber. One route with a flag would let a bug or a hostile
caller turn "append my claim" into "append a record that claims to be the other chain", or the reverse, and would force one
size limit, one ordering rule and one error vocabulary on two different jobs. Two routes also let the registry say, per
caller, which of the two it may use: the drain may not write a stream, an ingest front may not write entries. They are one
API in the sense that matters to the cloud's `Append` contract and to a customer: one document (`docs/sync.md`), one schema
file, one auth model, one set of limits, one acknowledgement vocabulary.

### 2.3 Who calls which

- The cloud's drain (producer A) calls `POST /v1/sync/entries` on the tenant's cell, with a workload token.
- A customer's core (producer B) syncs to a **receiver that speaks the same protocol**. In the cloud, that receiver is the
  cloud's own ingest front (CS-2), which authenticates the customer's federated identity, re-verifies, meters, and then
  calls the cell's `POST /v1/sync/records` with its own workload identity; the cell verifies again (section 6). A Regulated
  customer or a self-hosted install can point a core at a receiving core directly: the protocol is identical, which is also
  how the protocol is tested without the cloud.
- Only the receiving side's routes are in this plan. The sending client is section 7's C-26.

### 2.4 The contract the cloud expects, stated generically

The cloud's drain was built against `Append(tenant, entries) -> acked`: entries in order; `acked` is how many from the front
the receiver stored; an entry whose idempotency key the receiver already holds counts as stored and is not appended again;
the receiver must not store anything after the first failure; the key is `<tenant id>/<outbox row id>`; a retry may resend
the whole tail. Section 3.1 implements exactly that, so the cloud's client is a thin mapping (section 9). One thing the
contract could not say, because there was no receiver, is what happens to an entry the receiver will *never* accept; that is
open question 5.

## 3. The wire contract

All routes are JSON over HTTPS on the core's existing listener, `Content-Type: application/json`, strict decoding
(`strictDecode`: unknown fields refused), UTF-8, no NUL. Every response is JSON with `Cache-Control: no-store`. Times are
RFC 3339 UTC. Hashes are lowercase hex SHA-256 as the evidence chain already writes them.

### 3.1 `POST /v1/sync/entries` (producer A)

Request:

```json
{
  "provider": "<registered appender name>",
  "entries": [
    {"key": "<opaque idempotency key>", "kind": "audit.event", "ts": "2026-11-29T10:00:00Z",
     "record": { "action": "...", "actor": {"type": "...", "id": "..."}, "target": {"type": "...", "id": "..."},
                 "before_sha256": "...", "after_sha256": "...", "result": "...", "detail": {} }}
  ]
}
```

- **`provider`** names a registered provider (the existing registry, `CLEARANCE_PROVIDERS`), which must list `sync.entries`
  among its allowed routes and `audit.event` among its `kinds`. The caller's principal must match the provider's globs.
- **`key`** is opaque to the receiver: 1 to 200 printable ASCII characters, no whitespace. The cloud's
  `<tenant id>/<outbox row id>` fits. It becomes the record's `source.event_id`, and the provider name becomes `source.name`,
  so the existing de-duplication (O-1) is the idempotency check, unchanged. **Scope:** a key is unique per
  (provider, kind) inside one instance. A cell serves one tenant, so "per tenant cell" is the instance itself; the tenant
  prefix inside a key is a convention of the sender and is not parsed. Keys are never expired: they live as long as the
  records they name, because the chain is the index.
- **`kind`** is, in this plan, only `audit.event`: the one new generic record kind (section 4.1). The entries route refuses
  every other kind, so it cannot be used to write a decision, a clearance, an exception or an observation. Those stay on
  the routes that decide them.
- **`record`** holds the kind's fields. Everything in it is **claimed** (the receiver did not observe it); only `provider`
  and the receive `ts` are verified, as for any provider record. `ts` in the entry is the sender's time, kept as a claimed
  field, never as the record's `ts`.

Response `200`:

```json
{
  "acked": 2,
  "entries": [
    {"index": 0, "seq": 1204, "hash": "<hex>", "duplicate": false},
    {"index": 1, "seq": 1190, "hash": "<hex>", "duplicate": true}
  ],
  "stopped": null,
  "head": {"seq": 1204, "hash": "<hex>"},
  "assurance": "recorded-not-checkpointed"
}
```

- **`acked`** is how many entries from the front are now **durable and idempotent**: committed in the receiver's Postgres
  chain (the transaction returned), so a restart, a failover or a replay cannot lose or double them. `entries` lists those
  `acked` entries only, in order, each with the chain `seq` and `hash` it has (or had: `duplicate: true` means the key was
  already held and the existing record is returned, as `POST /v1/records` does today).
- **What "acked" does not mean:** it does not mean
  the ledger has the record's hash, and it does not mean a witness has countersigned it. The ledger adds the hash on its
  own loop within about a second, and a checkpoint covers it within the configured interval plus witness time
  (`CLEARANCE_LEDGER_CHECKPOINT_INTERVAL`, default a minute). `assurance` is the state of the *last* entry:
  `recorded-not-checkpointed` at ack time. A sender that needs the later state reads it from the existing record routes
  (`assurance` is already served beside each record). There is deliberately no "wait until checkpointed" parameter
  (open question 9): a request must not hold a writer slot for a witness's latency.
- **`stopped`** is `null` when every entry was acked. Otherwise it names the first entry that was not, `{"index": n,
  "code": "<code>", "retryable": true|false, "message": "..."}`, and nothing after it was stored.

**Partial-batch failure.** The receiver validates the whole batch first (shape, sizes, key format, kind, provider,
duplicate keys inside the batch), with no writes, then appends the longest valid prefix **in one transaction** (the existing
`Store.Atomic`), so the response is all-or-nothing for the prefix it names. A commit failure acks nothing and answers `503`
(retry). Within a batch the order is the request's order. The receiver never skips an entry to store a later one: this is the
cloud's "a batch never skips" rule, enforced on the receiving side too. Codes:

| `code` | Meaning | `retryable` |
| --- | --- | --- |
| `invalid-entry` | The entry fails the kind's schema or a size limit | false |
| `key-reused` | The key is held, but for a different body (the stored record's claimed fields differ from this entry's) | false |
| `kind-not-allowed` | A kind other than the entries route's | false |
| `store-unavailable` | The database refused or timed out | true |

A non-retryable `stopped` makes the sender's queue stuck behind one entry. That is a sender policy, and the cloud's
(question 5); the receiver's contribution is that the answer is precise, stable and names the entry.

**Entries are decoded one at a time.** The envelope (`{"entries": [...]}`) is decoded strictly and a malformed envelope, an
unknown envelope field, an empty or over-long `entries` is a batch-level `400`. Each entry is then decoded and checked
separately, so an entry with an unknown field, a wrong type or a bad shape is an entry-level `invalid-entry` with a `stopped`
index: the entries before it are acked and the drain can park exactly that entry (question 5). An unknown field never
becomes a batch-wide `400`.

Batch-level refusals have an HTTP status instead of a `200`: `400` (envelope not JSON, unknown envelope field, empty or
over-long `entries`),
`401` (not authenticated), `403` (authenticated, not this provider or not this route), `413` (over the size limits),
`415`, `429` and `503` (section 3.4).

**Ordering and resumability.** Entries are appended in request order, batches in arrival order. The receiver has no
cross-batch order to enforce: keys are opaque and a sender with several replicas is told to serialise per tenant (the cloud
already does, with a session lock). Resumability for A is therefore the sender's: it resends from its first unacked entry;
duplicates cost one index read each and change nothing.

### 3.2 `POST /v1/sync/records` (producer B)

Request:

```json
{
  "stream": "<stream id>",
  "from": 5000,
  "prev_hash": "<hex head of the record before `from`, or the genesis hash for 0>",
  "records": [ { "seq": 5000, "prev_hash": "...", "hash": "...", "...": "the sealed record, exactly as stored" } ]
}
```

- A **stream** is a registered mirror of one other chain (section 4.2). The id is a short opaque token the stream was
  registered with; it carries no tenant meaning.
- **`records`** are the sender's stored records, canonical JSON as `evidence.Seal` produced them (`hash` included), in `seq`
  order starting at `from`. The receiver stores their canonical bytes **verbatim**.
- **`from`/`prev_hash`** state the continuation point so a mismatch is caught before any record is read.
- **`checkpoint`** (optional field, required for a stream registered with `binding: checkpoint`): a sender-signed
  checkpoint note `M` (size above or equal to the batch end `N`, the last `seq` plus one) and the RFC 6962 consistency proof
  from `N` to `M` (`consistency_proof`). A batch ends at `N <= M`, never necessarily at a checkpoint. See "Binding a
  continuation to its sender" below.

The receiver holds, per stream, a head `(count, hash)`. Verification before write (details in section 6) uses
`evidence.Resume(head)` and `Add` for each record, so a gap, a changed link or an altered body is found at the first bad
record, by index, with the verifier's own message.

Response `200`:

```json
{
  "stream": "<id>",
  "accepted": 120,
  "skipped": 30,
  "head": {"count": 5120, "hash": "<hex>"},
  "attested_count": 5000,
  "stopped": null
}
```

- **`accepted`** is the number of **new** records now durable in the stream (committed). **`skipped`** is the number that
  were already held with an identical hash (a resend). **`head`** is the stream's head after this call: the highest
  accepted sequence is `head.count - 1`. This is the cloud spec's "returns the highest accepted sequence", plus the hash so
  the sender can check it against its own chain.
- **`attested_count`** is how many leading records are covered by a verified checkpoint of the sender's (section 4.3); the
  rest are held but unattested.
- **Overlap.** `from` may be below the held count: records `from .. count-1` must equal the held ones byte for byte (checked
  by hash, then by canonical bytes) and are counted in `skipped`. A different hash at a held `seq` is a **fork**: `409`
  `fork`, nothing stored, and the receiver records the refusal (section 4.4).
- **Gap.** `from` above the held count answers `409` `gap` with the head, so the sender rewinds. The receiver never stores a
  record it cannot link.
- **Binding a continuation to its sender.** A hash chain alone cannot say whose chain a continuation is: two chains that share
  a restored head and then diverge both pass `evidence.Resume(head)` and `Add` on the other's stream, and the wrong one
  would be committed and the right one then looks like a fork. So a stream is registered with a `binding`:
  - **`checkpoint` (the hosted default).** Every batch carries a sender-signed checkpoint `M` (a C2SP signed note, verified
    against the stream's registered vkeys and origin) and an **RFC 6962 consistency proof** from the batch's end size `N` to
    `M`. A batch may end at any `N` with `N <= M` and `N - from <=` the batch limit, so a backlog whose first signed
    checkpoint is beyond the batch limit still drains in bounded batches, each against the same (or a later) signed
    checkpoint. Before anything is committed the receiver verifies the batch's records, computes `root(N)` over the held
    hashes plus the batch's hashes (with the frontier of section 4.2 when the stream is anchored), and verifies that the
    proof links `root(N)` to the signed `root(M)`. A continuation from another chain cannot link to a root signed by this
    stream's key, so it is refused before durable acceptance, never stored and never later misreported as a fork. Records,
    head, `attested_count` and the `sync.accepted` record commit together, and the batch is **all-or-nothing**: a record that
    fails, a root that does not link, or a bad proof stores nothing and names the bad index (a proof failure is `bad-proof`).
    The records up to `N` are attested by the proof (the signed tree contains them as a prefix), so `attested_count` becomes
    `N`; records above `N` are not counted until the receiver holds them. The note `M` is kept with the batch and its
    checkpoint row is stored once the receiver holds `M` records (section 4.3 step 4 is unchanged). This is a **per-batch
    sender signature plus a proof, not a per-record signature**: the chain is unchanged, which keeps decision 4 of the open
    questions. The stream trails only to the **latest checkpoint the sender has**, not to batch-aligned checkpoints, and needs
    the sender's ledger on (the hosted chart turns it on, decision 12). `POST /v1/sync/checkpoints` still exists for a
    checkpoint that arrives alone (a newer one over records already held).
  - **`none`.** For a stream whose sender has no ledger (decision 12: allowed and labelled). Records are held on the strength
    of the authenticated principal, the registered anchor and the chain, and are `received`, never `attested`. The receiver
    states plainly that it cannot tell a wrong continuation from the right one until a checkpoint arrives. If a later signed
    checkpoint's root does not match the held hashes, the stream is marked `diverged`, stops accepting writes and records
    one `sync.refused`; nothing is deleted (the stored rows are the evidence), and recovery is an admin registering a fresh
    stream id from a new anchor. The hosted product never registers `binding: none`.
- **Partial failure.** For a `binding: none` stream, records are verified in order from the head; the longest valid prefix is committed in one transaction
  and `stopped` names the first bad record: `{"index", "seq", "code", "message", "retryable"}` with codes `chain-broken`
  (bad `seq`, `prev_hash` or hash, with the verifier's reason), `invalid-record` (schema, size or not storable),
  `store-unavailable`. A tampered record is `retryable: false` and is recorded (section 4.4); in a `none` stream the prefix
  before it stays accepted, because it verified; in a `checkpoint` stream nothing is stored (above).
- **`GET /v1/sync/streams/{id}`** returns the state a sender resumes from: `{"stream", "head": {count, hash},
  "attested_count", "checkpoint": {"size", "root", "received_at"}|null, "lag_hint": ...}`. It is read-only and served by
  clearance-api as well.

**Ordering and resumability by sequence.** The chain gives the order. A sender resumes from `head.count` (it asks, or
learns it from any response), may resend any overlap, and may send several batches pipelined only if each starts where the
previous one ended; the receiver serialises per stream and answers a batch that arrives out of order with `gap`.

### 3.3 Size limits

Numbers are proposed defaults, configurable down and capped by a compile-time ceiling, to be fixed by the load test in C-24
and C-25 (the code I read does not state a body cap for `POST /v1/records`; C-23 records the existing one so the new limits
are not looser by accident).

| Limit | Default | Ceiling | Refusal |
| --- | --- | --- | --- |
| Entries per batch | 100 | 500 | `400` |
| Body per entries request | 1 MiB | 4 MiB | `413` |
| One entry's canonical record | 16 KiB | 64 KiB | `invalid-entry` |
| Any string field | 4 KiB (the existing `MaxFieldText`) | 4 KiB | `invalid-entry` / `invalid-record` |
| Records per mirror batch | 500 | 2000 | `400` |
| Body per mirror request | 4 MiB | 16 MiB | `413` |
| One mirrored record | 64 KiB | 256 KiB | `invalid-record` |
| Checkpoint note | 8 KiB | 16 KiB | `413` |
| Idempotency key | 200 characters | 200 | `invalid-entry` |

**The limits are independent, and the sender sizes by bytes.** Entries per batch times the per-entry limit can exceed the body
limit (100 x 16 KiB is 1.6 MiB against 1 MiB), because real entries are about 1 KiB; the body limit is the binding one. So a
sender must size a batch by **encoded bytes** as well as count: it fills a batch until it holds the configured entry count
or adding the next entry would take the encoded request past the body limit (the receiver returns its `max_body` in every
`413`, and the sender's default is the 1 MiB default). A `413` on a batch of more than one entry is answered by **halving**
the batch and resending (the prefix that fits first); a `413` on a single entry is a non-retryable local fact, and the sender
parks that entry. The receiver refuses to start if the per-entry limit plus the envelope is larger than the body limit, so a
single valid entry always fits.

A mirrored record larger than the existing per-record limits of the core that wrote it cannot exist, so a record over the
ceiling is a sign of tampering and is refused, not truncated.

### 3.4 Back-pressure

- **`429 Too Many Requests` with `Retry-After`** (integer seconds) when a caller exceeds its rate
  (`sync.receive.rate`: a token bucket per authenticated principal, requests and bytes), or when the writer queue is deeper
  than `sync.receive.maxQueue`. The body is `{"error": "...", "retry_after": n}`. A `429` stores nothing, so a retry is
  always safe.
- **`503` with `Retry-After`** when the store is unavailable, the receiver is shutting down, or the core is not the leader
  (the single writer holds the lock elsewhere).
- **The ledger is not back-pressure.** If the ledger cannot checkpoint (witness outage), records are still accepted and
  `assurance` says `recorded-not-checkpointed`; only tier 3 clearance waits, as today (`ledger.tier3Wait`). A receiver that
  stopped accepting evidence because a witness was slow would turn a witness outage into data loss at the sender's queue.
- Senders honour `Retry-After` first and fall back to their own exponential back-off (the cloud's: `1s * 2^(n-1)`, capped at
  15 minutes). A sender must not retry a `4xx` other than `429`, `409 gap` (rewind, then retry), `408`, and `413` (never unchanged: it
  resends a smaller batch, section 3.3).

## 4. How entries become chain records and ledger leaves

### 4.1 Entries: sealed into the receiver's own chain

Each acked entry is **one record in the receiver's chain**, sealed by the existing `evidence.Seal` with the provider's writer
(`prov.Writer()`), so it has the receiver's `seq`, `prev_hash` and `hash`, the v1 envelope, and the same verified set a
provider record has (`provider` and `ts` verified; everything else claimed).

- **The new kind `audit.event`** (generic: an event about the instance, recorded by a registered provider). Fields:
  `action` (dotted lowercase name, at most 128), `actor` and `target` (`type` and `id`, short strings), `before_sha256` and
  `after_sha256` (hashes of the thing before and after, never the thing: the cloud's drift records already work this way),
  `result` (`ok`, `refused`, `failed`), `detail` (a flat map of short strings, at most 16 keys), `occurred_at` (claimed). It is
  additive to the evidence schema, in the way O-1's kinds were (verify passes across the boundary on a copy of a lab chain).
  `POST /v1/records` accepts it too, so a provider that sends one event at a time uses the existing route and gets the same
  record (open question 6).
- The idempotency key is `source.event_id` and the provider is `source.name`. The existing lookup
  (`Store.EventRecord`) decides "held or not". For a held key the receiver rebuilds the entry's claimed fields and compares
  them to the stored record's; equal is `duplicate: true`, different is `key-reused`.
- **Ledger leaf.** The record is in the chain, so the ledger's `feed` adds its hash as entry `seq` on its next step, and a
  witnessed checkpoint moves `assurance` to `checkpointed` (`PutLedgerCheckpoint`), with no change to the ledger. One entry,
  one record, one leaf. A batch of 100 entries is 100 leaves; the cell's log grows with the number of events, which the
  control plane's audit volume (human-scale) keeps small.

### 4.2 Mirrored streams: held verbatim, committed to by the cell's chain

A mirrored record is **not** appended to the receiver's chain, because it cannot be (section 1) and because `clearance verify`
must pass on the copy "byte for byte against the in-cluster copy" (CS-2's done test). Instead:

- **Stream registration.** `PUT /v1/sync/streams/{id}` (admin, `CLEARANCE_ADMINS`; recorded in the chain as
  `sync.stream.register`) creates a stream with: the sender's expected **origin** and its **verifier keys** (signed-note vkeys,
  C2SP; more than one, for the sender's own key rotation), the **principals** that may write it (globs), a `binding`
  (`checkpoint` or `none`, section 3.2) and an optional `anchor` (a held head `(count, hash)` for a sender that began syncing
  from a trimmed or restored chain; default none: the stream starts at genesis). **An anchor with `count > 0` must carry
  its Merkle frontier**: the RFC 6962 compact range, the at most `log2(count)+1` subtree hashes of the first `count` leaves,
  which is all the state needed to extend the tree and recompute any later root without the earlier record hashes. The admin
  supplies it at registration and it is pinned and recorded in `sync.stream.register`. The receiver checks the frontier
  folds to a root for `count` leaves, and the first checkpoint at a size above the anchor must match the root computed from
  frontier plus held hashes, so a wrong frontier makes attestation fail loudly, never pass. A checkpoint with a size below
  the anchor is refused `before-anchor` (those records are not held and cannot be attested here). The vkeys are public. Registration is explicit (open question 7): a stream no one
  registered cannot be created by a first write.
- **Storage.** Additive tables: `clearance_sync_streams` (id, origin, vkeys, principals, head count and hash, attested count,
  created), `clearance_sync_records` (stream, seq, hash, record as canonical jsonb or bytes, received_at; primary key
  `(stream, seq)`) and `clearance_sync_checkpoints` (stream, size, root, signed note, received_at, verified) and
  `clearance_sync_attestations` (stream, `n`, the signed note `M` as sent or a reference to its checkpoint row, the
  consistency proof from `n` to `M`, received_at; primary key `(stream, n)`), one row per partial attestation. **Record,
  checkpoint and attestation rows are immutable: no update or delete path in the store's interface, and the role holds no `UPDATE` or
  `DELETE` on those three tables.** Attestation rows are kept after the full checkpoint row for `M` arrives. The stream's
  `attested_count` is a cached value **derived from them**: the largest of every attestation's `n` and every verified
  checkpoint's size, so it can always be rebuilt from storage alone, and `GET /v1/sync/streams/{id}` can show the evidence
  (the signed note and proof) behind it. `clearance_sync_streams` is different: the writer updates its **head and `attested_count`**
  (and the frontier), only inside the same transaction that inserts the rows they describe, with a conditional update
  (`WHERE head_count = <the head the batch was verified against>`) so two writers cannot race, and forward-only (the count
  and `attested_count` never decrease; the head hash changes only when the count grows). The registration fields (origin,
  vkeys, principals, binding, anchor) change only through the admin route and are recorded. Nothing deletes a stream row.
  Reads use the existing role split: the writer writes, clearance-api's read role reads.
  The migration follows the rules `migrate_rules_test.go` enforces.
- **The cell's commitment: one `sync.accepted` record per accepted batch**, appended to the receiver's chain **in the same
  transaction** as the stream rows. It carries: the stream id, the first and last `seq` accepted, the count, the stream head
  hash after the batch, and the batch's Merkle root over those records' hashes (RFC 6962, the construction the checkpoints
  use). It is sealed by the core (a verified record: the core observed it), so the cell's ledger and witnesses commit to "at
  this point this instance held that stream up to this head". It is the only way a mirrored record reaches the cell's ledger,
  and there is no second log. One record per batch (not per mirrored record) keeps the cell's chain proportional to batches,
  and the `429` limit bounds batch rate (open questions 2 and 3).
- **Assurance states for a mirrored record**, held beside it and never in a hash, in two independent steps:
  `received` (verified chain link, held) → `attested` (covered by a verified checkpoint signed by the sender's key, section
  4.3). Whether the cell has committed to it is the `sync.accepted` record's own `assurance`, which follows the ordinary
  ledger path.

### 4.3 Checkpoints: `POST /v1/sync/checkpoints`

Request: `{"stream": "<id>", "note": "<signed note text, C2SP tlog-checkpoint>"}`.

The receiver checks, in order, and stores only what passes:

1. The caller may write this stream (section 5).
2. The note parses as a checkpoint and its **origin** equals the stream's.
3. A signature on it verifies against one of the stream's registered vkeys. Witness cosignatures on the note are kept as sent
   and verified against the configured witness keys if any are set; they are not required.
4. `size <= head.count`. A checkpoint over records the receiver does not hold yet is `409` `ahead-of-records` with the head:
   the sender sends the records first. The receiver never records a count it cannot back with records.
5. **The root is recomputed**, not trusted: the receiver computes the RFC 6962 root over the held record hashes `0 .. size-1`
   (for an anchored stream: the anchor's pinned frontier extended by the held hashes from the anchor on, section 4.2) and
   requires it equal the note's root. This is what makes "ingest never trusts a count" true for checkpoints too. (The
   ledger and `clearance verify` already carry a Merkle implementation; C-23 reuses it from the same dependency and states
   which.)
6. Monotonic: size at least the last accepted checkpoint's; the same size must carry the same root; a larger size is
   consistent by construction, since both roots are recomputed over the same held hashes.

On success the checkpoint row is stored and the stream's `attested_count` becomes the larger of its current value and
`size` (the derived rule in section 4.2: a verified checkpoint smaller than an existing partial attestation's `n` is
stored as evidence but never lowers the count), and the response is
`{"stream", "size", "root", "attested_count", "duplicate": bool}`. A repeat is a no-op (`duplicate: true`).

A stream can sync with **no checkpoints**: the sender's ledger is off by default. Its records then stay `received` and
unattested, and every read surface says so (`attested_count` 0). A hosted customer's chart enables the sender's ledger; the
protocol does not require it, and a receiver never reports an unattested stream as verified.

### 4.4 What a refusal records

A hostile or buggy authenticated caller must not be able to fill the chain with refusals, and a real tamper must not vanish.
So the receiver appends **one `sync.refused` record per (stream or provider, code) per hour at most**, in a transaction of
its own, naming the caller's principal (verified), the stream or provider, the code, the first bad `seq` and the verifier's
reason, and counting the suppressed repeats in the next record. Refusals for an unauthenticated caller are logged and counted,
never recorded (an unauthenticated request must not write). This is the CS-2 done test "a record with an altered body is
refused and the refusal is recorded".

**Refusals made by the ingest front.** The front verifies with the same code and refuses a bad request itself, so the cell
never sees it and cannot write `sync.refused`. The front therefore records its own refusal: for an *authenticated* customer
(mapped to a tenant) it sends one `audit.event` entry through `POST /v1/sync/entries` to that tenant's cell (action
`ingest.refused`, with the customer's mapped principal, the stream, the code, the first bad `seq` and the verifier's reason as
claimed fields), with the same at-most-one-per-(stream, code)-per-hour suppression and a suppressed-repeats count. For this the
front's principal is also registered as an appender allowed `audit.event` on `sync.entries` and nothing else (it remains a
stream principal; the two grants are separate). A refusal before authentication or tenant mapping is only logged and counted.
If the cell is unreachable the refusal is counted in the front's metric and retried by the same outbox discipline as the
drain. CS-2's check observes it two ways: the `audit.event` with action `ingest.refused` appears in the tenant's chain, and
the front's refusal counter (by code, no per-record labels) increases.

## 5. Authentication

**Every route in this plan requires an authenticated caller, in every mode.** Section 3.3 of the hosted-cell plan made
`GET /v1/ledger/keys` unauthenticated because it returns public key material the verify page already holds and is guarded by
the cell's NetworkPolicy. These routes write, so there is no "public by default" and no empty-list-means-open setting: the
receiver **refuses to start** with `sync.receive.enabled` unless at least one of an appender, a registered stream, or an
**admin principal** (`CLEARANCE_ADMINS`) is configured, and `--insecure-dev-auth` is refused with `hosted-recorder` and with
`sync.receive.enabled`. The admin principal is the bootstrap path: a new receiver can start with only admins configured, the
workload authenticator on, and nothing open, since every data route answers `403` or `404 unknown-stream` until the admin
authenticates and registers the first stream (or the operator adds an appender). A receiver with none of the three has no one
who could ever use it, and refuses.

- **Mechanism.** The existing `WorkloadAuthenticator`: in a cell, `auth.workload.mode: jwks` (C-22, decided 2026-11-29: the
  1 hour token bound), so a namespace-scoped install authenticates callers with a projected ServiceAccount token verified
  locally. The token must be audience-bound to `CLEARANCE_AUDIENCE`, expiring, and of age under
  `CLEARANCE_WORKLOAD_MAX_TOKEN_AGE`. A caller from another cluster uses the existing foreign-issuer authenticator, as Tower
  does, with its principal `<cluster>/<namespace>/<serviceaccount>`. The receiver adds no new token format and no shared secret.
- **Audience is the tenant binding in practice.** A cell's `CLEARANCE_AUDIENCE` is its own; a token minted for another
  cell's audience is refused by the verifier. The cloud mints the drain's and the ingest front's tokens per cell, per call
  (the cloud spec: "an audience-bound service-account token").
- **Authorization is by registry, per route.** The caller's principal must match the registered provider's globs
  (`POST /v1/sync/entries`) or the stream's principals (`POST /v1/sync/records`, `/checkpoints`,
  `GET /v1/sync/streams/{id}` and **`GET /v1/sync/streams/{id}/records`**). The two reads are served by clearance-api, whose
  database read role does not look at a stream, so the **handler** authenticates the caller and checks the principal against
  the stream's registered principals (or `CLEARANCE_ADMINS`) before reading a row; anyone else is `403`, and so is an unknown
  stream id for a non-admin, so the route is not an oracle for which streams exist. Registration of a stream and of a provider is admin-only and recorded. A caller registered for
  one route is refused on the other (`403`).
- **The two identities.** The cloud's **drain** is one workload principal, registered as the appender, allowed `audit.event`
  on `sync.entries` and nothing else (the ingest front is also registered there, for its own refusal records, section 4.4). The cloud's **ingest front** is a different workload principal, registered on each
  stream, and it is the only principal that can write a customer's mirrored stream through the cloud. A **customer's core**
  authenticates to the front with its own federated identity (a per-tenant issuer; mTLS on the Regulated tier), which the
  *front* verifies; the cell never sees it. The cell trusts the front only for who it is, and verifies the data itself
  (section 6). A customer core talking to a receiving core directly is a registered principal on that stream, nothing more.
- **No cross-tenant writes**, by four independent things: (1) the cell is one tenant's namespace and database, so a write
  cannot name another tenant; (2) a token for another cell's audience is refused; (3) a stream id that is not registered in
  this cell is `404` `unknown-stream`, and a fresh chain cannot be started by a first write; (4) a customer's chain cannot be
  grafted onto another's stream, because the stream's head, origin and vkeys pin its chain, and a checkpoint signed by another
  key is refused. The cloud's tenant-isolation suite (CS-1's done test) gains a case per route.
- **Limits per principal** (`sync.receive.rate`) apply after authentication, so an unauthenticated caller cannot spend a
  principal's budget; unauthenticated requests are cut by the listener's existing connection limits and the cell's
  NetworkPolicy.
- **No credential in a record, a log or a metric.** Principals appear (they are identifiers, not secrets); tokens, bodies of
  claimed `detail` fields in error messages, and key material never do. Errors name the entry index and code, not its content.

## 6. Verification before write

"Ingest never trusts a count" (cloud spec, section 4) is kept at two layers, and the cell does not skip its layer because the
front already did.

| Check | The cloud's ingest front | The cell (this plan) |
| --- | --- | --- |
| Caller authentication and the tenant it maps to | Yes: the customer's federated identity or mTLS certificate, mapped to one tenant | Yes: the workload token, audience-bound; which principals may write which stream |
| Plan, quota and metering | Yes (CS-9) | No (the cell does not know plans) |
| Request shape and sizes | Yes, early, with the shared verifier | Yes, strictly (`strictDecode`), before reading further |
| Hash chain: `seq`, `prev_hash`, recomputed hash | Yes | **Yes, always, from the held head** |
| Canonical form, storable, kind schema | Yes | **Yes** (`evidence` package, the same code that wrote the record) |
| Gap and fork against what is held | Against its own view | **Against the stream's held head** |
| Checkpoint signature, root recomputation, size | Yes | **Yes** (4.3) |
| Entry kind, fields, key format and reuse | n/a | **Yes** |
| Forward-only, append-only storage | n/a | Record, checkpoint and attestation rows have no update or delete in the store interface and the role cannot either; the stream row's head and `attested_count` move forward only, in the writing transaction |

Reasons the cell repeats the front's checks: the cell is the authority and the part that holds the evidence; a compromised or
buggy front must not be able to write an unverifiable chain; the check is hashing, which is cheap against the network and
database cost; and the open-core receiver must be correct on its own, with no front. The shared verifier is one code path in
both places (section 7, C-23), so the two cannot drift.

The verifier is `evidence.Resume(head)` plus `Add`, extended with: a per-record size cap, a record-schema check for kinds
the receiver knows (an unknown kind is stored as claimed data, since a mirrored chain may come from a newer core, but is
flagged in `GET /v1/sync/streams/{id}` as `unknown_kinds`), and a total-time budget per request. Verification is streaming:
the receiver never holds more than one batch. Fuzz targets cover the batch decoder, the checkpoint note parser's use here, and
the verifier on mutated chains.

What verification does **not** prove, said plainly: a verified chain proves the records are self-consistent and continue the
held head, not that a particular customer wrote them. Origin is proved only by the sender's signed checkpoint over them
(`attested`). Records after the last verified checkpoint are held on the strength of the authenticated caller and the chain
alone, and are shown as unattested until a checkpoint covers them.

## 7. Settings and chart

All off by default, all refused when they would silently do nothing (the existing rule: a `sync.*` setting with
`sync.receive.enabled` false is refused).

| Setting | Env | Chart value | Default |
| --- | --- | --- | --- |
| receive on | `CLEARANCE_SYNC_RECEIVE` | `sync.receive.enabled` | `false` (forced `true` by `hosted-recorder`) |
| entries per batch / body | `CLEARANCE_SYNC_MAX_ENTRIES`, `_MAX_BODY` | `sync.receive.limits.*` | 100 / 1 MiB |
| records per mirror batch / body | `CLEARANCE_SYNC_MAX_RECORDS`, `_MAX_STREAM_BODY` | same | 500 / 4 MiB |
| rate per principal | `CLEARANCE_SYNC_RATE` | `sync.receive.rate` | 20 requests per second, 4 MiB per second |
| writer queue depth | `CLEARANCE_SYNC_MAX_QUEUE` | `sync.receive.maxQueue` | 32 |
| refusal record interval | `CLEARANCE_SYNC_REFUSAL_INTERVAL` | `sync.receive.refusalInterval` | `1h` |

Appenders are registered in the existing `CLEARANCE_PROVIDERS` / `providers` value (a provider gains the `sync.entries` route
and `audit.event` kind); streams are registered through the admin route, not by chart values, because they carry public keys
and are recorded. The chart adds no cluster-scoped object (the hosted-cell plan's render test keeps passing) and no Secret.

## 8. Proposed package split

Since 2026-11-29 (decision A-33, no new series) these are packages of the main spec, in its C-series
(`specs/clearance-autopilot/spec.md`), numbered after C-22. Cards follow the main spec's card format. They are proposals in
this plan; the owner approves the plan, and then a follow-up PR (or the managing session) adds them to the spec.

### C-23 · The sync protocol, the shared verifier and the audit event kind
<!-- pkg status=proposal -->

Model: sonnet.

- **Repos.** clearance (contract, schemas, an exported verifier package, evidence schema, docs).
- **Depends on.** None (R-6 and O-1 are built).
- **Build.** `docs/sync.md` and a JSON schema for every request and response in sections 3 and 4, with the error codes. A
  batch verifier in an **exported package** (not `internal/`: the cloud imports the core by tag, and Go refuses `internal/`
  across modules), wrapping `evidence.Resume`/`Add` with the size caps, and the checkpoint check of section 4.3, with a
  conformance fixture set that both the core and the cloud's front run. The `audit.event` kind in the evidence schema (additive,
  verify passes across the boundary), and `POST /v1/records` accepting it. Records the existing body cap so the new limits
  are not looser. Fuzz targets.
- **Done when.** The fixtures (good chains, a gap, a fork, a bit-flipped body, a wrong `prev_hash`, a bad checkpoint
  signature, a checkpoint whose root does not match, an oversize record) produce the documented result from the exported
  package, `clearance verify` passes on a lab chain with `audit.event` records, and the schema files validate every example in
  `docs/sync.md`.
- **Rollout.** Clearance release.

### C-24 · Receive entries: `POST /v1/sync/entries`
<!-- pkg status=proposal depends=C-23,C-22 -->

Model: sonnet.

- **Repos.** clearance (server, store, chart, docs).
- **Depends on.** C-23; C-22 for the live check (jwks workload authentication).
- **Build.** `sync.receive.enabled` and the settings of section 7 with their refusals; the appender (a provider gains the
  `sync.entries` route); the batch handler of section 3.1: validate then append the longest valid prefix in one
  `Store.Atomic`, per-entry de-duplication through `EventRecord`, `key-reused`, the `stopped` codes; per-principal rate limit
  and queue depth with `429` and `Retry-After`; the one-per-hour `sync.refused` record; metrics (counts by route and result,
  batch size, queue depth; no per-entry labels); chart values; docs.
- **Done when.** A batch of 100 appends 100 records with `acked: 100` and a chain that verifies; the same batch again acks
  100 with `duplicate: true` and the chain length unchanged; a batch whose 41st entry is invalid acks 40 and names index 40;
  a reused key with another body is `key-reused`; a kill of the process between commit and response, then a retry, leaves
  one record per key (the idempotency test against real Postgres); a caller registered for another provider or without a
  token is refused and writes nothing; over-rate answers `429` with a usable `Retry-After`; an entry with an unknown field is `invalid-entry` at its index with the entries before it acked; no decision, clearance or
  observation kind is accepted; and a live check in a cell: the cloud's drain, with the real client, ships a staged outbox and
  the records appear in the chain and then under a witnessed checkpoint.
- **Rollout.** Clearance release.

### C-25 · Receive mirrored streams and checkpoints
<!-- pkg status=proposal depends=C-23,C-24 -->

Model: sonnet.

- **Repos.** clearance (server, store, migration, clearance-api read routes, CLI, chart, docs).
- **Depends on.** C-23, C-24 (the shared authentication, limits and error layer).
- **Build.** The stream registry (`PUT /v1/sync/streams/{id}`, recorded as `sync.stream.register`), the four additive tables (streams, records, checkpoints, attestations),
  `POST /v1/sync/records` (section 3.2), `POST /v1/sync/checkpoints` (section 4.3), `GET /v1/sync/streams/{id}` on the core
  and clearance-api, the read of a mirrored stream's records (`GET /v1/sync/streams/{id}/records?from=&limit=`, same record
  shape as `/v1/records`) served by clearance-api, the `sync.accepted` record in the same transaction, the `received` and
  `attested` states, `clearance verify --stream` and `clearance chain verify --stream` on a DSN, docs.
- **Done when.** A 30-day lab chain syncs in batches and `clearance verify` on the copy matches the source byte for byte;
  a resend of any overlap changes nothing; a record with one altered byte is refused at its index with the verifier's
  reason, nothing from the batch is stored in a `checkpoint` stream (the prefix before it stays in a `none` stream), and one `sync.refused` record exists; a fork and a gap answer `409` and store nothing;
  a checkpoint with a wrong root, a wrong signature, or a size beyond the head is refused with the right code; a batch with a
  corrupted consistency proof is refused `bad-proof` and nothing is stored; after a
  verified checkpoint `attested_count` equals the larger of its size and any stored attestation's `n` (a checkpoint of
  size 300 after a partial attestation at 500 is stored and leaves the count at 500); a test that drops the cached `attested_count` and rebuilds it from the stored records, checkpoints and attestation rows alone gets the same value, and re-verifies each stored proof against the stored hashes and the registered vkeys, also after the full checkpoint row for `M` has arrived; a record in stream A cannot be written to stream B; the
  `sync.accepted` record is checkpointed by the cell's ledger; killing the process mid-batch leaves a verifiable prefix (a
  `checkpoint` stream: nothing, since a batch is all-or-nothing); a continuation of another chain that shares the restored
  head is refused before storage, never reported as a fork; a backlog whose first signed checkpoint is past the batch limit
  drains in bounded batches with consistency proofs, `attested_count` equals each batch end, and a bad proof stores nothing; an anchored stream attests from its anchor with a pinned frontier
  and a wrong frontier fails attestation; the stream and record reads refuse (`403`) a caller not registered for the stream.
- **Rollout.** Clearance release.

### C-26 · The sync client in the core
<!-- pkg status=proposal depends=C-23 -->

Model: sonnet.

- **Repos.** clearance (client, store cursor, health, chart, docs).
- **Depends on.** C-23. It can be built against a test receiver (C-24 and C-25 in standard mode) before any cloud exists.
- **Build.** A sender that reads its own chain from a stored cursor (the chain is the queue; the cursor is one additive row
  per target), ships records in sequence and its signed checkpoints (to a `checkpoint` stream each batch ends at any size up to its latest signed checkpoint and carries that checkpoint and a consistency proof from the batch end to it), resumes from `GET /v1/sync/streams/{id}`, backs off with
  `Retry-After` and exponential delay, never blocks or slows the decide path, and exposes `sync.lag` (records and seconds
  behind) on clearance-api, in `/readyz` and as an observation-health record. A chart `sync.send` block (target URL, stream
  id, audience, token source). Nothing in it names the cloud.
- **Done when.** The sender catches up a 30-day chain; cutting the receiver for an hour leaves decisions unchanged (latency
  and result) and the backlog drains on return; a `429` is honoured; a `gap` rewinds; a `fork` stops the sender, raises
  `sync.lag` and an exception rather than retrying forever.
- **Rollout.** Clearance release.

### C-21 amendment (proposed, not applied here)

C-21 (the hosted-recorder preset) gains one validation: `sync.receive.enabled` is required, and `--insecure-dev-auth` is
refused. Nothing else in C-21 changes. C-21 depends additionally on C-24 for its end-to-end check; C-25 is not required for a
cell that only receives the drain's entries, so the cloud's drain can go live on C-24 alone.

### Order

C-23 first (a contract the cloud and the core both import). Then C-24, which unblocks the drain on staging, and C-26 in
parallel (it needs only C-23). Then C-25. C-22 and C-19 are already scheduled; the live check of C-24 needs both.

### What clearance-cloud does (private repo; mapped to cloud-spec cards, not edited here)

| Cloud card | Work |
| --- | --- |
| CS-1 (the drain; its sub-card, call it CS-1e) | The real cell client behind the existing `Append(tenant, entries) -> acked`: one `POST /v1/sync/entries` per batch with a freshly minted audience-bound token; `acked` is the response's `acked`; `429` and `503` `Retry-After` feed the existing per-tenant back-off; a non-retryable `stopped` parks the row after a bounded number of attempts with its own audit event (question 5). Batches are sized by encoded bytes against the body limit as well as by count; a `413` halves the batch and resends, and an entry that alone exceeds the limit is parked (section 3.3) Registers the appender and the allowed principals in the cell chart's providers value. Replaces the "not configured" client; the staging error disappears |
| CS-2 (ingest) | The front: authenticates the customer, maps it to a tenant and a cell, runs the exported verifier from C-23, meters, forwards to the cell's `/v1/sync/records` and `/v1/sync/checkpoints` with the front's own token, and returns the cell's answer. Answers `GET /v1/sync/streams/{id}` for the streams it fronts by forwarding the read to the cell under its own registration, so a customer's sender with no stored cursor can resume. Records its own verification refusals as `audit.event` entries to the cell (section 4.4). Registers each tenant's stream (vkeys, binding `checkpoint`, the front's principal, and the frontier for an anchored stream) at provisioning through the admin route. Imports the verifier by tag |
| CS-3 | Unchanged. The cell's ledger already commits to the `sync.accepted` and `audit.event` records |
| CS-9 | The meter reads bytes and records from the front, not from the cell |

## 9. Tests and done tests

Beyond each card's own done list, the plan as a whole is done when:

- **Round trip, no cloud.** Two cores (a sender and a receiver, standard mode, receive on) sync a 30-day lab chain and
  checkpoints; `clearance verify` on the receiver's copy and on the sender's chain agree; `attested_count` equals the sender's
  last checkpoint size; cutting the link for an hour and restoring it loses and duplicates nothing.
- **Idempotency under crashes.** The process is killed (a) after the transaction commits and before the response, (b) before
  commit, (c) between the stream rows and the `sync.accepted` record (which is impossible by construction: one transaction;
  the test proves it by failing the second insert and asserting neither exists). A retry after each leaves exactly one
  record per key and a verifiable chain.
- **Tamper cases**, each with the right code and a recorded refusal: altered body, altered `prev_hash`, reordered records, a
  repeated `seq`, a fork, a gap, a record from another stream, a checkpoint signed by another key, a checkpoint from a
  truncated chain.
- **Authentication matrix**: no token, wrong audience, expired, over-age, another cell's token, a principal registered for
  the other route, a principal registered for another stream. Each is refused, writes nothing and records nothing for an
  unauthenticated caller.
- **Tenant isolation** (the cloud's suite): a token for tenant A's cell cannot write tenant B's, and a stream registered in
  one cell is `404` in another.
- **Back-pressure**: sustained over-rate gets `429` with `Retry-After`, a sender that honours it makes progress, and the
  receiver's memory stays bounded at the largest allowed batch.
- **Product separation.** A grep test fails the build if the new routes, schemas, docs or settings mention a tenant, portal,
  plan or cloud service. Defaults leave the chart's golden render unchanged.
- **Live** (the "live verification expected" bar, by the cloud's staging, quoted in the PR): the real drain ships the staged
  outbox into a cell and every row is marked shipped only after an ack; the same run's records are under a witnessed
  checkpoint; killing the cell mid-drain and restarting it duplicates nothing.

## 10. Security notes

- **Writes are never public**, unlike the key endpoint of the hosted-cell plan (section 5 above). A misconfigured receiver
  fails to start instead of opening.
- **The entries route cannot forge a decision.** One kind, every field claimed. A control-plane event is evidence that the
  control plane said so, not that Clearance decided anything; the packet marks it as claimed like any provider record.
- **A mirrored copy is evidence of what the sender sent, attested only up to its last verified checkpoint.** The receiver
  never labels records beyond that as verified, and a sender that runs no ledger is visibly unattested. This is the honest
  version of "verified"; it is stated on every surface that shows a stream.
- **A compromised front** can delay or drop batches and can write records that continue a held chain, but cannot rewrite what
  is held (append-only, no update or delete), cannot present a record the sender did not seal as attested (no valid
  checkpoint), cannot write another tenant's cell (audience), and leaves a `sync.refused` or `sync.accepted` record naming
  its principal for everything it did.
- **Denial of service** is bounded by authentication before work, per-principal rate and queue limits, size ceilings,
  streaming verification, per-request time budgets and one `sync.refused` per hour. The writer is single, so the queue limit
  is what keeps a hostile principal from starving the decide path; the decide path's reads and the clearance routes do not
  wait on the sync queue.
- **Data in the mirror is customer data.** At rest it sits in the cell's database under the tenant's key; retention, legal
  hold and deletion are CS-4's, and a stream row is never updated, so deletion there is a whole-stream, recorded act.
- **Replay** of a captured batch is harmless: entries dedupe, records are skipped as held, and a replayed checkpoint is a
  no-op. Tokens are short-lived and audience-bound.
- **Supply chain.** No new dependency is planned; the Merkle and signed-note code is what the ledger already imports. C-23
  names it explicitly and the `go.sum` diff is reviewed.

## 11. Open questions for the owner

1. **One route or two.** Two routes (`/v1/sync/entries` for the control plane's events, `/v1/sync/records` and
   `/v1/sync/checkpoints` for a customer's chain) over one shared layer and one document, because they differ in who owns the
   sequence. Or one route with a discriminator?
   **Recommendation: two routes.** One route would make "append my claim" and "append a record claiming to be another chain"
   one mistake apart, and would force one limit and one ordering rule on two jobs (section 2.2).
   **Decided 2026-11-29.** Two routes. Owner accepted the recommendation (board decision A-34, option a).

2. **Where a customer's records live in the cell.** Verbatim in a mirror beside the cell's chain, with the cell's chain
   committing to each batch (section 4.2), or re-sealed one by one into the cell's own chain?
   **Recommendation: verbatim mirror plus the commitment.** Re-sealing changes every hash, so `clearance verify` on the copy
   would not match the customer's chain, which CS-2's done test requires; and the customer's own checkpoints could never
   cover it. The cost is a second storage shape in the cell, and the ledger commits to batches, not records.
   **Decided 2026-11-29.** Verbatim mirror plus the commitment. Owner accepted the recommendation (board decision A-34, option a).

3. **How often the cell's chain commits to a mirror.** One `sync.accepted` record per accepted batch in the same transaction,
   or coalesced on a timer (at most one per stream per interval)?
   **Recommendation: per batch, in the transaction.** It is the strongest statement ("acked means committed to") and the
   `429` limit already bounds the rate. Revisit with the load test if a busy stream grows the log faster than the witnesses
   can follow.
   **Decided 2026-11-29.** Per batch, in the transaction. Owner accepted the recommendation (board decision A-34, option a).

4. **"Signature" in the cloud spec.** The chain has no per-record signature; the signature is on ledger checkpoints. May the
   cloud spec's "re-verifies each record's hash chain and signature" be read as "the hash chain, and the signed checkpoint
   that covers it", with records after the last checkpoint held as unattested?
   **Recommendation: yes.** Add a per-record signature only if the owner wants a chain change, which is a much larger decision
   (it touches R-6, verify and every writer). The text of the cloud spec's section 4 is fixed in the follow-up spec PR.
   **Decided 2026-11-29.** Yes. Owner accepted the recommendation (board decision A-34, option a).

5. **A poison entry.** The receiver stops at the first entry it will never accept, so the drain's queue for that tenant is stuck
   behind it. Who decides what happens?
   **Recommendation: the sender parks it.** After a bounded number of non-retryable `stopped` answers for the same entry the
   drain marks the row parked, records its own audit event about the park (an ordinary entry, so the park is in the chain),
   alerts, and continues. The receiver stays strict and never skips. This is a cloud-side behaviour in CS-1e.
   **Decided 2026-11-29.** The sender parks it. Owner accepted the recommendation (board decision A-34, option a).

6. **A new record kind.** Add `audit.event` (generic, small, all fields claimed), or reuse an existing kind?
   **Recommendation: add it.** Every existing kind has a meaning in the gate or the observation pipeline; reusing one would
   put a control-plane event into a coverage statement. One additive kind is the smaller change.
   **Decided 2026-11-29.** Add it. Owner accepted the recommendation (board decision A-34, option a).

7. **How a stream starts.** Registered explicitly by an admin (with the sender's vkeys and principals), or created by the
   first write and pinned to the first checkpoint's key?
   **Recommendation: explicit registration.** A first-write rule lets whoever writes first choose the origin, and the
   cloud's provisioning job already has the customer's public key at onboarding to register it.
   **Decided 2026-11-29.** Explicit registration. Owner accepted the recommendation (board decision A-34, option a).

8. **Direct core-to-cell sync.** The protocol is the same whether the receiver is the cloud's front or a core. Allow a
   customer's core to write a cell directly (a registered principal on the stream), or only through the front?
   **Recommendation: the protocol allows it, the hosted product does not use it.** The cloud's cells only register the front's
   principal, so metering, quota and the customer's identity stay in one place; a Regulated install that wants a direct path
   registers its own principal. Nothing in the core changes either way.
   **Decided 2026-11-29.** The protocol allows it, the hosted product does not use it. Owner accepted the recommendation (board decision A-34, option a).

9. **Waiting for the checkpoint.** Offer `?wait=checkpointed` so a caller can block until a witnessed checkpoint covers its
   entries?
   **Recommendation: no.** It ties a writer slot to a witness's latency; the response's `seq` and the record routes'
   `assurance` already let a sender poll.
   **Decided 2026-11-29.** No. Owner accepted the recommendation (board decision A-34, option a).

10. **The numbers in section 3.3 and 3.4** (batch sizes, body sizes, rate, queue depth).
    **Recommendation: accept them as defaults and fix them in C-24 and C-25 with a load test,** documenting the measured
    ceiling. They are settings, so changing them later is not a protocol change; the ceilings are.
   **Decided 2026-11-29.** Accept them as defaults and fix them in C-24 and C-25 with a load test,. Owner accepted the recommendation (board decision A-34, option a).

11. **Receive in standard mode.** May `sync.receive.enabled` be turned on in a `standard` core (a central collector for
    several self-hosted installs), or only in `hosted-recorder`?
    **Recommendation: allowed in both, off by default.** It keeps the feature generic and the cloud's reason for it
    invisible; `hosted-recorder` just requires it. A standard-mode receiver that also decides is the operator's choice, and
    the writer queue limit protects the decide path.
   **Decided 2026-11-29.** Allowed in both, off by default. Owner accepted the recommendation (board decision A-34, option a).

12. **Ledger on the sender.** Records from a core with no ledger can never be attested. Require the sender's ledger for
    hosted sync, or allow unattested streams?
    **Recommendation: allow, label, and make the hosted chart turn the sender's ledger on.** The protocol should not refuse
    an install for a setting it can display; the product should not offer sync without attestation by default.
   **Decided 2026-11-29.** Allow, label, and make the hosted chart turn the sender's ledger on. Owner accepted the recommendation (board decision A-34, option a).
   **Clarified after review (2026-11-29).** Decision 12 stands (unattested streams are allowed), with one consequence: only a stream registered `binding: checkpoint` can refuse a wrong continuation before storage, and the hosted product registers only those (section 3.2). Decision 4 stands: the binding is a per-batch signed checkpoint, not a per-record signature.
