import * as F from './fixtures';
import { breakglassRoute } from './breakglass';
import * as FL from './fleet';
import * as R from './releases';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const text = (body: string) => new Response(body, { status: 200, headers: { 'Content-Type': 'text/plain' } });

const unknown = new Set<string>();
function miss(url: string) {
  if (!unknown.has(url)) {
    unknown.add(url);
    console.warn('[demo] unmocked', url);
  }
  return json({ error: 'not in demo data' }, 404);
}

async function route(input: string, init?: RequestInit): Promise<Response> {
  const url = new URL(input, 'http://demo.local');
  const p = url.pathname;
  const q = url.searchParams;
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const method = (init?.method ?? 'GET').toUpperCase();
  await new Promise(r => setTimeout(r, 120));

  // kubernetes proxy
  if (p.startsWith('/api/kubernetes/proxy')) {
    const kp = p.slice('/api/kubernetes/proxy'.length) + url.search;
    const cluster = (init?.headers as any)?.['Backstage-Kubernetes-Cluster'] ?? 'dev';
    if (method !== 'GET') return json({ metadata: { name: 'ok' } });
    const prov = FL.provisioningRoute(kp);
    if (prov) return json(prov);
    if (kp.startsWith('/apis/tekton.dev/v1/pipelineruns')) return json(FL.fleetPipelineRuns());
    if (kp.startsWith('/apis/tekton.dev/v1/taskruns')) return json(FL.fleetTaskRuns(decodeURIComponent(url.searchParams.get('labelSelector') ?? '')));
    if (kp.includes('/parents/-/results')) return json(FL.fleetResults());
    if (kp.startsWith('/api/v1/configmaps') && kp.includes('release-tracking')) return json(FL.fleetReleaseRecords());
    if (kp.startsWith('/api/v1/events')) return json({ items: [] });
    const nsEvents = kp.match(/^\/api\/v1\/namespaces\/app-([a-z-]+?)-(dev|staging|prod)\/events/);
    if (nsEvents) return json({ items: eventsFor(nsEvents[1], nsEvents[2]) });
    if (kp.includes('/services/prometheus') || kp.includes(':9090/proxy')) {
      const inner = new URL('http://x' + kp.slice(kp.indexOf('/proxy') + 6));
      const query = inner.searchParams.get('query') ?? '';
      if (query.includes('dora_')) {
        if (inner.pathname.endsWith('query_range')) return json({ status: 'success', data: { resultType: 'matrix', result: FL.doraRange(query, Number(inner.searchParams.get('start')), Number(inner.searchParams.get('end')), Number(inner.searchParams.get('step'))) } });
        return json({ status: 'success', data: { resultType: 'vector', result: FL.doraInstant(query) } });
      }
      if (inner.pathname.endsWith('query_range')) {
        return json(F.promRange(query, Number(inner.searchParams.get('start')), Number(inner.searchParams.get('end')), Number(inner.searchParams.get('step'))));
      }
      return json(F.promInstant(query));
    }
    if (kp.includes('results.tekton.dev')) return json({ records: [], nextPageToken: '' });
    if (kp.includes('/log?')) return text(F.taskLog(kp));
    const tk = F.tektonFor(kp);
    if (tk) return json(tk);
    const raw = F.rawNamespaceList(kp.split('?')[0], cluster);
    if (raw) return json(raw);
    return miss(input);
  }

  // Agent requests (Tower v0.11x): the demo has no agents asking for anything.
  if (p.startsWith('/api/agent-requests')) return json({ requests: [] });

  if (p === '/api/pull-requests/pull-requests') {
    const app = q.get('appName') ?? '';
    return json(app === FL.PROVISIONING_APP ? FL.provisioningPrs() : F.demoPullRequests(app));
  }
  if (p === '/api/pull-requests/request-pr') return json(q.get('name') === FL.PROVISIONING_APP ? FL.provisioningRequestPr() : { pr: null });
  if (p === '/api/pull-requests/pending-requests') return json({ requests: [] });
  if (p.startsWith('/api/provisioning-history/')) return method === 'GET' ? json(FL.provisioningHistory(p)) : json({ ok: true });

  if (p.startsWith('/api/argocd/find/name/')) {
    return json(F.argoAppFor(decodeURIComponent(p.split('/').pop()!)));
  }

  if (p.startsWith('/api/glidepath/breakglass/')) {
    return breakglassRoute(p.slice('/api/glidepath/breakglass'.length), q, method, body);
  }

  if (p.startsWith('/api/glidepath')) {
    const sub = p.slice('/api/glidepath'.length);
    // Since Tower v0.105 (Oct 30, 2026) Tekton is read through glidepath-api, not the Kubernetes proxy: the same
    // fixtures, served on the backend's live and fleet routes.
    if (sub === '/live-runs') {
      const ns = `/apis/tekton.dev/v1/namespaces/app-${q.get('app')}-cicd`;
      return json({ pipelineRuns: F.tektonFor(`${ns}/pipelineruns`)?.items ?? [], taskRuns: F.tektonFor(`${ns}/taskruns`)?.items ?? [] });
    }
    if (sub === '/live-log') return text(F.taskLog(`?container=${q.get('container') ?? ''}`));
    if (sub === '/live-stream' || sub === '/fleet/live/stream') return json({ error: 'no stream in the demo' }, 404);
    if (sub === '/fleet/releases') return json({ releases: FL.fleetReleaseRecords().items.map((r: any) => ({ name: r.metadata.name, namespace: r.metadata.namespace, labels: r.metadata.labels, data: r.data })) });
    if (sub === '/fleet/release-events') return json({ events: [] });
    if (sub === '/previews') return json({ previews: [] });
    if (sub === '/fleet/live') return json({ pipelineRuns: FL.fleetPipelineRuns().items });
    if (sub === '/fleet/live/taskruns') {
      const names = (q.get('pipelineRuns') ?? '').split(',').filter(Boolean);
      return json({ taskRuns: FL.fleetTaskRuns(`tekton.dev/pipelineRun in (${names.join(',')})`).items });
    }
    if (sub === '/fleet/history') {
      const since = Date.now() - Number(q.get('sinceHours') ?? 24) * 3600_000;
      const st: Record<string, string> = { SUCCESS: 'succeeded', FAILURE: 'failed', CANCELLED: 'cancelled' };
      const runs = FL.fleetResults().results
        .filter((r: any) => Date.parse(r.summary.start_time) >= since)
        .slice(0, Number(q.get('limit') ?? 500))
        .map((r: any) => {
          const ns = r.name.split('/')[0];
          return { result: r.name, name: r.annotations['object.metadata.name'], namespace: ns, app: ns.replace(/^app-|-cicd$/g, ''),
            pipeline: r.annotations['tekton.dev/pipeline'], status: st[r.summary.status] ?? 'unknown', startTime: r.summary.start_time,
            endTime: r.summary.end_time, commit: r.summary.annotations.commit, eventType: r.summary.annotations.eventType };
        });
      return json({ runs });
    }
    switch (sub) {
      case '/head': return json(F.repoHead(q.get('repo')!, q.get('ref') ?? undefined));
      case '/images': return json(F.imagesFor(q.get('repo')!));
      case '/pipeline-order': return json(F.pipelineOrder);
      case '/pipeline-history/runs': return json({ runs: [] });
      case '/argo/capabilities': {
        const flight = q.get('cluster') === 'prod';
        return json({ tier: flight ? 'flight' : 'ground', autoPrune: !flight, refresh: true, sync: true, force: !flight, terminate: true, podRestart: true });
      }
      case '/config/components': return json({ components: [{
        type: 'postgresql', kind: 'PostgreSQLInstance', summary: 'A PostgreSQL database for the app, with its connection secret',
        spec: { type: 'object', properties: { instances: { type: 'integer', minimum: 1, maximum: 5, default: 1 }, storage: { type: 'string', default: '5Gi' } } },
        outputs: { url: { kind: 'secret', secret: '<name>-conn', key: 'uri' }, host: { kind: 'secret', secret: '<name>-conn', key: 'host' } },
      }] });
      case '/release/rollback-plan': return json({
        current: { releaseId: 'c-4f9c', image: `ghcr.io/${F.OWNER}/flight-api:1.8.0-4f9c2ab`, state: 'progressing', stateAt: F.ago(9) },
        targets: [
          { releaseId: 'c-b71e', image: `ghcr.io/${F.OWNER}/flight-api:1.7.2-b71e0d4`, healthyAt: F.ago(1300), state: 'superseded' },
          { releaseId: 'c-8e3f', image: `ghcr.io/${F.OWNER}/flight-api:1.7.1-8e3f1a0`, healthyAt: F.ago(4200), state: 'superseded' },
        ] });
      case '/release/rollback': return json({ prUrl: `https://github.com/${F.OWNER}/gitops-prod/pull/218`, alreadyOpen: false });
      case '/argo/rollout-actions': {
        if (method !== 'GET') return json({ ok: true });
        const flight = q.get('cluster') === 'prod';
        const a = (name: string, disabled = false) => ({ name, disabled, allowed: true, bypass: false });
        return json({ tier: flight ? 'flight' : 'ground', env: q.get('appName')?.split('-').pop(), app: F.FEATURED, owner: F.OWNER, rollbackAllowed: true,
          actions: [a('resume'), a('skip-current-step'), a('promote-full'), a('pause', true), a('abort'), a('retry', true), a('restart')] });
      }
      case '/provenance': return json(F.provenanceFor(q.get('image')!));
      case '/deploy-history': return json(F.deployHistoryFor(body.appName, body.environments));
      case '/promote': return json(body?.targetEnv === 'prod'
        ? { mode: 'pr', prUrl: `https://github.com/${F.OWNER}/gitops-prod/pull/215`, alreadyOpen: false }
        : { mode: 'direct-commit', commitUrl: `https://github.com/${F.OWNER}/${body?.appName}/commit/${F.shaFor('c3e81f0')}` });
      case '/argo/refresh':
      case '/argo/sync': return json({ ok: true });
      case '/release-record': { const r: any = F.releaseRecordFor(q); return r._ok ? json(r) : json(r, 404); }
      case '/release-records': return json(R.releaseRecordsFor(q.get('appName')));
      case '/release-draft': return method === 'GET' ? json(R.draftFor(q.get('appName')))
        : json({ commitUrl: `https://github.com/${F.OWNER}/${body?.appName}/commit/${F.shaFor('d41e7a2')}`, draft: body?.draft });
      case '/release-mode': return method === 'GET' ? json(R.modeFor(q.get('appName')))
        : json({ prUrl: `https://github.com/${F.OWNER}/gitops-cluster-dev-tenants/pull/41`, alreadyOpen: false });
      case '/release-signoff': { const s = R.signoffRoute(q.get('imageTag')); return s ? json(s) : json({}, 404); }
      case '/release-planned': return json(R.plannedFor());
      case '/release-calendar': return json(R.calendar());
      case '/release-record/human-context': return json({ prUrl: `https://github.com/${F.OWNER}/gitops-prod/pull/217`, alreadyOpen: false });
      case '/config/cicd':
        if (method === 'GET') return json(F.cicdFor(q.get('repo') ?? q.get('appName') ?? F.FEATURED));
        return json({ prUrl: `https://github.com/${F.OWNER}/flight-api/pull/192`, alreadyOpen: false });
      case '/config':
        if (method === 'GET') return json(F.appConfigFor(q.get('appName') ?? q.get('repo') ?? F.FEATURED, q.get('env') ?? 'dev', q.get('cluster') ?? 'dev'));
        return json({ prUrl: `https://github.com/${F.OWNER}/gitops-${body?.env === 'prod' ? 'prod' : 'dev'}/pull/${body?.env === 'prod' ? 216 : 78}`, alreadyOpen: false });
      case '/config/platform-envs': return json({ envs: ['dev', 'staging'] });
      case '/config/platform-env':
        if (method === 'GET') { const c = F.appConfigFor(q.get('appName') ?? F.FEATURED, q.get('env') ?? 'dev', 'dev'); return json({ repo: `${F.OWNER}/${q.get('appName')}`, path: q.get('file') === 'base' ? 'glidepath/base.yaml' : `platform/${q.get('env') ? 'envs/' + q.get('env') : 'pr-env'}.yaml`, values: c.values, raw: c.raw }); }
        return json({ prUrl: `https://github.com/${F.OWNER}/flight-api/pull/193`, alreadyOpen: false });
      case '/config/env-xr': return json({ env: q.get('env'), path: `envs/${q.get('env')}.yaml`, configMapGenerator: true });
      case '/config/configmap-files':
        if (method === 'GET') return json({ cluster: q.get('cluster'), env: q.get('env'), path: `apps/${q.get('appName')}/${q.get('env')}/files`, configMapName: `${q.get('appName')}-files`, files: [{ name: 'application.properties', content: 'spring.jpa.open-in-view=false\nmanagement.endpoint.health.probes.enabled=true\n' }] });
        return json({ prUrl: `https://github.com/${F.OWNER}/gitops-dev/pull/79`, alreadyOpen: false });
      case '/config/schema':
      case '/config/cicd/schema': return json({ type: 'object' });
      default:
        return miss(input);
    }
  }
  return miss(input);
}

