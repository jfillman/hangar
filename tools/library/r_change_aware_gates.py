"""Change-aware release gates (plan approved Nov 24, 2026; built in Glidepath Nov 23 to 28, 2026).
Source: hangar specs/plans/change-aware-release-gates.md. Package statuses come from Glidepath's merged commits,
checked Dec 10, 2026; the plan's own status lines were not updated as the packages merged."""
from report import Page, chip, esc
import lib

P = Page(
    'change-aware-gates', 'Spec', 'Glidepath · Release gates · Change-aware',
    'Release gates that read the change, not the branch name',
    'Every Glidepath release gate now runs on every pull request to a GitOps repo, decides from that pull request\'s own diff what kind of change it is judging, and says it ran, ran as advisory, or does not apply. A gate that does not apply is never shown as a pass.',
    '2026-11-24',
    meta=[('Status', 'approved November 24, 2026 · 9 of 10 packages built by November 28'),
          ('Repos', 'glidepath (glidepath-api, the catalog, the onboarding templates)')],
    lede=('A one-line change, staging replicas from one to two, went to a GitOps repo on a branch whose name '
          'happened to start with <code>release-</code>. Seven gates failed. Not because the change was wrong, but '
          'because they went looking for a new image and a signed app commit that a config change was never going to '
          'have. And the same change on any other branch would have run almost none of them. The branch name was '
          'deciding which gates judged a change. This plan made the change decide.'))

# Figure: diff -> classifier -> kind -> matrix -> outcome.
W, H = 760, 250
def box(x, y, w, h, title, sub, fill=lib.PAPER, stroke=lib.INK):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="1.2"/>'
    s += lib.text(x + w / 2, y + 24, title, 13, 600, anchor='middle')
    if sub:
        s += lib.text(x + w / 2, y + 42, sub, 10, 400, lib.MUTED, anchor='middle', mono=True)
    return s
def arrow(x1, y1, x2, y2):
    return f'<path d="M{x1},{y1} L{x2},{y2}" stroke="{lib.MUTED}" stroke-width="1.3" fill="none" marker-end="url(#arrow)"/>'
c = box(20, 30, 130, 60, 'The PR\'s diff', 'every deployable file')
c += arrow(150, 60, 188, 60)
c += box(190, 30, 150, 60, 'Classifier', 'glidepath-api, once')
c += arrow(340, 60, 378, 60)
kinds = [('image-release', lib.ACC), ('rollback', lib.LINK), ('config', lib.LINK), ('no-op', lib.SOFT)]
for i, (k, col) in enumerate(kinds):
    y = 18 + i * 22
    c += f'<rect x="380" y="{y}" width="110" height="18" rx="9" fill="none" stroke="{col}" stroke-width="1.2"/>'
    c += lib.text(435, y + 13, k, 10, 500, col, anchor='middle', mono=True)
c += arrow(490, 60, 528, 60)
c += box(530, 30, 110, 60, 'Matrix', 'gate × kind')
c += arrow(640, 60, 668, 60)
for i, (o, col) in enumerate([('run', lib.ACC), ('advisory', lib.LINK), ('n/a', lib.SOFT)]):
    y = 28 + i * 22
    c += f'<rect x="670" y="{y}" width="72" height="18" rx="3" fill="{col}" opacity="0.9"/>'
    c += lib.text(706, y + 13, o, 10, 600, '#ffffff', anchor='middle', mono=True)
c += lib.text(20, 140, 'Computed once per head commit and stored write-once, so every gate and every reader sees the same answer.', 11, 400, lib.MUTED)
c += lib.text(20, 162, 'A PR that mixes an image change with a config change is an image release: the highest kind wins.', 11, 400, lib.MUTED)
c += lib.text(20, 184, 'If the API can\'t answer, a gate falls back to image-release and runs everything. It fails closed.', 11, 400, lib.MUTED)
c += lib.text(20, 206, 'The ledger checks an n/a against its own stored classification, so a run can\'t claim n/a for a gate that applies.', 11, 400, lib.MUTED)
fig = P.fig(c, W, H, 'How a gate decides whether it applies',
            'The pull request diff goes to a classifier in glidepath-api, which names one of four kinds: image-release, rollback, config or no-op. A matrix of gate by kind turns that into run, advisory or not applicable.',
            'One classification per head commit, one table of rules, three possible answers.')

RUN, ADV, NA = chip('run', 'ok'), chip('advisory', 'info'), chip('n/a', 'warn')
def cell(v):
    return {'run': RUN, 'advisory': ADV, 'n/a': NA}.get(v, esc(v))
MATRIX = [
    ('sast', 'content', 'run', 'advisory', 'n/a', 'n/a'),
    ('image-scan', 'content', 'run', 'advisory', 'n/a', 'n/a'),
    ('sbom', 'content', 'run', 'advisory', 'n/a', 'n/a'),
    ('api-compat, qa', 'content', 'run (advisory)', 'advisory', 'n/a', 'n/a'),
    ('provenance', 'integrity', 'run', 'run', 'run (config variant)', 'n/a'),
    ('values', 'integrity', 'run', 'run', 'run if a values file changed', 'n/a'),
    ('policy-validation', 'integrity', 'run', 'run', 'run', 'n/a'),
    ('agent-gates', 'integrity', 'run', 'run', 'run', 'run'),
    ('clearance-gate', 'process', 'run', 'run', 'run', 'n/a'),
    ('itsm', 'process', 'run', 'run', 'run for a protected environment', 'n/a'),
    ('image-promotion', 'integrity', 'run', 'as before', 'n/a', 'n/a'),
]
mrows = ''.join(f'<tr><td><code>{esc(g)}</code></td><td>{esc(k)}</td>' + ''.join(f'<td>{cell(v)}</td>' for v in vs) + '</tr>'
                for g, k, *vs in MATRIX)

