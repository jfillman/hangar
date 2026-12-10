"""Hangar Hardening (approved Dec 8, 2026): the security and operations gaps left after the Clearance and
Autopilot build. Package statuses are read from the spec itself (hangar specs/hangar-hardening/spec.md) each
time the Library is built, so a rebuild tracks the spec's own status lines."""
import os
import re
from report import Page, chip, esc
import lib

SPEC = os.path.join(os.path.dirname(__file__), '..', '..', 'specs', 'hangar-hardening', 'spec.md')
src = open(SPEC).read()

# "### SEC-1 · Title" followed by "<!-- pkg status=done wave=H1 -->". Superseded packages are left out.
PKGS = []
for m in re.finditer(r'^### ([A-Z]+-\d+[a-z]?) · (.+)\n<!-- pkg status=([a-z-]+)(?: wave=(H\d))?', src, re.M):
    pid, title, status, wave = m.groups()
    if status == 'superseded':
        continue
    title = re.sub(r'`([^`]+)`', r'\1', title).replace(' on the lab clusters', '')
    PKGS.append((pid, title, status, wave or ''))

COUNTS = {s: sum(1 for p in PKGS if p[2] == s) for s in ('done', 'in-progress', 'not-started')}
TONE = {'done': 'ok', 'in-progress': 'warn', 'not-started': 'info'}
LABEL = {'done': 'Done', 'in-progress': 'In progress', 'not-started': 'Not started'}

# What each package fixes, in a line, from the spec's gap analysis.
WHY = {
    'SEC-1': 'The break-glass admission policy checked every ephemeral container on a pod, not just the one being added, so an old debug container could block a new one.',
    'SEC-2': 'The gateway fetches the people sign-in keys over plain http. The https listener is built; this turns it on.',
    'SEC-3': 'Gate tokens reach Clearance over plain http. The TLS listener is in Clearance\'s published chart; this turns it on, then makes https the default.',
    'SEC-4': 'Airframe Dex\'s gRPC admin API takes any caller in its namespace. It will require a client certificate.',
    'SEC-5a': 'The shared catalog stops writing ConfigMaps as the pipeline identity, so that identity can lose the right.',
    'SEC-5b': 'Then the pipeline identity\'s Role drops to reading ConfigMaps only.',
    'SEC-6': 'Most gitops repositories had no ruleset. Every one gets the guardrail ruleset that requires the gates.',
    'SEC-7': 'Callers from another cluster reach Clearance through the gateway on plain http. The gateway will re-encrypt to the TLS port.',
    'SEC-8': 'Changing Clearance\'s URL would refuse wait Jobs already in flight. They accept the old URL for one release.',
    'OPS-1': 'The bootstrap repo credential was never retired and shadowed the GitHub App credential when it expired. Apron now retires it and refuses duplicates.',
    'OPS-2': 'A release approval that expires applies nothing, correctly, and tells nobody. It will raise an alert that names the app and the change.',
    'OPS-3': 'The Tekton webhook was a single pod with no disruption budget, so builds failed while it restarted.',
    'OPS-4': 'A fresh cluster came up with the catalog OutOfSync and the broker missing its deadline.',
    'OPS-5': 'Promote now retries a transient failure from the token broker instead of failing the release.',
    'CON-1': 'Airframe\'s validator rules were missing from its contract, so consumers kept hand copies. The contract now carries them.',
    'CON-2': 'Autopilot reads those rules from the contract instead of its own copy.',
    'VER-1': 'Glidepath trust and chaining fixes that were merged but never seen on a live release, observed or reopened.',
    'VER-2': 'The same for the Tower, Autopilot and Airframe fixes.',
}

SERIES = [('SEC', 'Security', 'Policy fixes, and TLS on in-cluster links that carry credentials'),
          ('OPS', 'Operations', 'Failures that were silent, or that stalled a cluster'),
          ('CON', 'Contracts', 'Rules that consumers copied because no published contract carried them'),
          ('VER', 'Verification', 'Merged work that has never been shown working live')]

