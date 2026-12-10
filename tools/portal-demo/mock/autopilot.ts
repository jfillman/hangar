// Autopilot's side of the demo world: the agents (definitions as autopilot/agents/ has them, the triage agent pointed at
// flight-api), their sessions and every call they made, as the flight log and Clearance's Evidence page both read it.
// Invented; the shapes are clearance-api's and the gateway's read API's.

const NOW = Date.now();
export const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const sec = (n: number) => n * 1000;
const min = (n: number) => n * 60_000;
const hr = (n: number) => n * 3_600_000;
export const hex = (seed: string, n = 64) => {
  let h = 2166136261;
  let out = '';
  while (out.length < n) {
    for (const ch of seed + out.length) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, n);
};

export const ORG = 'skyport';
const PLATFORM = 'group:default/team-platform';
const RUNTIME = `ghcr.io/${ORG}/autopilot-agent-runtime@sha256:${hex('runtime')}`;

const def = (name: string, o: Record<string, unknown>) => ({
  name, kind: 'task', owner: PLATFORM, identity: { type: 'delegated', serviceAccount: null }, tierCeiling: 'T1', models: ['claude-sonnet-5-5'],
  network: 'clearance+model', compute: 'small', repos: { allow: [] }, triggers: [{ type: 'manual' }], runsIn: 'cluster',
  runtime: { framework: 'generic', sandbox: 'standard', image: RUNTIME }, scopes: {}, hold: null,
  source: { kind: 'bundled', repo: null, path: `agents/${name}.yaml`, commit: null }, ...o,
});
const AIRFRAME_TOOLS = ['airframe.capabilities', 'airframe.explain', 'airframe.plan', 'airframe.apply', 'airframe.status', 'airframe.describe', 'airframe.verify', 'human.request'];

export const agents = [
  def('app-provisioner', {
    description: 'Provisions any app from an AppSpec, or from a plain-language request turned into one: opens each step of its plan as a pull request for a person to merge, and picks up where an earlier run stopped.',
    tools: AIRFRAME_TOOLS, repos: { allow: [`${ORG}/*`] }, limits: { ttl_minutes: 30, tool_calls: 60, github_calls: 150, open_prs: 6, model_tokens: 300000, children: 0 },
    scopes: { airframe: { apps: ['*'], proposeFlight: true } },
  }),
  def('parachute', {
    description: 'Provisions an app from an AppSpec: opens each step of its plan as a pull request for a person to merge, and picks up where an earlier run stopped.',
    tools: AIRFRAME_TOOLS, runsIn: 'client', runtime: { framework: 'generic', sandbox: 'standard', image: null },
    repos: { allow: [`${ORG}/parachute`, `${ORG}/gitops-parachute`, `${ORG}/platform-tenants`] },
    limits: { ttl_minutes: 60, tool_calls: 80, github_calls: 150, open_prs: 6, model_tokens: 300000, children: 0 },
    scopes: { airframe: { apps: ['parachute'], proposeFlight: true } },
  }),
  def('triage-agent', {
    description: 'Reads a failed flight-api pipeline run and proposes a fix as one pull request on the app’s repository.', kind: 'event',
    identity: { type: 'workload', serviceAccount: 'autopilot-runs/triage-agent' },
    tools: ['glidepath.runs.list', 'glidepath.run.get', 'glidepath.logs.get', 'glidepath.explain', 'glidepath.live.list', 'glidepath.live.logs.get', 'repo.file.get', 'repo.pr.open'],
    repos: { allow: [`${ORG}/flight-api`] }, limits: { ttl_minutes: 20, tool_calls: 60, github_calls: 40, open_prs: 1, model_tokens: 400000, children: 0 },
    triggers: [{ type: 'event', source: 'glidepath', bindingKey: 'flight-api.pipelinerun.finished', match: { 'subject.content.outcome': 'failure' }, maxPerHour: 4 }],
    scopes: { glidepath: { apps: ['flight-api'] } },
  }),
  def('cicd-explainer', {
    description: 'Explains a Glidepath pipeline run or release: what ran, what failed and why; changes nothing.', tierCeiling: 'T0',
    tools: ['glidepath.runs.list', 'glidepath.run.get', 'glidepath.logs.get', 'glidepath.explain', 'glidepath.releases.get', 'glidepath.contract'],
    limits: { ttl_minutes: 15, tool_calls: 40, github_calls: 0, open_prs: 0, model_tokens: 120000, children: 0 }, scopes: { glidepath: { apps: ['*'] } },
  }),
  def('nightly-reviewer', {
    description: 'Every night, reviews the fleet’s catalog, Argo apps and metrics and reports what needs a person.', kind: 'scheduled', tierCeiling: 'T0',
    identity: { type: 'workload', serviceAccount: 'autopilot-runs/nightly-reviewer' }, tools: ['catalog.read', 'argo.app.get', 'metrics.query'],
    limits: { ttl_minutes: 30, tool_calls: 120, github_calls: 0, open_prs: 0, model_tokens: 400000, children: 0 }, triggers: [{ type: 'interval', every: '24h' }],
  }),
  def('researcher', {
    description: 'Investigates a service read-only: catalog entries, metrics, logs and Argo state.', tierCeiling: 'T0',
    tools: ['catalog.read', 'metrics.query', 'logs.query', 'argo.app.get'], limits: { ttl_minutes: 30, tool_calls: 60, github_calls: 0, open_prs: 0, model_tokens: 300000, children: 0 },
  }),
];

