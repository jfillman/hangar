import { answer } from './fixtures';

// Backstage's fetch API for the demo: /api/clearance/<path> (the clearance backend's delegate proxy, which both plugins
// read through) is answered by the fixtures; anything else is a 404 with a console warning, so a new read shows up.
export const fetchApi = {
  async fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    const m = /^\/api\/clearance(\/.*)$/.exec(url.pathname);
    if (!m) {
      console.warn('[demo] unmocked', url.pathname);
      return new Response(JSON.stringify({ error: 'not in the demo' }), { status: 404 });
    }
    const query: Record<string, string> = {};
    url.searchParams.forEach((v, k) => { query[k] = v; });
    const method = (init?.method ?? 'GET').toUpperCase() as 'GET' | 'POST' | 'DELETE';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const out = await answer({ method, path: m[1], query, body } as any);
    if (out === undefined) {
      console.warn('[demo] unmocked', method, m[1], url.search);
      return new Response(JSON.stringify({ error: `no ${m[1]}` }), { status: 404 });
    }
    if (out && typeof out === 'object' && typeof (out as any).refuse === 'number') return new Response(JSON.stringify((out as any).body ?? {}), { status: (out as any).refuse });
    if (typeof out === 'string') return new Response(out, { status: 200, headers: { 'Content-Type': 'application/json' } });
    return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
  },
};