P = Page(
    'hangar-hardening', 'Spec', 'Hangar · Hardening · After the Clearance and Autopilot build',
    'Hardening Hangar after the big build',
    'The security gaps and operational blind spots left after the Clearance and Autopilot build, as eighteen small work packages: policy fixes, TLS that was built but switched off, failures that were silent, and merged work that was never seen working live.',
    '2026-12-08',
    meta=[('Status', f'approved December 8, 2026 · {COUNTS["done"]} of {len(PKGS)} packages done'),
          ('Repos', 'apron, airframe, glidepath, autopilot and the gitops repositories')],
    lede=('A month of building Clearance and Autopilot into Hangar left a list behind it: forty-five items on the '
          'board, each checked against main before anything was written. Most of them turned out to be small. A '
          'listener that was built and never switched on. A credential nobody retired. A fix that merged and was '
          'never watched working. This spec is the list, turned into one card per pull request.'))

# Figure: one bar per series, a segment per status.
W, H = 760, 40 + 46 * len(SERIES) + 50
COL = {'done': lib.ACC, 'in-progress': lib.LINK, 'not-started': lib.SOFT}
body, y = '', 30
unit = 62
for code, name, _ in SERIES:
    pk = [p for p in PKGS if p[0].startswith(code + '-')]
    body += lib.text(24, y + 18, name, 13, 600)
    body += lib.text(24, y + 33, f'{len(pk)} packages', 10, 400, lib.MUTED, mono=True)
    x = 170
    for p in sorted(pk, key=lambda p: ('done', 'in-progress', 'not-started').index(p[2])):
        c = COL[p[2]]
        body += f'<rect x="{x}" y="{y + 4}" width="{unit - 6}" height="28" rx="4" fill="{c}" opacity="{1 if p[2] == "done" else 0.85 if p[2] == "in-progress" else 0.35}"/>'
        body += lib.text(x + (unit - 6) / 2, y + 22, p[0], 9, 600, '#ffffff' if p[2] != 'not-started' else lib.INK, anchor='middle', mono=True)
        x += unit
    y += 46
lx = 170
for s in ('done', 'in-progress', 'not-started'):
    body += f'<rect x="{lx}" y="{y + 10}" width="12" height="12" rx="2" fill="{COL[s]}" opacity="{1 if s == "done" else 0.85 if s == "in-progress" else 0.35}"/>'
    body += lib.text(lx + 18, y + 20, f'{LABEL[s]} ({COUNTS[s]})', 11, 400, lib.MUTED)
    lx += 150
fig = P.fig(body, W, H, 'Hardening packages by series and status',
            ', '.join(f'{p[0]} {LABEL[p[2]].lower()}' for p in PKGS),
            'Each box is one package, and one pull request. Read from the spec\'s own status lines when this page was built.')

rows = ''
for code, name, blurb in SERIES:
    rows += f'<h3>{name} <span class="eyebrow">· {esc(blurb)}</span></h3><div class="track">'
    for pid, title, status, wave in PKGS:
        if not pid.startswith(code + '-'):
            continue
        rows += (f'<div class="row"><h3>{pid} · {esc(title)}</h3>{chip(LABEL[status], TONE[status])}'
                 f'<p>{esc(WHY.get(pid, ""))}{f" <b>Wave</b> {wave}." if wave else ""}</p></div>')
    rows += '</div>'

P.add(f"""
<div class="verdict info">
  <span class="stamp">Approved · under way</span>
  <h2>Mostly small work, and the most honest kind</h2>
  <p>Only one package needs new design (a client certificate on Dex's admin API). The rest switch on what is
  already built, close a hole a policy left open, make a silent failure loud, or go and look at a fix that merged
  weeks ago and has never been seen working. That last series is the one I like best: merged is not the same as done.</p>
</div>

<section>
  <h2>Where it stands</h2>
  {fig}
</section>

<section>
  <h2>The packages</h2>
  <p class="note">Each card in the spec names its repositories, what it depends on, what to build, when it is done,
  how it rolls out and the evidence it leaves. Waves H1 to H3 order the work: H1 first.</p>
  {rows}
</section>

<section>
  <h2>How the work is run</h2>
  <div class="prose"><p>I approve the spec and every change to a gitops repository or a public contract. An
  architect session owns the spec and answers questions it doesn't. A manager session turns cards into tasks and
  keeps each status line true. A worker takes one card, opens one pull request, and is given its card and the
  cross-cutting rules, nothing else. Everything is tracked on a board the spec links to.</p></div>
</section>
""")