const limitsOf = (name: string) => {
  const a = agents.find(x => x.name === name)!;
  const l = a.limits as Record<string, number>;
  return { tier_ceiling: a.tierCeiling, ttl_minutes: l.ttl_minutes, tool_calls: l.tool_calls, github_calls: l.github_calls, open_prs: l.open_prs, model_tokens: l.model_tokens, children: l.children, tools: a.tools, models: a.models, network: a.network, compute: a.compute };
};

interface S { id: string; agent: string; principal: string; startedAgo: number; ttl?: number; state: 'live' | 'closed' | 'expired'; used: Record<string, number>; run?: string | null; prompt?: string; tripped?: string; denials?: number; outcome?: Record<string, unknown> | null }
const session = (s: S) => ({
  id: s.id, principal: s.principal, agent: s.agent, limits: limitsOf(s.agent), created_at: iso(s.startedAgo), expires_at: iso(s.startedAgo - min(s.ttl ?? limitsOf(s.agent).ttl_minutes)),
  parent_id: null, depth: 0, task_id: `t-${s.id.slice(2)}`, used: { tool_calls: 0, github_calls: 0, open_prs: 0, model_tokens: 0, children: 0, ...s.used }, reserved: {},
  children: [], tripped: !!s.tripped, trip_reason: s.tripped ?? null, denials: s.denials ?? 0, closed: s.state !== 'live', run: s.run ?? null,
  input: s.prompt ? { prompt: s.prompt, started_by: s.principal.startsWith('user:') ? s.principal : 'glidepath' } : null, outcome: s.outcome ?? null, state: s.state,
});

let ended: Record<string, { at: string; reason: string }> = {};

const baseSessions = () => [
  session({ id: 's-research-boarding', agent: 'researcher', principal: 'user:sam', startedAgo: min(3), state: 'live', run: 'run-research-7q2', prompt: 'Why did boarding-api p95 latency jump at 21:40?', used: { tool_calls: 9, model_tokens: 41200 } }),
  session({ id: 's-explain-baggage', agent: 'cicd-explainer', principal: 'user:alex', startedAgo: min(11), state: 'live', run: 'run-explain-4mz', prompt: 'Explain every baggage-api release this month, with timings.', used: { tool_calls: 31, model_tokens: 120000 }, tripped: 'model budget' }),
  session({ id: 's-triage-flight', agent: 'triage-agent', principal: 'autopilot-runs/triage-agent', startedAgo: min(47), state: 'closed', run: 'run-triage-x81', prompt: 'flight-api pipelinerun flight-api-ci-8k2p finished: failure', used: { tool_calls: 7, github_calls: 4, open_prs: 1, model_tokens: 88300 },
    outcome: { status: 'done', finished_at: iso(min(44)), turns: 6, tool_calls: 7, not_ok: 0, reason: '', result: { bytes: 612, sha256: hex('triage-res'), truncated: false, expires_at: iso(-hr(24 * 30)) } } }),
  session({ id: 's-parachute', agent: 'parachute', principal: 'user:james', startedAgo: min(95), state: 'closed', used: { tool_calls: 12, github_calls: 34, open_prs: 2 } }),
  session({ id: 's-parachute-sam', agent: 'parachute', principal: 'user:sam', startedAgo: min(22), state: 'closed', used: { tool_calls: 2 }, denials: 1 }),
  session({ id: 's-checkin', agent: 'app-provisioner', principal: 'user:james', startedAgo: hr(6.3), state: 'closed', used: { tool_calls: 9, github_calls: 41, open_prs: 2 } }),
  session({ id: 's-nightly', agent: 'nightly-reviewer', principal: 'autopilot-runs/nightly-reviewer', startedAgo: hr(9), state: 'closed', run: 'run-nightly-c3d', prompt: 'nightly review', used: { tool_calls: 46, model_tokens: 212000 },
    outcome: { status: 'done', finished_at: iso(hr(8.8)), turns: 12, tool_calls: 46, not_ok: 0, reason: '', result: { bytes: 1400, sha256: hex('nightly-res'), truncated: false, expires_at: iso(-hr(24 * 30)) } } }),
];
export const sessions = () => baseSessions().map(s => (ended[s.id] ? { ...s, closed: true, state: 'closed' as const, outcome: null } : s));

