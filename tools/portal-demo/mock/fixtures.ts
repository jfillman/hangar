import { agents, autopilotAnswer, evidence, toolTiers } from './autopilot';

type FakeCall = { method: 'GET' | 'GET_TEXT' | 'POST' | 'DELETE'; path: string; query?: Record<string, string | number | undefined>; body?: Record<string, unknown> };

// The demo world: the Skyport demo services (flight-api, boarding-api, baggage-api, checkin-api) on two clusters called
// dev and prod, Autopilot's app-provisioner and parachute agents, and Glidepath and Argo CD as the gates. Everything is
// invented; the shapes are clearance-api's, as the views' own tests use them. Times are relative to page load, so the
// recording always reads "minutes ago".
//
// It is stateful in one place: baggage-api's tier 3 change holds for an outside approver. "Clear as you" clears it, the
// deploy outcome lands a few seconds later and the signed attestation a few seconds after that, as the core does.

const NOW = Date.now();
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const min = (n: number) => iso(n * 60_000);
const hr = (n: number) => iso(n * 3_600_000);
const day = (n: number) => iso(n * 86_400_000);
const hex = (seed: string, n = 64) => {
  let h = 2166136261;
  let out = '';
  while (out.length < n) {
    for (const ch of seed + out.length) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, n);
};

export const session = { user: 'user:james', csrf: 'demo', expires: iso(-8 * 3_600_000), auth_time: min(20), gateway: true };

const ORG = 'skyport';
const OWNERS = 'group:default/team-skyport';
const ADMINS = 'group:default/platform-admins';
const POLICY = 'baseline-2026-11-30';

type Obj = { kind: string; name: string; op?: string; fields: string[]; images?: string[]; apiVersion?: string };
const obj = (app: string, env: string, o: Obj) => ({
  apiVersion: o.apiVersion ?? (o.kind === 'Deployment' || o.kind === 'Rollout' ? 'apps/v1' : 'v1'), kind: o.kind, namespace: `${app}-${env}`, name: o.name,
  op: o.op ?? 'changed', fields: o.fields, images: o.images ?? [], digest: hex(`${app}${o.name}`, 12),
});
const image = (app: string, tag: string) => `ghcr.io/${ORG}/${app}@sha256:${hex(app + tag)}`;

interface Spec {
  id: string; app: string; env?: string; pr: number; tier: number; state: string; proposer: string; kind?: 'person' | 'agent'; agent?: string | null;
  objects: Obj[]; reasons?: Array<{ subject: string; rule: string; tier: number }>; requirement?: unknown; approvals?: unknown[];
  cleared_by?: string | null; deny_reason?: string | null; denied_by?: string | null; created: string; updated: string; lines?: number;
  signed?: boolean; seq: number;
}

function change(s: Spec) {
  const env = s.env ?? 'prod';
  const head = hex(s.id + 'head', 40);
  const repo = `${ORG}/gitops-${s.app}`;
  const signed = s.signed ?? s.state === 'cleared';
  return {
    id: s.id, app: s.app, env, cluster: env, repo, pr: s.pr, head, base: hex(s.id + 'base', 40), target: `${repo}#${s.pr}@${head.slice(0, 7)}`,
    proposer: s.proposer, proposer_kind: s.kind ?? 'person', agent: s.agent ?? null, owner: OWNERS, tree_digest: hex(s.id + 'tree'),
    paths: [`apps/${s.app}/envs/${env}/values.yaml`], lines_changed: s.lines ?? 4, objects: s.objects.map(o => obj(s.app, env, o)),
    checks: { ci: 'pass', provenance: s.kind === 'agent' ? 'agent-scoped' : 'not-agent', render: 'ok' }, policy_version: POLICY, repo_policy_digest: null, tier: s.tier,
    reasons: s.reasons ?? [], requirement: s.requirement ?? null, state: s.state, approvals: s.approvals ?? [], cleared_by: s.cleared_by ?? null,
    deny_reason: s.deny_reason ?? null, denied_by: s.denied_by ?? null, superseded_by: null, created_at: s.created, updated_at: s.updated,
    expires_at: iso(-6 * 86_400_000), decided_at: s.state === 'holding' ? null : s.updated, registered_by: `${s.app}-cicd/pipeline-runner`,
    request: { seq: s.seq, hash: hex(`${s.id}req`) },
    outcome: signed ? { seq: s.seq + 3, hash: hex(`${s.id}out`), applied: true, matched: true, at: s.updated, provider: 'argocd', release: `${s.app}-${s.pr}` } : null,
    attestation: signed ? attestationOf(s.id, s.seq, s.updated) : null,
  };
}