export const apis = {
  discovery: { getBaseUrl: async (id: string) => `/api/${id}` },
  fetch: { fetch: (input: any, init?: RequestInit) => route(typeof input === 'string' ? input : input.url, init) },
  catalog: {
    getEntities: async (req?: any) => {
      const name = req?.filter?.['metadata.name'];
      return { items: name ? F.entities.filter(e => e.metadata.name === name) : F.entities };
    },
    getEntityByRef: async (ref: any) => {
      const name = typeof ref === 'string' ? ref.split('/').pop() : ref.name;
      return F.entities.find(e => e.metadata.name === name);
    },
  },
  starred: {
    starredEntitie$: () => ({ subscribe: (fn: any) => { const v = typeof fn === 'function' ? fn : fn.next; v?.(new Set([`component:default/${F.FEATURED}`])); return { unsubscribe() {} }; } }),
    toggleStarred: async () => {},
    isStarred: async () => false,
  },
  notifications: {
    getNotifications: async (opts: any) => ({ notifications: F.notificationsFor(opts?.search), totalCount: F.notificationsFor(opts?.search).length }),
    getStatus: async () => ({ unread: 0, read: 0 }),
    notification$: () => ({ subscribe: () => ({ unsubscribe() {} }) }),
  },
  kubernetes: {
    proxy: async ({ clusterName, path }: { clusterName: string; path: string }) => {
      if (path.includes('/events')) {
        const m = path.match(/namespaces\/app-([a-z-]+?)-(dev|staging|prod)\//);
        const items = m ? eventsFor(m[1], m[2]) : [];
        return json({ items });
      }
      if (path.match(/^\/api\/v1\/namespaces\/[^/]+$/)) {
        const name = path.split('/').pop();
        return json({ apiVersion: 'v1', kind: 'Namespace', metadata: { name, labels: { 'hangar.io/app': name?.replace(/^app-|-(dev|staging|prod)$/g, ''), 'pod-security.kubernetes.io/enforce': 'restricted' } }, status: { phase: 'Active' } });
      }
      if (path.includes('clusterrolebindings')) return json({ items: [] });
      return json({ items: [] });
    },
    getClusters: async () => [{ name: 'dev' }, { name: 'prod' }],
  },
  kubernetesProxy: {
    getPodLogs: async ({ podName }: any) => ({
      text: [0, 1, 2, 3, 4, 5, 6, 7].map(i => `${new Date(Date.now() - (8 - i) * 4000).toISOString()} INFO  GET /api/flights 200 ${12 + i * 3}ms`).join('\n') + `\n${new Date().toISOString()} INFO  ${podName} ready`,
    }),
    getEventsByInvolvedObjectName: async () => [],
  },
};

function eventsFor(appName: string, env: string) {
  const app = F.appByName(appName);
  if (!app) return [];
  const ns = `app-${appName}-${env}`;
  const ev = (min: number, reason: string, message: string, kind = 'Rollout', type = 'Normal') => ({
    metadata: { name: `${appName}.${reason}.${min}`, namespace: ns },
    type, reason, message, count: 1,
    involvedObject: { kind, name: appName, namespace: ns },
    firstTimestamp: F.ago(min), lastTimestamp: F.ago(min),
  });
  if (app.canary?.env === env) {
    return [
      ev(6, 'RolloutPaused', 'Rollout is paused (CanaryPauseStep)'),
      ev(7, 'SetWeight', 'Set weight to 40'),
      ev(8, 'AnalysisRunRunning', `Background Analysis Run '${appName}-14' Status New: 'Running'`),
      ev(9, 'SetWeight', 'Set weight to 20'),
      ev(9, 'RolloutUpdated', `Rollout updated to revision 14`),
      ev(9, 'ScalingReplicaSet', 'Scaled up ReplicaSet to 2', 'Rollout'),
    ];
  }
  return [ev(app.versions[env].deployedMin, 'RolloutCompleted', 'Rollout completed update to revision 13')];
}
