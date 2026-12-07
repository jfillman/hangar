"""The Talking to Hangar set: pictures for the essay "The platform you can talk to" (2026-12-06), about Autopilot's
AI gateway, the MCP server people reach from a chat client, and the parachute test."""
import pathlib, re
from libx import *
from e_s import zonex

MARKS = pathlib.Path(__file__).resolve().parent.parent.parent / 'brand/marks'


def mark(key, x, y, size):
    """A product dial mark from hangar/brand/marks, drawn inline (its colours are the brand's, the same in both themes)."""
    src = (MARKS / f'{key}-tile.svg').read_text()
    inner = re.sub(r'^<svg[^>]*>|</svg>\s*$', '', src.strip())
    return f'<svg x="{x:g}" y="{y:g}" width="{size}" height="{size}" viewBox="0 0 96 96" aria-hidden="true">{inner}</svg>'


def mnode(x, y, w, h, key, name, sub=None, kind='backend', tag=None):
    """A node that wears a product mark on its left, its name and subtitle left-aligned beside it."""
    fill, stroke, dash = KINDS[kind]
    d = f' stroke-dasharray="{dash}"' if dash else ''
    size = 32 if h >= 56 else 28
    tx = x + 12 + size + 10
    assert tx + len(name) * 6.7 <= x + w - 8, f'name too wide: {name}'
    if sub:
        assert tx + len(sub) * 5.0 <= x + w - 6, f'sub too wide: {sub}'
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{PAPER}"/>'
    s += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="1"{d}/>'
    s += mark(key, x + 12, y + (h - size) / 2, size)
    if tag:
        tw = up4(len(tag) * 5.6 + 8)
        s += (f'<rect x="{x+w-8-tw}" y="{y+6}" width="{tw}" height="12" rx="2" fill="transparent" stroke="{stroke}" stroke-opacity="0.5" stroke-width="0.8"/>'
              f'<text x="{x+w-8-tw/2}" y="{y+15}" fill="{stroke}" font-size="8" font-family="{MONO}" text-anchor="middle" letter-spacing="0.08em">{esc(tag.upper())}</text>')
    ny = y + h / 2 - 2 if sub else y + h / 2 + 4
    s += text(tx, ny, name, 12, 600, INK)
    if sub:
        s += text(tx, ny + 16, sub, 8, 400, MUTED, mono=True)
    return s


def t_chat_to_pr():
    b = []
    b += [zone(24, 100, 952, 100, 'you ask'), zonex(24, 232, 952, 100, 'the platform answers, through one gateway', 220),
          zone(24, 364, 952, 100, 'a person decides')]
    # row 1: Claude Code -> gateway <-> Clearance
    b.append(path([(320, 152), (356, 152)], 'link'))
    b.append(hlab(320, 356, 152, 'mcp'))
    b.append(path([(636, 140), (680, 140)], 'accent'))
    b.append(path([(680, 164), (636, 164)], 'accent'))
    # row 1 -> row 2
    b.append(path([(496, 180), (496, 220)], marker=False))
    b.append(path([(160, 220), (848, 220)], marker=False))
    for cx in (160, 496, 848):
        b.append(path([(cx, 220), (cx, 256)]))
    # GitHub -> person
    b.append(path([(848, 312), (848, 388)], 'link'))
    b.append(vlab(848, 312, 388, 'a pr', side='l'))
    b.append(path([(712, 412), (656, 412)], 'link'))
    b.append(path([(376, 412), (320, 412)]))
    b.append(node(48, 124, 272, 56, 'You, in Claude Code', 'signed in as yourself · people-dex', 'input'))
    b.append(mnode(356, 124, 280, 56, 'autopilot', 'Autopilot gateway', 'MCP · sessions · budgets', 'focal'))
    b.append(mnode(680, 124, 272, 56, 'clearance', 'Clearance core', 'decides · records · fails closed', 'security'))
    b.append(mnode(48, 256, 272, 56, 'airframe', 'Airframe', 'capabilities · plan · status'))
    b.append(mnode(356, 256, 280, 56, 'glidepath', 'Glidepath API', "checks the cicd.yaml change"))
    b.append(node(712, 256, 240, 56, 'GitHub', "opened as the agents' App", 'external'))
    b.append(mnode(712, 388, 240, 48, 'hangar', 'You review and merge', None, 'propose'))
    b.append(node(376, 388, 280, 48, 'Argo CD syncs the commit', 'the only thing that changes a cluster', 'backend'))
    b.append(mnode(48, 388, 272, 48, 'tower', 'parachute, running', 'seen in Tower', 'store'))
    b.append(callout(24, 516, 'The chat is new. The road it ends on is the one every change already takes.'))
    b.append(legend(548, [('input', 'You'), ('focal', 'The gateway'), ('security', 'The decision'),
                          ('propose', 'A person'), ('link', 'Your request, and its PR'), ('accent', 'Ask, then report')]))
    return dict(slug='chat-to-pull-request', eyebrow='Talking to Hangar · 01 of 05 · The path',
      title='From a chat message to a pull request',
      desc='You type a request into Claude Code, signed in as yourself through people-dex. It reaches the Autopilot gateway over MCP. The gateway holds the session and its budgets and asks the Clearance core about every call before it runs, then reports the outcome; the core decides, records, and fails closed. Allowed calls reach Airframe (capabilities, plan, status), the Glidepath API (which checks any cicd.yaml change) and GitHub, where changes arrive as pull requests opened by the agents\' GitHub App. A person reviews and merges each pull request, Argo CD syncs the merged commit, and the app runs, visible in Tower.',
      lede='Claude Code is the agent, and I am the person it acts for. Every tool call is decided and recorded before it runs, and every change it makes is a pull request I merge.',
      body=''.join(b), W=1000, H=580, y0=76,
      cards=[('One door', '', P('Six MCP operations: list the tools and agents, open a session, call a tool, finish a run, close the session. Everything else is a tool call inside a session.')),
             ('Asked first', 'accent', P('The gateway acts only on an allow from Clearance, and tells it what happened afterwards. If Clearance can\'t answer, the call is refused.')),
             ('Nothing merges itself', 'link', P('No tool merges, approves or pushes to an existing branch. The pull request is where the platform hands back to a person.'))])