function attestationOf(id: string, seq: number, at: string) {
  return { digest: `sha256:${hex(id + 'att')}`, backend: 'keyless', key_id: 'fulcio', outcome_seq: seq + 3, record_seq: seq + 4, rekor_log_index: 61_400_000 + seq, rekor_uuid: hex(id + 'uuid'), created_at: at, verification: { verified: true, checked_at: at } };
}

const T3_REQ = { owner: 1, outside: 1, ownerGroup: OWNERS, outsideGroups: [ADMINS] };

// baggage-api's held change: a new database credential and the rollout that reads it. Tier 3, owner approved, one outside approval to go.
const held = () => change({
  id: 'chg-baggage-api-212', app: 'baggage-api', pr: 212, tier: 3, state: 'holding', proposer: 'user:sam', lines: 11, seq: 48_310,
  objects: [
    { kind: 'Secret', name: 'baggage-db-credentials', fields: ['/data/password', '/data/username'] },
    { kind: 'Rollout', name: 'baggage-api', apiVersion: 'argoproj.io/v1alpha1', fields: ['/spec/template/spec/containers/0/env/3', '/spec/template/spec/containers/0/image'], images: [image('baggage-api', '2.14.0')] },
  ],
  reasons: [{ subject: 'Secret baggage-api-prod/baggage-db-credentials', rule: 'kind:Secret', tier: 3 }, { subject: 'Rollout baggage-api-prod/baggage-api', rule: 'image', tier: 1 }],
  requirement: T3_REQ, approvals: [{ person: 'user:alex', via: null, role: 'owner', at: min(9) }], created: min(14), updated: min(9),
});

const others = [
  change({ id: 'chg-flight-api-388', app: 'flight-api', pr: 388, tier: 1, state: 'cleared', cleared_by: 'policy', proposer: 'user:sam', seq: 48_296, lines: 2,
    objects: [{ kind: 'Rollout', name: 'flight-api', apiVersion: 'argoproj.io/v1alpha1', fields: ['/spec/template/spec/containers/0/image'], images: [image('flight-api', '3.8.1')] }],
    reasons: [{ subject: 'Rollout flight-api-prod/flight-api', rule: 'image', tier: 1 }], created: min(41), updated: min(40) }),
  change({ id: 'chg-boarding-api-151', app: 'boarding-api', pr: 151, tier: 2, state: 'cleared', cleared_by: 'people', proposer: 'user:alex', seq: 48_240, lines: 3,
    objects: [{ kind: 'HorizontalPodAutoscaler', name: 'boarding-api', apiVersion: 'autoscaling/v2', fields: ['/spec/maxReplicas', '/spec/minReplicas'] }],
    reasons: [{ subject: 'HorizontalPodAutoscaler boarding-api-prod/boarding-api', rule: 'replicas', tier: 2 }], requirement: { owner: 1, outside: 0, ownerGroup: OWNERS, outsideGroups: [] },
    approvals: [{ person: 'user:sam', via: null, role: 'owner', at: hr(3) }], created: hr(4), updated: hr(3) }),
  change({ id: 'chg-checkin-api-7', app: 'checkin-api', pr: 7, tier: 1, state: 'cleared', cleared_by: 'policy', proposer: 'agent:app-provisioner', kind: 'agent', agent: 'app-provisioner', seq: 48_180, lines: 64,
    objects: [{ kind: 'Rollout', name: 'checkin-api', apiVersion: 'argoproj.io/v1alpha1', op: 'added', fields: ['/spec'], images: [image('checkin-api', '0.1.0')] }, { kind: 'Service', name: 'checkin-api', op: 'added', fields: ['/spec'] }],
    reasons: [{ subject: 'Rollout checkin-api-prod/checkin-api', rule: 'image', tier: 1 }], created: hr(6), updated: hr(5) }),
  change({ id: 'chg-flight-api-386', app: 'flight-api', pr: 386, tier: 3, state: 'denied', proposer: 'user:sam', seq: 48_120, lines: 6,
    objects: [{ kind: 'RoleBinding', name: 'flight-api-ops', apiVersion: 'rbac.authorization.k8s.io/v1', op: 'added', fields: ['/roleRef', '/subjects'] }],
    reasons: [{ subject: 'RoleBinding flight-api-prod/flight-api-ops', rule: 'kind:RoleBinding', tier: 3 }], requirement: T3_REQ,
    deny_reason: 'Grants edit on the whole namespace; scope it to the Rollout.', denied_by: 'user:alex', created: hr(26), updated: hr(25) }),
  change({ id: 'chg-baggage-api-209', app: 'baggage-api', pr: 209, tier: 0, state: 'cleared', cleared_by: 'policy', proposer: 'user:alex', seq: 48_090, lines: 1,
    objects: [{ kind: 'ConfigMap', name: 'baggage-api-labels', fields: ['/metadata/labels/team'] }], created: hr(30), updated: hr(30) }),
];