// ---- the evidence chain

let SEQ = 48_100;
type Ev = Record<string, unknown>;
const recs: Ev[] = [];
function rec(sessionId: string, agoMs: number, tool: string, o: Ev = {}) {
  const s = baseSessions().find(x => x.id === sessionId)!;
  const seq = ++SEQ;
  recs.push({
    seq, ts: iso(agoMs), task_id: s.task_id, session: s.id, parent: null, principal: s.principal, agent: s.agent, tool, tier: tool.startsWith('session.') ? null : 0,
    decision: 'allow', rule: null, target: null, args_sha256: hex(`a${seq}`), result: 'ok', app: null, schema: 'clearance.evidence/v1', boundary: 'runtime',
    coverage: 'authorized-and-verified', verified: ['principal', 'tool', 'decision'], claimed: [], prev_hash: hex(`h${seq - 1}`), hash: hex(`h${seq}`), assurance: 'checkpointed', ...o,
  });
}
const P = 's-parachute';
const p0 = min(95);
rec(P, p0, 'session.open', { result: 'opened from an MCP client (session_open)', app: 'parachute' });
rec(P, p0 - sec(20), 'airframe.capabilities', { app: 'parachute', result: 'ok: 20 XR kinds, chart fields, components' });
rec(P, p0 - sec(70), 'airframe.plan', { app: 'parachute', result: 'ok: AppSpec planned, 3 steps, environments dev, test, staging, prod' });
rec(P, p0 - sec(150), 'airframe.apply', { app: 'parachute', tier: 1, target: `github://${ORG}/platform-tenants`, result: `PR opened: ${ORG}/platform-tenants#41 (the app’s repos and pipeline)`, verified: ['principal', 'tool', 'decision', 'receipt'] });
rec(P, p0 - min(41), 'airframe.status', { app: 'parachute', result: 'awaiting-merge: platform-tenants#41 merged by james' });
rec(P, p0 - min(43), 'airframe.apply', { app: 'parachute', tier: 1, target: `github://${ORG}/gitops-parachute`, result: `PR opened: ${ORG}/gitops-parachute#1 (merge: person; dev, test, staging, prod with a canary)`, verified: ['principal', 'tool', 'decision', 'receipt'] });
rec(P, p0 - min(52), 'airframe.verify', { app: 'parachute', result: 'ok: 9 of 9 checks in dev' });
rec(P, p0 - min(53), 'session.close', { app: 'parachute', result: 'closed by the client' });

const PS = 's-parachute-sam';
rec(PS, min(22), 'session.open', { result: 'opened from an MCP client (session_open)' });
rec(PS, min(21), 'airframe.status', { app: 'parachute', result: 'ok' });
rec(PS, min(19), 'airframe.apply', { app: 'baggage-api', tier: 1, decision: 'deny', rule: 'R023', coverage: 'attempted-refused', result: 'refused: that app is not on this agent’s Airframe allowlist' });

const C = 's-checkin';
const c0 = hr(6.3);
rec(C, c0, 'session.open', { result: 'opened from an MCP client (session_open)', app: 'checkin-api' });
rec(C, c0 - sec(30), 'airframe.capabilities', { app: 'checkin-api' });
rec(C, c0 - sec(80), 'airframe.plan', { app: 'checkin-api', result: 'ok: 4 steps, environments dev and prod' });
rec(C, c0 - min(4), 'airframe.apply', { app: 'checkin-api', tier: 1, target: `github://${ORG}/checkin-api`, result: `PR opened: ${ORG}/checkin-api#1` });
rec(C, c0 - min(9), 'human.request', { app: 'checkin-api', result: 'answered by james: "2 replicas in prod"' });
rec(C, c0 - min(25), 'airframe.apply', { app: 'checkin-api', tier: 1, target: `github://${ORG}/gitops-checkin-api`, result: `PR opened: ${ORG}/gitops-checkin-api#7 (merge: person)` });
rec(C, c0 - min(70), 'airframe.verify', { app: 'checkin-api', result: 'ok: 9 of 9 checks' });

