// One RSS feed for the whole site: Architecture essays, Field notes and the Log, newest first.
// Built at build time from the same data the pages read, so the feed can't say something the site doesn't.
import type { APIRoute } from 'astro';
import { essays } from '../data/essays';
import { notes } from '../data/notes';
import { entries } from '../data/log';
import { u } from '../lib/url';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

// Noon UTC, so a date never slips to the day before in a reader west of Greenwich.
const rfc822 = (iso: string) => new Date(`${iso}T12:00:00Z`).toUTCString();

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://hangarplatform.dev');
  const abs = (href: string) => new URL(href, origin).href;
  type Item = { title: string; link: string; date: string; text: string; category: string; guid: string };
  const items: Item[] = [
    ...essays.map((e) => ({ title: e.title, link: abs(u(`architecture/${e.slug}/`)), date: e.date, text: e.dek, category: 'Architecture', guid: abs(u(`architecture/${e.slug}/`)) })),
    ...notes.map((n) => ({ title: n.title, link: abs(u(`notes/${n.slug}/`)), date: n.date, text: n.dek, category: 'Field notes', guid: abs(u(`notes/${n.slug}/`)) })),
    ...entries.map((l) => ({ title: l.title, link: abs(l.href ?? u('log/')), date: l.date, text: l.text, category: 'Log', guid: `${abs(u('log/'))}#${l.date}-${l.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Hangar · Platform engineering by James Fillman</title>
    <link>${esc(abs(u('')))}</link>
    <atom:link href="${esc(abs(u('rss.xml')))}" rel="self" type="application/rss+xml" />
    <description>Platform engineering, from my side of it: essays, field notes and what changed in Hangar.</description>
    <language>en</language>
    <lastBuildDate>${rfc822(items[0].date)}</lastBuildDate>
${items.map((i) => `    <item>
      <title>${esc(i.title)}</title>
      <link>${esc(i.link)}</link>
      <guid isPermaLink="false">${esc(i.guid)}</guid>
      <pubDate>${rfc822(i.date)}</pubDate>
      <category>${esc(i.category)}</category>
      <description>${esc(i.text)}</description>
    </item>`).join('\n')}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