// ---- state

let current = held();
let clearedAt: number | null = null;
const live = () => {
  if (clearedAt === null) return current;
  const since = Date.now() - clearedAt;
  const at = new Date(clearedAt).toISOString();
  const c = { ...current, state: 'cleared', cleared_by: 'people', decided_at: at, updated_at: at, approvals: [...current.approvals, { person: 'user:james', via: null, role: 'outside', at }] };
  if (since > 3_000) Object.assign(c, { outcome: { seq: 48_313, hash: hex('outb'), applied: true, matched: true, at: new Date(clearedAt + 3_000).toISOString(), provider: 'argocd', release: 'baggage-api-212' } });
  if (since > 6_000) Object.assign(c, { attestation: attestationOf(c.id, 48_310, new Date(clearedAt + 6_000).toISOString()) });
  return c;
};
const allChanges = () => [live(), ...others];

function records(id: string) {
  const c = allChanges().find(x => x.id === id);
  if (!c) return [];
  const base = c.request?.seq ?? 1;
  const out: Array<Record<string, unknown>> = [
    { seq: base, hash: hex(id + 'r1'), tool: 'deploy.request', ts: c.created_at, principal: c.registered_by, record: { change: id, tier: c.tier, result: `tier ${c.tier}, ${c.objects.length} object(s)`, policy: POLICY } },
  ];
  c.approvals.forEach((a: any, i: number) => out.push({ seq: base + 1 + i, hash: hex(id + 'a' + i), tool: 'deploy.clear', ts: a.at, principal: a.person, record: { change: id, role: a.role, result: `${a.role} approval` } }));
  if (c.state === 'cleared' && c.cleared_by === 'policy') out.push({ seq: base + 1, hash: hex(id + 'p'), tool: 'deploy.clear', ts: c.updated_at, principal: 'clearance', record: { change: id, result: 'cleared by policy' } });
  if (c.state === 'denied') out.push({ seq: base + 1, hash: hex(id + 'd'), tool: 'deploy.deny', ts: c.updated_at, principal: c.denied_by, record: { change: id, reason: c.deny_reason } });
  if (c.outcome) out.push({ seq: c.outcome.seq, hash: c.outcome.hash, tool: 'deploy.outcome', ts: c.outcome.at, principal: 'argocd/prod', record: { change: id, applied: true, matched: true, result: 'applied what was cleared' } });
  if (c.attestation) out.push({ seq: c.attestation.record_seq, hash: hex(id + 'sig'), tool: 'deploy.attestation', ts: c.attestation.created_at, principal: 'clearance', record: { change: id, attestation: c.attestation } });
  return out;
}

// ---- evidence and agents come from Autopilot's side of the world (./autopilot.ts)