def t_tiers():
    b = []
    rows = [
        ('T0', 'Read', 'airframe.capabilities · airframe.plan · glidepath.runs.list', 'Nothing changes', 'charged to the budget, recorded', 'backend'),
        ('T1', 'Change in a PR', 'airframe.apply · airframe.configure · repo.pr.open', 'A Ground change', 'one pull request, a person merges', 'focal'),
        ('T2', 'Propose a release', 'glidepath.promote · glidepath.rollback', 'A Flight change', 'a release run opens the PR', 'propose'),
        ('T3', 'Never offered', 'merge · approve · push · write to prod', 'Production, directly', 'names kept only as tripwires', 'optional'),
    ]
    b.append(zone(24, 100, 952, 384, 'what an agent may call, by tier'))
    for i, (t, name, ex, what, guard, kind) in enumerate(rows):
        y = 124 + i * 88
        b.append(node(48, y, 200, 64, name, what, kind, tag=t))
        b.append(path([(248, y + 32), (280, y + 32)], marker=False))
        b.append(node(280, y, 400, 64, 'Examples', ex, 'store' if kind != 'optional' else 'optional'))
        b.append(path([(680, y + 32), (712, y + 32)], 'accent' if kind == 'focal' else 'muted'))
        b.append(node(712, y, 240, 64, 'What holds it', guard, 'security' if t != 'T0' else 'external'))
    b.append(callout(24, 532, 'An agent definition names its ceiling. A child run can only narrow what its parent had.'))
    b.append(legend(564, [('backend', 'Read'), ('focal', 'Pull request'), ('propose', 'Proposal'),
                          ('optional', 'Not offered'), ('security', 'The guard')]))
    return dict(slug='tool-tiers', eyebrow='Talking to Hangar · 02 of 05 · Tiers',
      title='Four tiers of tools',
      desc='Every tool the gateway offers has a tier. T0 reads change nothing, such as airframe.capabilities, airframe.plan and glidepath.runs.list; they are charged to the session budget and recorded. T1 tools change a Ground environment only by opening one pull request a person merges, such as airframe.apply, airframe.configure and repo.pr.open. T2 tools propose a Flight release, glidepath.promote and glidepath.rollback, which start the app\'s release run; the run opens the gitops pull request and a person merges it. T3 is never offered: merging, approving, pushing, or writing to production directly. Those names exist only as tripwires.',
      lede='The tier says how far a tool can reach. The parachute agent\'s ceiling is T1, so the most it can ever do is open a pull request.',
      body=''.join(b), W=1000, H=596, y0=76,
      cards=[('A ceiling per agent', '', P('Each agent definition names its highest tier, the tools it may call, the apps and repos in scope, and its budgets: time, tool calls, GitHub calls, open PRs and model tokens.')),
             ('Flight is a person\'s', 'accent', P('An agent may propose a production change, but only as a pull request a person must merge. A bot merging one turns the check red.')),
             ('Tripwires, not just gaps', 'link', P('T3 names are registered so that asking for one is a recorded refusal, not a silent miss.'))])