PKGS = [
    ('CG-1', 'Classifier and its store in glidepath-api', 'One classification per pull request head: computed from the diff, stored write-once, served to every gate and reader.', True),
    ('CG-2', 'Registry kinds, the matrix and its locks', 'The gate × kind matrix as data, rendered from the gate registry, with locks enforced when the chart renders.', True),
    ('CG-3', 'Gate Pipelines: classify, then run, advise or n/a', 'Each gate reads the classification first and does only what the matrix says.', True),
    ('CG-4', 'Ledger, fan-in and readers show n/a', 'Everything that reads a gate result shows n/a as n/a, never as a pass.', True),
    ('CG-5', 'Provenance for a config change', 'A config change has no app commit to verify, so provenance judges the config change\'s own GitOps pull request instead.', True),
    ('CG-6', 'Change management for a config change', 'A config change to a protected environment needs a change request. Anywhere else it is n/a.', True),
    ('CG-7', 'Propose a config change from the API and Tower', 'A reviewed path for a config change that starts in glidepath-api or Tower rather than a hand edit.', False),
    ('CG-8', 'Triggers and rollout', 'Every gate fires on every pull request to main, whatever the branch is called.', True),
    ('CG-9', 'Tests', 'Fixtures for every kind, and the readers\' n/a cases.', True),
    ('CG-10', 'Resync through a pull request, not a push to main', 'A follow-on: the onboarding resync opens a pull request like every other change.', True),
]
prow = ''.join(f'<div class="row"><h3>{pid} · {esc(t)}</h3>{chip("Built", "ok") if done else chip("Not built yet", "warn")}<p>{esc(why)}</p></div>'
               for pid, t, why, done in PKGS)

P.add(f"""
<div class="verdict ok">
  <span class="stamp">Built · November 23 to 28, 2026</span>
  <h2>A gate either judged the change, or it says it didn't</h2>
  <p>Every gate now runs on every pull request to a GitOps repo's main branch. It reads the classification of that
  pull request's head commit and reports one of three things: it ran, it ran as advisory, or it does not apply to this
  kind of change. A config-only change can merge under a ruleset that requires every gate, and an image release loses
  nothing: no gate may be n/a for an image release, and the chart refuses to render one that is.</p>
</div>

<section>
  <h2>The problem, in one pull request</h2>
  <div class="tbl"><table>
    <thead><tr><th>Checks</th><th>Result</th><th>Why</th></tr></thead>
    <tbody>
      <tr><td>values, policy-validation</td><td>{chip('passed', 'ok')}</td><td>They judge the rendered manifests, which is what changed.</td></tr>
      <tr><td>clearance-gate</td><td>{chip('passed', 'ok')}</td><td>Held for an owner who was not the author, then cleared. Correct.</td></tr>
      <tr><td>sast, sbom, image-scan, api-compat, qa</td><td>{chip('failed', 'bad')}</td><td>Each went looking for a new image in the changed file and found none.</td></tr>
      <tr><td>provenance</td><td>{chip('failed', 'bad')}</td><td>No commit named the app commit it came from, because there wasn't one.</td></tr>
      <tr><td>itsm</td><td>{chip('failed', 'bad')}</td><td>No release record, so no change request to find.</td></tr>
    </tbody>
  </table></div>
  <p class="note">Two of the failures were advisory gates, which should never go red. And on a branch with any other
  name, most of these gates would not have run at all, which on an enforced ruleset blocks the merge forever: a required
  check that never reports never passes.</p>
</section>

<section>
  <h2>How it works</h2>
  {fig}
</section>

<section>
  <h2>The matrix</h2>
  <p class="note">Content gates judge the image, so they don't apply when the image hasn't changed. Integrity gates
  judge what is being deployed and who wrote it, so most of them always run. Process gates follow the change's risk.
  A rollback to one of an app's last five healthy releases runs the content gates as advisory.</p>
  <div class="tbl"><table>
    <thead><tr><th>Gate</th><th>Class</th><th>image-release</th><th>rollback</th><th>config</th><th>no-op</th></tr></thead>
    <tbody>{mrows}</tbody>
  </table></div>
</section>

<section>
  <h2>What n/a looks like</h2>
  <div class="prose"><p>The check on GitHub stays green, because Pipelines-as-Code owns its title, but the only task in
  it is named <code>not-applicable</code>. One shared "Change classification" comment on the pull request names the kind
  and the reason once and lists every gate that didn't apply. The ledger records <code>n/a</code> beside
  <code>success</code> and <code>failure</code>, and every reader (promote, the bypass-merge detector, the release
  log) shows n/a as n/a. Counting it as a pass would be the quiet lie this whole design exists to avoid.</p></div>
</section>

<section>
  <h2>The packages</h2>
  <p class="note">From the plan's work packages, checked against Glidepath's merged commits on December 10, 2026.</p>
  <div class="track">{prow}</div>
</section>
""")