const policy = {
  rules: [
    { id: 'R021', name: 'cicd-scope', expression: "tool.name == 'glidepath.cicd.propose' && size(ctx.cicd_scope_problems) > 0", message: 'the cicd.yaml change is outside what an agent may change', hint: 'Change only the fields Glidepath’s contract marks open.', order: 170, pack: 'hangar' },
    { id: 'R022', name: 'glidepath-app-not-allowed', expression: 'ctx.has_glidepath_app && !ctx.glidepath_app_ok', message: 'that app is not on this agent’s Glidepath allowlist', hint: 'Read only the apps your definition names under profile.glidepath.apps.', order: 180, pack: 'hangar' },
    { id: 'R023', name: 'airframe-app-not-allowed', expression: 'ctx.has_airframe_app && !ctx.airframe_app_ok', message: 'that app is not on this agent’s Airframe allowlist', hint: 'Read only the apps your definition names under profile.airframe.apps.', order: 190, pack: 'hangar' },
    { id: 'R025', name: 'flight-proposal-not-allowed', expression: 'ctx.apply_wants_flight && !ctx.flight_proposal_allowed', message: 'this agent’s definition does not allow proposing Flight changes', hint: 'Call airframe.apply without proposeFlight, or ask a person to allow it in the definition.', order: 195, pack: 'hangar' },
  ],
  tools: [
    { name: 'airframe.capabilities', tier: 'T0', summary: 'What Airframe offers: chart fields, XR kinds, components and their outputs.', required_args: [], target: 'none', propose_only: false, writes_files: false, github_cost: 0 },
    { name: 'airframe.plan', tier: 'T0', summary: 'Plan an AppSpec into an ordered change set.', required_args: ['spec'], target: 'none', propose_only: false, writes_files: false, github_cost: 0 },
    { name: 'airframe.apply', tier: 'T1', summary: 'Apply an AppSpec: opens the next step of the plan as a pull request for a person to merge.', required_args: ['spec'], target: 'lower', propose_only: false, writes_files: true, github_cost: 15 },
    { name: 'airframe.status', tier: 'T0', summary: 'An app’s XR conditions: reason, hint, stale-status detection.', required_args: ['app'], target: 'none', propose_only: false, writes_files: false, github_cost: 0 },
    { name: 'glidepath.runs.list', tier: 'T0', summary: 'List an app’s CI/CD runs, newest first.', required_args: ['app'], target: 'none', propose_only: false, writes_files: false, github_cost: 0 },
    { name: 'glidepath.run.rerun', tier: 'T1', summary: 'Re-run a PipelineRun.', required_args: ['app', 'result'], target: 'lower', propose_only: false, writes_files: false, github_cost: 0 },
    { name: 'glidepath.promote', tier: 'T2', summary: 'Propose promoting to the next Flight environment.', required_args: ['app', 'env'], target: 'upper', propose_only: true, writes_files: false, github_cost: 0 },
    { name: 'glidepath.rollback', tier: 'T2', summary: 'Propose rolling a Flight environment back.', required_args: ['app', 'env'], target: 'upper', propose_only: true, writes_files: false, github_cost: 0 },
  ],
  packs: ['core', 'hangar'],
};
for (const t of toolTiers) if (!policy.tools.some(x => x.name === t.name)) policy.tools.push({ name: t.name, tier: t.tier, summary: '', required_args: [] as string[], target: 'none', propose_only: false, writes_files: false, github_cost: 0 });

// ---- coverage: what the observers saw

const SCOPES = ['prod', 'dev'];
const item = (seq: number, over: Record<string, unknown> = {}) => ({
  seq, ts: hr(2), source: 'observe-k8s', coverage: 'out-of-band-detected', resource: 'deployment/boarding-api-prod/boarding-api', api: 'kubectl scale --replicas=6', tier: 2, assessment: null,
  cause: null, resolution: null, resolution_seq: null, resolved_at: null, resolved_by: null, source_verified: true, actor: 'user:alex', ...over,
});
const statement = (scope: string) => {
  const prod = scope === 'prod';
  const seen = prod ? [item(48_255)] : [];
  return {
    scope, from: day(7), to: iso(0), state: 'healthy', clean: !prod, truncated: false, text: '',
    cleared_and_verified: { count: prod ? 214 : 388, by_coverage: {}, items: [], truncated: false },
    seen_not_cleared: { count: seen.length, by_coverage: prod ? { 'out-of-band-detected': 1 } : {}, truncated: false, items: seen },
    could_not_see: { seconds: 0, audit_gaps: [], segments: [] },
    health: { sources: [{ source: 'observe-k8s', state: 'healthy', now: 'healthy', stale: false, failed_checks: [], last_seq: 900, last_ts: min(1), blind_seconds: 0, degraded_seconds: 0 }] },
    source_integrity: { observations: prod ? 215 : 388, verified: prod ? 215 : 388, unverified: 0, verified_by_record: prod ? 214 : 388, verified_later: 0 },
  };
};
const health = (scope: string) => ({
  items: Array.from({ length: 30 }, (_, i) => ({ seq: 9_000 - i, ts: day(i + 0.1), scope, source: { name: 'observe-k8s' }, health: { state: scope === 'prod' && i === 11 ? 'degraded' : 'healthy', checks: [{ name: 'delivery-lag', ok: !(scope === 'prod' && i === 11) }] } })),
  next: null,
});