def t_parachute():
    b = []
    b += [zone(24, 100, 952, 120, 'what one sentence becomes'), zonex(24, 252, 952, 96, 'then, for each step', 160),
          zone(24, 380, 952, 72, 'and every time')]
    steps = [('Tenants PR', 'the app, its Flight envs', 'agent opens'), ('Repos appear', 'the platform creates them', 'platform'),
             ('App repo PR', 'Ground envs, cicd.yaml', 'agent opens'), ('Flight half', 'prod cicd.yaml, gitops', 'agent proposes'),
             ('Verify', 'status · describe · verify', 'agent reads')]
    for i in range(4):
        x = 48 + i * 184
        b.append(path([(x + 168, 172), (x + 184, 172)]))
    who = [('You merge', 'then it continues', 'propose'), ('Onboarding', 'scaffolds, resyncs', 'external'),
           ('You merge', 'checked by Glidepath', 'propose'), ('Only you merge', 'a bot merge fails', 'security'),
           ('Running', 'dev, test, then up', 'store')]
    for i in range(5):
        cx = 48 + i * 184 + 84
        b.append(path([(cx, 200), (cx, 276)], 'link' if who[i][2] in ('propose', 'security') else 'muted'))
    for i, (n, s, t) in enumerate(steps):
        b.append(node(48 + i * 184, 132, 168, 68, n, s, 'focal' if t.startswith('agent o') or t == 'agent proposes' else 'backend', tag=t))
    for i, (n, s, k) in enumerate(who):
        b.append(node(48 + i * 184, 276, 168, 56, n, s, k))
    b.append(node(48, 400, 432, 36, 'Resumes from GitHub, never from memory', None, 'store'))
    b.append(node(520, 400, 432, 36, 'One pull request per call, each one receipted', None, 'store'))
    b.append(callout(24, 500, 'Run it twice and nothing opens twice: the branches are fixed by the plan.'))
    b.append(legend(532, [('focal', 'The agent opens a PR'), ('backend', 'No PR'), ('propose', 'You merge'),
                          ('security', 'Only a person'), ('link', 'Waits for you')]))
    return dict(slug='parachute-step-by-step', eyebrow='Talking to Hangar · 03 of 05 · The parachute',
      title='The parachute, step by step',
      desc='airframe.apply turns the parachute AppSpec into the plan\'s steps and opens them one at a time. First the tenants pull request: the app and its Flight environments; a person merges it. Then the platform creates the app and gitops repos and onboarding scaffolds them; the agent opens nothing. Then the app repo pull request: the Ground environments and the Ground half of cicd.yaml, checked by Glidepath; a person merges. Then the Flight half, the production cicd.yaml fields and the gitops values, proposed as pull requests only a person may merge; if a bot merges one, the check fails. Last, the agent reads status, describe and verify. Every call opens at most one pull request with a receipt, and a run resumes from what GitHub shows, never from memory, so running it twice opens nothing twice.',
      lede='One sentence becomes a plan, and the plan becomes pull requests, one at a time, each waiting for a person.',
      body=''.join(b), W=1000, H=564, y0=76,
      cards=[('The intent is an AppSpec', '', P('The agent writes one small file that says what the sentence asked for. apply re-plans it itself, so the agent never chooses a file, a path or a repo.')),
             ('A person at every step', 'accent', P('The agent has no merge, approve or push tool. Its limits: 60 minutes, 80 tool calls and at most six open pull requests.')),
             ('Safe to run again', 'link', P('Each step has a fixed branch name. A killed run, started again, finds its own pull requests and carries on.'))])


def t_before_after():
    b = []
    b += [zone(24, 100, 464, 440, 'november 12 · six runs'), zone(512, 100, 464, 440, 'what changed', right=True)]
    pairs = [
        ('14 to 16 plan calls', 'guessing the spec', 'The platform describes its spec', 'one capabilities call, at most 3 plans'),
        ('Three runs, three specs', 'one dropped the canary', 'Ask, never drop', 'stop and ask a person'),
        ('"backend error"', 'twice, with no reason', 'Errors that say why', "GitHub's and the broker's words"),
        ('APPLY-EXISTS', 'on a file onboarding made', 'Merge into scaffolds', 'refuse only a real conflict'),
        ('Prod left to me', 'written by hand', 'Flight half proposed', 'a PR only a person merges'),
        ('Needed my help', 'to finish at all', 'One run, start to finish', 'waits for each merge'),
    ]
    for i, (a, asub, z, zsub) in enumerate(pairs):
        y = 124 + i * 68
        b.append(node(48, y, 416, 52, a, asub, 'optional'))
        b.append(path([(464, y + 26), (536, y + 26)], 'accent'))
        b.append(node(536, y, 416, 52, z, zsub, 'focal' if i < 5 else 'propose'))
    b.append(callout(24, 588, 'Tokens were never the problem. Predictability was.'))
    b.append(legend(620, [('optional', 'What went wrong'), ('focal', 'The fix'), ('propose', 'The result'), ('accent', 'Fixed by')]))
    return dict(slug='parachute-before-after', eyebrow='Talking to Hangar · 04 of 05 · The test',
      title='The parachute test, before and after',
      desc='On November 12 the parachute agent was run six times with the same request, and the app came up only with manual help. Each run spent 14 to 16 airframe.plan calls guessing the AppSpec; now airframe.capabilities describes the AppSpec with a worked example, and an agent calls it once and plans at most three times. Three runs produced three different specs, and one silently dropped the env vars and canary; now the agent stops and asks a person when the spec cannot say what was asked. airframe.apply failed twice with a bare backend error; now GitHub\'s and the broker\'s own messages reach the agent. It refused once with APPLY-EXISTS on a file onboarding creates; now it merges into scaffolded files and refuses only a real conflict. The production half was left for a person to write; now it is proposed as pull requests only a person may merge. Together: one run carries the whole provisioning, waiting for each merge.',
      lede='The first real test failed in useful ways. Each failure became a change to the platform, not a longer prompt.',
      body=''.join(b), W=1000, H=652, y0=76,
      cards=[('About 50k tokens a run', '', P('Cost was fine from the start. What failed was that six identical requests didn\'t give six identical answers.')),
             ('Fixed in the platform', 'accent', P('Most fixes went into the tools and their answers, so every agent gets them, not just the one I was testing.')),
             ('Then it passed', 'link', P('Run from Claude Code through the MCP server: the pull requests opened, I merged them, and I wasn\'t asked a single question.'))])