const T = 's-triage-flight';
const t0 = min(47);
rec(T, t0, 'session.open', { result: 'event glidepath flight-api.pipelinerun.finished (outcome failure)', app: 'flight-api' });
rec(T, t0 - sec(15), 'run.launch', { result: 'run-triage-x81', app: 'flight-api' });
rec(T, t0 - sec(30), 'glidepath.run.get', { app: 'flight-api', result: 'ok: flight-api-ci-8k2p, task unit-test failed' });
rec(T, t0 - sec(50), 'glidepath.logs.get', { app: 'flight-api', result: 'ok: 412 lines' });
rec(T, t0 - sec(70), 'glidepath.explain', { app: 'flight-api', result: 'ok: known failure test-timezone' });
rec(T, t0 - sec(110), 'repo.file.get', { app: 'flight-api', target: `github://${ORG}/flight-api`, result: 'ok: tests/test_departures.py' });
rec(T, t0 - sec(160), 'repo.pr.open', { app: 'flight-api', tier: 1, target: `github://${ORG}/flight-api`, result: `PR opened: ${ORG}/flight-api#390`, verified: ['principal', 'tool', 'decision', 'receipt'] });
rec(T, t0 - sec(180), 'session.close', { app: 'flight-api', result: 'done' });

const E = 's-explain-baggage';
rec(E, min(11), 'session.open', { result: 'started by alex (Run)', app: 'baggage-api' });
rec(E, min(11) - sec(10), 'run.launch', { result: 'run-explain-4mz', app: 'baggage-api' });
for (let i = 0; i < 6; i++) rec(E, min(10) - sec(60 * i), i % 2 ? 'glidepath.releases.get' : 'glidepath.run.get', { app: 'baggage-api' });
rec(E, min(4), 'model.call', { app: 'baggage-api', decision: 'deny', rule: 'BUDGET', coverage: 'attempted-refused', result: 'refused: model_tokens 120000 of 120000; breaker tripped' });

const R = 's-research-boarding';
rec(R, min(3), 'session.open', { result: 'started by sam (Run)', app: 'boarding-api' });
rec(R, min(3) - sec(10), 'run.launch', { result: 'run-research-7q2', app: 'boarding-api' });
rec(R, min(2.5), 'metrics.query', { app: 'boarding-api', result: 'ok: p95 latency, 6 h' });
rec(R, min(2), 'argo.app.get', { app: 'boarding-api', result: 'ok: synced, healthy' });
rec(R, min(1.4), 'logs.query', { app: 'boarding-api', result: 'ok: 2,140 lines' });

const N = 's-nightly';
rec(N, hr(9), 'session.open', { result: 'interval trigger (every 24h)' });
rec(N, hr(9) - sec(10), 'run.launch', { result: 'run-nightly-c3d' });
for (let i = 0; i < 5; i++) rec(N, hr(9) - min(2 + i * 2), ['catalog.read', 'argo.app.get', 'metrics.query'][i % 3]);

export const evidence = () => [...recs, ...extra].sort((a, b) => (b.seq as number) - (a.seq as number));
const extra: Ev[] = [];

export const results: Record<string, unknown> = {
  's-triage-flight': {
    session: 's-triage-flight', task_id: 't-triage-flight', agent: 'triage-agent', status: 'done', truncated: false, turns: 6, reason: '', written_at: iso(min(44)), expires_at: iso(-hr(24 * 30)),
    tool_calls: [{ tool: 'glidepath.run.get', ok: true, rule: null }, { tool: 'glidepath.logs.get', ok: true, rule: null }, { tool: 'repo.pr.open', ok: true, rule: null }],
    final_text: '**flight-api-ci-8k2p failed in `unit-test`.** `test_departures_sorted` assumes the runner is on UTC; the new runner image is not, so the 23:30 departure sorted onto the next day.\n\nOpened **skyport/flight-api#390**: the test pins `TZ=UTC` and compares timezone-aware times. Nothing else changes. A person needs to review and merge it.',
  },
  's-nightly': {
    session: 's-nightly', task_id: 't-nightly', agent: 'nightly-reviewer', status: 'done', truncated: false, turns: 12, reason: '', written_at: iso(hr(8.8)), expires_at: iso(-hr(24 * 30)), tool_calls: [],
    final_text: 'All four Skyport services healthy in dev and prod. **Needs a person:** baggage-api has a tier 3 change holding in Clearance; boarding-api prod has 6 replicas against an HPA minimum of 3.',
  },
};