// ---- the coverage map

const lanes = (n: number) => ({ requested: n, tiered: n, decided: n, applied: n - 1, applied_matched: n - 1, observed: n * 3, verified: n * 3 - 1 });
const gate = (type: string, instance: string, decisions: number, refused = 0, holding = 0) => ({ type, instance, mode: 'enforce', attributed: true, silent: false, decisions, refused, exceptions: 0, holding, coverage: {}, lanes: lanes(Math.max(1, Math.round(decisions / 10))) });
const k8s = { provider: 'observe-k8s', source: 'observe-k8s', state: 'healthy', last_ts: min(1), stale: false, failed_checks: [] };
const APPS = ['flight-api', 'boarding-api', 'baggage-api', 'checkin-api'];
function mapFixture() {
  const targets = ['prod', 'dev'].flatMap(env => APPS.map(app => {
    const holding = env === 'prod' && app === 'baggage-api' && clearedAt === null ? 1 : 0;
    const oob = env === 'prod' && app === 'boarding-api';
    return {
      id: `${app}-${env}`, source: env, name: app, kind: 'k8s-namespace', group: env, env, app, owner: OWNERS, registry: env === 'prod' ? 'flight' : 'ground', scope: env,
      status: holding || oob ? 'attention' : 'ok', coverage: { 'authorized-and-verified': 60, ...(oob ? { 'out-of-band-detected': 1 } : {}) }, verified_pct: oob ? 98.4 : 100,
      lanes: lanes(12), holding,
      gates: env === 'prod' ? [gate('glidepath', `glidepath-${app}`, 48, 1, holding), gate('g-argo', 'g-argo-prod', 52), gate('autopilot', 'autopilot-gateway', 31, app === 'baggage-api' ? 1 : 0)] : [gate('glidepath', `glidepath-${app}`, 120, 2), gate('autopilot', 'autopilot-gateway', 64)],
      observers: [k8s],
    };
  }));
  const holding = clearedAt === null ? 1 : 0;
  const mix = (n: number) => ({ enforce: n, flag: 0, silent: 0 });
  return {
    from: hr(1), to: iso(0),
    registry: { sources: [{ source: 'prod', digest: hex('rp'), targets: 4, updated_at: hr(1) }, { source: 'dev', digest: hex('rd'), targets: 4, updated_at: hr(1) }], conflicts: [], targets: 8 },
    nodes: {
      gate_types: [
        { id: 'gate:glidepath', type: 'glidepath', instances: 8, targets: 8, mix: mix(8), status: holding ? 'attention' : 'ok', decisions: 672, refused: 12, exceptions: 0, holding, coverage: { 'authorized-and-verified': 660 }, lanes: lanes(60) },
        { id: 'gate:g-argo', type: 'g-argo', instances: 1, targets: 4, mix: mix(1), status: 'ok', decisions: 208, refused: 0, exceptions: 0, holding: 0, coverage: { 'authorized-and-verified': 208 }, lanes: lanes(20) },
        { id: 'gate:autopilot', type: 'autopilot', instances: 1, targets: 8, mix: mix(1), status: 'ok', decisions: 380, refused: 3, exceptions: 0, holding: 0, coverage: { 'authorized-and-verified': 377 }, lanes: lanes(30) },
      ],
      groups: [
        { id: 'group:prod', group: 'prod', targets: 4, kinds: { 'k8s-namespace': 4 }, status: 'attention', mix: mix(12), no_gate: 0, holding, coverage: { 'authorized-and-verified': 240, 'out-of-band-detected': 1 }, verified_pct: 99.6, observers: { healthy: 4 } },
        { id: 'group:dev', group: 'dev', targets: 4, kinds: { 'k8s-namespace': 4 }, status: 'ok', mix: mix(8), no_gate: 0, holding: 0, coverage: { 'authorized-and-verified': 480 }, verified_pct: 100, observers: { healthy: 4 } },
      ],
      targets,
      observers: [{ id: 'observer:observe-k8s/observe-k8s', provider: 'observe-k8s', source: 'observe-k8s', targets: 8, states: { healthy: 8 }, status: 'ok' }],
    },
    edges: [
      { from: 'gate:glidepath', to: 'group:prod', kind: 'guards', targets: 4, volume: 192, refused: 4, holding, status: holding ? 'attention' : 'ok' },
      { from: 'gate:glidepath', to: 'group:dev', kind: 'guards', targets: 4, volume: 480, refused: 8, holding: 0, status: 'ok' },
      { from: 'gate:g-argo', to: 'group:prod', kind: 'guards', targets: 4, volume: 208, refused: 0, holding: 0, status: 'ok' },
      { from: 'gate:autopilot', to: 'group:prod', kind: 'guards', targets: 4, volume: 124, refused: 1, holding: 0, status: 'ok' },
      { from: 'gate:autopilot', to: 'group:dev', kind: 'guards', targets: 4, volume: 256, refused: 2, holding: 0, status: 'ok' },
      { from: 'observer:observe-k8s/observe-k8s', to: 'group:prod', kind: 'watches', targets: 4, volume: 0, refused: 0, holding: 0, status: 'ok' },
      { from: 'observer:observe-k8s/observe-k8s', to: 'group:dev', kind: 'watches', targets: 4, volume: 0, refused: 0, holding: 0, status: 'ok' },
    ],
    attention: [
      ...(holding ? [{ kind: 'holding', severity: 'attention', title: '1 change waiting on a person', detail: 'tier 3 on baggage-api', count: 1, targets: ['baggage-api-prod'] }] : []),
      { kind: 'out-of-band', severity: 'attention', title: 'boarding-api-prod changed outside a gate', detail: 'kubectl scale, seen by observe-k8s', count: 1, targets: ['boarding-api-prod'] },
    ],
    partial: [],
    truncated: false,
  };
}