def t_where():
    b = []
    b += [zone(24, 100, 304, 340, 'hub cluster'), zone(348, 100, 304, 340, 'portal cluster', center=True),
          zone(672, 100, 304, 340, 'workloads cluster', right=True)]
    b.append(path([(304, 150), (316, 150), (316, 468)], 'link'))
    b.append(vlab(316, 380, 440, 'pull requests', LINK, side='r'))
    b.append(path([(824, 468), (824, 256)], 'open', dashed=True))
    b.append(vlab(824, 330, 400, 'merged commits', side='r'))
    b.append(path([(824, 200), (824, 180)]))
    hub = [('autopilot', 'Autopilot gateway', 'MCP · model proxy', 'focal'), ('clearance', 'Clearance core', 'decisions · the record', 'security'),
           ('glidepath', 'Glidepath', 'builds · API · releases', 'backend'), ('airframe', 'Crossplane + Airframe', 'XRs · agent runs', 'backend')]
    for i, (k, n, s, kind) in enumerate(hub):
        b.append(mnode(48, 124 + i * 66, 256, 52, k, n, s, kind))
    b.append(node(48, 388, 256, 40, 'Dev and test', "every app's Ground envs", 'store'))
    b.append(mnode(372, 124, 256, 56, 'tower', 'Backstage + Tower', 'runs · questions · freeze', 'backend'))
    b.append(node(372, 200, 256, 56, 'Reads, never writes', "through the gateway's read API", 'external'))
    b.append(node(696, 124, 256, 56, 'Staging and prod', "every app's Flight envs", 'store'))
    b.append(node(696, 200, 256, 56, 'Argo CD', 'pulls from the gitops repos', 'backend'))
    b.append(node(48, 468, 904, 40, 'GitHub', 'app repos · gitops repos · a person merges here', 'external'))
    b.append(callout(24, 556, 'Agents and their decisions live on the hub. Production only ever sees a merged commit.'))
    b.append(legend(588, [('focal', 'The gateway'), ('security', 'The decision'), ('store', 'Where apps run'),
                          ('external', 'Outside'), ('link', 'Pull requests'), ('open-dash', 'Git, pulled')]))
    return dict(slug='where-it-runs', eyebrow='Talking to Hangar · 05 of 05 · Where',
      title='Where it runs now',
      desc='Hangar now runs on three managed Kubernetes clusters. The hub cluster holds the Autopilot gateway with its MCP server and model proxy, the Clearance core that decides and records every call, Glidepath with its API, and Crossplane with Airframe, where agent runs are XRs; it also runs every app\'s Ground environments, dev and test. The portal cluster runs Backstage and Tower, which read the gateway\'s read API for runs and questions but never write through it. The workloads cluster runs Argo CD and every app\'s Flight environments, staging and prod. Agents reach GitHub only as pull requests, and merged commits are the only thing the workloads cluster pulls.',
      lede='The platform moved from a home lab to three managed clusters in late November. Autopilot moved with it, and kept its one rule about production.',
      body=''.join(b), W=1000, H=624, y0=76,
      cards=[('The hub', '', P('Everything that decides lives together: the gateway, Clearance, Glidepath and Crossplane. An agent run is created there, in its own namespace, as an XR.')),
             ('The portal', 'accent', P('Tower shows each run, answers an agent\'s question, freezes a session or holds an agent\'s triggers.')),
             ('The workloads', 'link', P('Nothing on this cluster takes a call from an agent. It syncs merged commits, as it always has.'))])