const humanRequests = [
  { id: 'hr-checkin-1', task_id: 't-checkin', session: 's-checkin', agent: 'app-provisioner', owner: 'user:james', group: PLATFORM, question: 'How many replicas should checkin-api run in prod?', options: ['1', '2', '3'], created_at: iso(hr(6.2)), expires_at: iso(hr(5.2)), status: 'answered', answer: '2 replicas in prod', answered_by: 'user:james', answered_via: null, answered_at: iso(hr(6.15)) },
];

const events = [
  { id: 'ev-1', received_at: iso(min(47)), source: 'glidepath', routing_key: 'flight-api.pipelinerun.finished', type: 'dev.cdevents.pipelinerun.finished', app: 'flight-api', subject: { id: 'flight-api-ci-8k2p', content: { outcome: 'failure' } }, outcomes: [{ agent: 'triage-agent', result: 'launched', session: 's-triage-flight', run: 'run-triage-x81' }] },
  { id: 'ev-0', received_at: iso(hr(5)), source: 'glidepath', routing_key: 'flight-api.pipelinerun.finished', type: 'dev.cdevents.pipelinerun.finished', app: 'flight-api', subject: { id: 'flight-api-ci-7c1d', content: { outcome: 'success' } }, outcomes: [] },
];

const policyTools = [
  ...['airframe.capabilities', 'airframe.explain', 'airframe.plan', 'airframe.status', 'airframe.describe', 'airframe.verify', 'human.request', 'glidepath.runs.list', 'glidepath.run.get', 'glidepath.logs.get', 'glidepath.explain', 'glidepath.live.list', 'glidepath.live.logs.get', 'glidepath.releases.get', 'glidepath.contract', 'repo.file.get', 'catalog.read', 'argo.app.get', 'metrics.query', 'logs.query'].map(name => ({ name, tier: 'T0' })),
  ...['airframe.apply', 'airframe.configure', 'repo.pr.open', 'glidepath.run.rerun', 'glidepath.cicd.propose'].map(name => ({ name, tier: 'T1' })),
  ...['glidepath.promote', 'glidepath.rollback'].map(name => ({ name, tier: 'T2' })),
];

/** The reads and writes Autopilot's pages make; undefined when the path is not one of them. */
export async function autopilotAnswer(method: string, path: string, query: Record<string, any> = {}, body?: Record<string, unknown>): Promise<unknown> {
  const endM = /^\/v1\/sessions\/([^/]+)\/(end|freeze)$/.exec(path);
  if (method === 'POST' && endM) {
    await new Promise(r => setTimeout(r, 400));
    const id = decodeURIComponent(endM[1]);
    const reason = String(body?.reason ?? '');
    ended[id] = { at: new Date().toISOString(), reason };
    const s = baseSessions().find(x => x.id === id)!;
    extra.push({ ...recs.find(r => r.session === id), seq: 48_400 + extra.length, ts: new Date().toISOString(), tool: 'session.end', tier: null, principal: 'user:james', decision: 'allow', rule: null, result: `ended by james: ${reason}`, coverage: 'authorized-and-verified', hash: hex(`end${id}`) });
    return endM[2] === 'end' ? { session: id, closed: true } : { session: id, tripped: true, trip_reason: s.trip_reason ?? reason };
  }
  if (method !== 'GET') return undefined;
  if (path === '/v1/sessions') {
    const items = sessions().filter(s => !query.agent || s.agent === query.agent);
    return { items, next: null };
  }
  const res = /^\/v1\/sessions\/([^/]+)\/result$/.exec(path);
  if (res) return results[decodeURIComponent(res[1])];
  if (path === '/v1/agents') return { items: agents, rejected: [] };
  const one = /^\/v1\/agents\/([^/]+)$/.exec(path);
  if (one) return agents.find(a => a.name === decodeURIComponent(one[1]));
  if (path === '/v1/human/requests') return { items: humanRequests.filter(h => !query.agent || h.agent === query.agent) };
  if (path === '/v1/events') return { items: events.filter(e => !query.agent || e.outcomes.some(o => o.agent === query.agent)) };
  if (path === '/v1/runtimes') return { items: [{ name: 'generic', image: RUNTIME, kind: 'runtime', framework: 'generic', summary: 'The generic agent runtime.', status: 'available' }], custom_images: [] };
  if (path === '/drift') return { drift: false };
  if (path === '/v1/policy' && query.__tools) return { tools: policyTools };
  return undefined;
}

export const toolTiers = policyTools;