// The dry run: only R023 is modelled, which is all the walkthrough asks it.
function explain(agent: string, tool: string, rawArgs: string) {
  let args: any = {};
  try { args = JSON.parse(rawArgs); } catch { /* the view sends JSON */ }
  const def = agents.find(a => a.name === agent);
  const app = args?.spec?.app ?? args?.app;
  const allowed = agent === 'parachute' ? ['parachute'] : ['*'];
  const r023 = tool.startsWith('airframe.') && app !== undefined && !allowed.includes('*') && !allowed.includes(app);
  const path = policy.rules.map(r => ({ id: r.id, name: r.name, order: r.order, matched: r.id === 'R023' ? r023 : false, error: false }));
  const deny = policy.rules.find(r => r.id === 'R023')!;
  return {
    agent, tool, known_tool: !!def?.tools.includes(tool),
    decision: r023 ? { allow: false, rule: 'R023', name: deny.name, message: deny.message, hint: deny.hint, tier: 1 } : { allow: true, rule: null, name: null, message: 'allowed', hint: '', tier: Number(String(policy.tools.find(t => t.name === tool)?.tier ?? 'T0').slice(1)) },
    path: r023 ? path.slice(0, 3) : path, all_rules: path.map(({ id, name, matched, error }) => ({ id, name, matched, error })), dry_run: true,
  };
}

