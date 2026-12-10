// The Airframe scorecard over time. Every snapshot is a JSON file the scorecard tool wrote
// (tools/airframe-scorecard/scorecard.py --json), committed beside the tool, so the numbers on
// the page are the tool's own output, never retyped. To add a snapshot: run the tool with
// --json baseline-<date>.json, commit it, and give it a label below.
import { gh, ghTree } from '../lib/url';

type Raw = {
  overall: number;
  grade: string;
  a_plus: boolean;
  dimensions: Record<string, { score: number; grade: string; checks: Record<string, number>; note: string }>;
  acceptance: Record<string, boolean>;
};

const files = import.meta.glob<Raw>('../../../tools/airframe-scorecard/baseline-*.json', { eager: true, import: 'default' });

// What each snapshot was, in words. A file with no entry here still shows, labelled by its file name.
const labels: Record<string, { date: string; label: string; note: string }> = {
  'baseline-2026-09-26': {
    date: '2026-09-26',
    label: 'Baseline',
    note: 'Before any of the A+ work. One acceptance check passed: every live values file rendered.',
  },
  'baseline-2026-09-26b': {
    date: '2026-09-26',
    label: 'M0',
    note: 'The chart guard, chart tests and CI, AGENTS.md and a first airframe validate. M0 closed the next day against a target of 35.',
  },
  'baseline-2026-09-29': {
    date: '2026-09-29',
    label: 'M1 and M2',
    note: 'A strict schema, component outputs, a contract bundle, the release-file split, an ownership gate, field-level agent scope and replayable walkthroughs.',
  },
  'baseline-2026-10-09': {
    date: '2026-10-09',
    label: 'Review fixes',
    note: 'Fixes from the architecture review: AGENTS.md on every component, an owner and a risk class on every values field, status conditions and reason codes on 17 of 20 XRDs, and every XRD described and in the catalog. Past the M2 target of 75 for the first time.',
  },
  'baseline-2026-10-09b': {
    date: '2026-10-09',
    label: 'AppSpec in the contract',
    note: 'The AppSpec schema (one document stating an app and its environments) moved into Airframe\'s contract bundle, where an agent reading the contract finds it. Interaction surface doubled; the airframe.* tools are what it still lacks.',
  },
  'baseline-2026-10-25': {
    date: '2026-10-25',
    label: 'Cloud targets and the rebuild',
    note: 'Three new XRDs (23 in all), cross-field CEL rules on 22 of them, fromComponent in nearly every env entry (2 literals left of 78), 23 chart guards and 48 chart tests, seven walkthroughs. Past the M3 target of 88, though M3 itself (the planner and airframe.* tools) is not built. The chart README got shorter when it was rewritten to describe today\'s chart, which cost a little discoverability.',
  },
  'baseline-2026-10-28': {
    date: '2026-10-28',
    label: 'airframe.* tools behind Clearance',
    note: 'Seven read-only airframe.* tools (capabilities, validate, explain, plan, status, describe, verify) behind Clearance over a GET-only Kubernetes reader, live on the dev cluster through MCP (autopilot#19). The planner\'s cicd.yaml patch now passes Glidepath\'s agent scope. The schema marks its 12 deliberate passthroughs, so every other object is strict (airframe#128). The scorecard itself got more honest (hangar#94): tools are counted from what Clearance registers rather than a file name, the extraManifests deny is measured instead of hard-coded, and typed maps and if/then fragments are no longer miscounted as open objects. One check left: two cross-app URLs that wait on fromService.',
  },
  'baseline-2026-10-29': {
    date: '2026-10-29',
    label: 'A+: fromService',
    note: 'The last derived-name literals are gone: env[].fromService (airframe v0.3.168) builds another app\'s Service URL from the namespace convention the platform now passes every environment, so an agent never guesses it. All 14 acceptance checks pass and the overall clears 97: the A+ bar. The milestone it measures readiness for, the parachute sentence running live through Clearance, is still ahead (airframe.apply, the agents\' GitHub App, AgentRun).',
  },
  'baseline-2026-11-29': {
    date: '2026-11-29',
    label: 'Re-measured on the new clusters',
    note: 'Still A+ after the move to three managed clusters (a hub, a portal and one for workloads). The scorecard had drifted: the gateway code it reads (the tool registry, agent profiles, field scope) moved from Python Clearance to Autopilot\'s engine, so those inputs matched nothing and Interaction surface and Safety integration would have read F; it also counted seven values files from the retired lab. It now reads the new cluster repos, Autopilot\'s engine and Hangar pack, and only the upper files a live ApplicationSet reads, and it prints a count for every input. Three new XRDs (Agent, AgentRepository, AgentRun; 26 in all), nine airframe.* tools including apply and configure.',
  },
};