// The signed statement as a Sigstore bundle (keyless, one Rekor entry), the shape clearance-ui decodes.
function bundleOf(c: any): string {
  const statement = {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: `manifest-tree:${c.repo}/${c.env}`, digest: { sha256: c.tree_digest } }, { name: `commit:${c.repo}`, digest: { gitCommit: c.head } }],
    predicateType: 'https://clearance.hangarplatform.dev/change-attestation/v1',
    predicate: {
      clearance: { id: c.id, cleared_by: c.cleared_by, decided_at: c.decided_at }, target: { cluster: c.cluster, env: c.env, app: c.app }, tier: c.tier,
      approvals: c.approvals.map((a: any) => ({ person: a.person, role: a.role, at: a.at })), outcome: { seq: c.outcome?.seq, provider: 'argocd', applied: true, matched: true },
      release: { id: `${c.app}-${c.pr}` }, limitations: ['It attests the decision, not the live state of the target.'],
    },
  };
  const b64 = btoa(JSON.stringify(statement));
  return JSON.stringify({
    mediaType: 'application/vnd.dev.sigstore.bundle+json;version=0.2',
    verificationMaterial: { x509CertificateChain: { certificates: [{ rawBytes: 'MIIB' }] }, tlogEntries: [{ logIndex: String(c.attestation.rekor_log_index), integratedTime: String(Math.floor(Date.parse(c.attestation.created_at) / 1000)), logId: { keyId: 'x' } }] },
    dsseEnvelope: { payload: b64, payloadType: 'application/vnd.in-toto+json', signatures: [{ sig: 'MEUC' }] },
  });
}

// ---- routing

const counts = (items: Array<{ key: string; count: number }>) => ({ items, total: items.reduce((n, i) => n + i.count, 0) });
const countBy = (key: (c: any) => string | null) => {
  const m = new Map<string, number>();
  for (const c of allChanges()) { const k = key(c); if (k !== null) m.set(k, (m.get(k) ?? 0) + 1); }
  return counts([...m].map(([k, n]) => ({ key: k, count: n })));
};

const resolutions: Array<Record<string, unknown>> = [];

export async function answer({ method, path, query, body }: FakeCall): Promise<unknown> {
  const by = query?.by;
  const ap = await autopilotAnswer(method, path, query as any, body);
  if (ap !== undefined) return ap;
  if (method === 'POST') {
    if (path === `/v1/clearances/${current.id}/clear`) {
      await new Promise(r => setTimeout(r, 500));
      clearedAt = Date.now();
      return live();
    }
    const res = /^\/v1\/observations\/(\d+)\/resolution$/.exec(path);
    if (res) {
      await new Promise(r => setTimeout(r, 400));
      const b = (body ?? {}) as Record<string, unknown>;
      const out = { seq: 48_330, scope: 'prod', state: String(b.state), cause: (b.cause as string) ?? null, note: (b.note as string) ?? null };
      resolutions.push({ seq: out.seq, ts: new Date().toISOString(), scope: 'prod', about: { seq: Number(res[1]) }, resolution: { state: out.state, cause: out.cause ?? undefined, note: out.note ?? undefined, by: 'user:james' } });
      return out;
    }
    return { refuse: 403, body: { error: 'not in the demo' } };
  }
  if (path === '/me') return { admin: true };
  if (path === '/v1/clearance-policy') return { version: POLICY, maxLinesTier1: 250, approvers: { '2': { owner: 1, outside: 0 }, '3': { owner: 1, outside: 1 } }, outsideGroups: [ADMINS], ttlDays: 7, repoPolicy: null };
  if (path === '/v1/clearances/counts') {
    if (by === 'app') return countBy(c => c.app);
    if (by === 'tier') return countBy(c => String(c.tier));
    if (by === 'cleared_by') return countBy(c => c.cleared_by);
    if (by === 'env') return countBy(c => c.env);
    if (by === 'attestation') {
      const all = allChanges().filter(c => c.state === 'cleared');
      return counts([{ key: 'attested', count: all.filter(c => c.attestation).length }, { key: 'pending', count: all.filter(c => c.outcome && !c.attestation).length }]);
    }
    return countBy(c => c.state);
  }
  if (path === '/v1/clearances') {
    const state = query?.state;
    const app = query?.app;
    const items = allChanges().filter(c => (!state || state === 'all' || c.state === state) && (!app || c.app === app));
    return { items, next: null };
  }
  const att = /^\/v1\/clearances\/([^/]+)\/attestation(\/verify)?$/.exec(path);
  if (att) {
    const c = allChanges().find(x => x.id === decodeURIComponent(att[1]));
    if (!c?.attestation) return undefined;
    if (att[2]) return { verified: true, cached: false, checked_at: new Date().toISOString(), digest: c.attestation.digest, subject: `manifest-tree:${c.repo}/${c.env}`, mode: 'keyless', key_id: 'fulcio', identity: 'https://clearance.example/core', issuer: 'https://token.actions.example', rekor: { log_index: c.attestation.rekor_log_index, integrated_time: c.attestation.created_at, verified: true }, errors: [] };
    return bundleOf(c);
  }
  const rec = /^\/v1\/clearances\/([^/]+)\/records$/.exec(path);
  if (rec) return { items: records(decodeURIComponent(rec[1])), next: null };
  const one = /^\/v1\/clearances\/([^/]+)$/.exec(path);
  if (one) return allChanges().find(c => c.id === decodeURIComponent(one[1]));
  if (path === '/v1/attestation-config') return { verifiable: true, modes: ['keyless'], rekor_url: 'https://rekor.sigstore.dev', rekor_entry_url: 'https://search.sigstore.dev/?logIndex={log_index}', identity: 'https://clearance.example/core', issuer: 'https://token.actions.example', key_ids: ['fulcio'], verify_commands: ["curl -s $CLEARANCE_API/v1/clearances/<id>/attestation | clearance attest verify --subject sha256:<tree-digest> --trust-root <trusted-root.json> --identity 'https://clearance.example/core' --issuer 'https://token.actions.example'"] };
  if (path === '/v1/attestations') {
    const items = allChanges().filter(c => c.attestation).map(c => ({
      change_id: c.id, app: c.app, env: c.env, cluster: c.cluster, release_id: `${c.app}-${c.pr}`, tree_digest: `sha256:${c.tree_digest}`, signed_at: c.attestation!.created_at,
      digest: c.attestation!.digest, backend: 'keyless', key_id: 'fulcio', rekor_log_index: c.attestation!.rekor_log_index, rekor_uuid: c.attestation!.rekor_uuid,
      outcome_seq: c.attestation!.outcome_seq, record_seq: c.attestation!.record_seq, verification: c.attestation!.verification,
    })).sort((a, b) => b.signed_at.localeCompare(a.signed_at));
    return { items, next: null };
  }
  if (path === '/v1/evidence' || path === '/v1/evidence/counts') {
    const since = query?.since ? Date.parse(String(query.since)) : 0;
    const rows = evidence().filter((r: any) => (!query?.task || r.task_id === query.task) && (!query?.decision || r.decision === query.decision) && (!query?.agent || r.agent === query.agent)
      && (!query?.app || r.app === query.app) && (!query?.rule || r.rule === query.rule) && (!query?.coverage || r.coverage === query.coverage) && (!since || Date.parse(r.ts) >= since));
    if (path === '/v1/evidence') return { items: rows, next: null };
    const key = String(by ?? 'rule');
    const m = new Map<string, number>();
    for (const r of rows as any[]) { const k = r[key]; if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return counts([...m].map(([k, n]) => ({ key: k, count: n })));
  }
  if (path === '/v1/agents') return { items: agents };
  if (path === '/v1/policy') return policy;
  if (path === '/v1/policy/explain') return explain(String(query?.agent ?? ''), String(query?.tool ?? ''), String(query?.args ?? '{}'));
  if (path === '/v1/map') return mapFixture();
  if (path === '/scopes' || path === '/v1/scopes') return { scopes: SCOPES, source: 'config' };
  if (path.startsWith('/v1/coverage')) return statement(String(query?.scope ?? 'prod'));
  if (path === '/v1/observations/health') return health(String(query?.scope ?? 'prod'));
  if (path === '/v1/observations') {
    if (query?.kind === 'resolution') return { items: query?.scope === 'prod' ? [...resolutions].reverse() : [], next: null };
    return { items: query?.scope === 'prod' ? [{ seq: 48_255, ts: hr(2), actor: { subject: 'user:alex' }, action: { verb: 'kubectl', api: 'scale --replicas=6' } }] : [], next: null };
  }
  if (path === '/v1/exceptions') return { items: [], next: null };
  return undefined;
}