export type Snapshot = Raw & { id: string; date: string; label: string; note: string; passed: number };

export const snapshots: Snapshot[] = Object.entries(files)
  .map(([path, raw]) => {
    const id = path.split('/').pop()!.replace(/\.json$/, '');
    const meta = labels[id] ?? { date: id.replace(/^baseline-/, '').slice(0, 10), label: id, note: '' };
    return { ...raw, id, ...meta, passed: Object.values(raw.acceptance).filter(Boolean).length };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

export const latest = snapshots[snapshots.length - 1];
export const first = snapshots[0];

// The roadmap's milestone targets (docs/autopilot/roadmap.md). A+ is 97 and all fourteen checks.
export const targets = [
  { milestone: 'M0', score: 35, name: 'Stabilize' },
  { milestone: 'M1', score: 60, name: 'Contract' },
  { milestone: 'M2', score: 75, name: 'Safe write' },
  { milestone: 'M3', score: 88, name: 'Autopilot core' },
  { milestone: 'M4', score: 93, name: 'Skyport AI' },
  { milestone: 'M5', score: 97, name: 'Evidence' },
];
export const aPlus = 97;

// What the latest run found, and what A+ still needs, per dimension. Written from the latest
// snapshot's own metrics; update these when a new snapshot moves a dimension.
export const findings: Record<string, { found: string; next: string }> = {
  '1 Discoverability': {
    found: 'AGENTS.md on all 26 components and every XRD in the catalog with an agent summary; the chart README is 197 lines',
    next: 'a chart README that documents every values key again',
  },
  '2 Schema precision': {
    found: 'every schema node is described; all 68 non-passthrough objects strict, 12 passthroughs marked; 16 of 26 XRDs carry a cross-field CEL rule',
    next: 'CEL on the other 10 XRDs, tighter leaf fields (85 of 214 constrained), examples (none yet)',
  },
  '3 Component contracts': {
    found: '26 of 26 XRDs declare verify checks, 20 declare outputs; no env entry hard-codes a derived name (0 of 76: fromComponent, fromService)',
    next: 'held; AF-SVC-001 flags a hand-written in-cluster URL',
  },
  '4 Pre-merge validation': {
    found: 'airframe validate is a CI check, with 25 chart guards that say what to fix and 12 dead-end rules',
    next: 'held; kubeconform (L3) and SARIF output are still not built',
  },
  '5 Write safety': {
    found: 'every values field carries an owner and a risk class; none of the 15 live files mixes owners',
    next: 'held; keep machine-owned data in the release file',
  },
  '6 Observe and verify': {
    found: '23 of 26 XRDs declare status conditions and a closed set of reason codes; describe, status and verify are tools',
    next: 'RolloutWatch, SecretStore and SLO',
  },
  '7 Docs for agents': {
    found: 'seven walkthroughs, and every YAML block in the user docs parses',
    next: 'held; every new component ships its walkthrough',
  },
  '8 Interaction surface': {
    found: 'nine airframe.* tools in Autopilot\'s Hangar pack: seven read-only, plus apply and configure, which open pull requests for a person to merge',
    next: 'a config API beside Tower\'s UI',
  },
  '9 Safety integration': {
    found: 'every values field is risk-classed; field-level agent scope and the extraManifests deny are in Autopilot\'s gateway',
    next: 'held; extraManifests and the other escape hatches stay denied to agents',
  },
  '10 Hygiene and determinism': {
    found: 'helm lint, 60 chart tests and chart CI; all 15 live values files render',
    next: 'held; the scorecard job in Airframe CI is skipped (no fleet token) and clones the retired lab repos',
  },
};

export const links = {
  tool: gh('hangar', 'tools/airframe-scorecard/scorecard.py'),
  data: ghTree('hangar', 'tools/airframe-scorecard'),
  rubric: gh('hangar', 'docs/autopilot/airframe-ai-friendly.md'),
  roadmap: gh('hangar', 'docs/autopilot/roadmap.md'),
};
