"""The Crew set: pictures for the essay "A crew, not a copilot" (2026-12-10), about how Hangar is built by AI sessions
in fixed seats (owner, architects, managers, workers), from approved specs, tracked on the Strip Board."""
from libx import *
from e_s import zonex
from e_t import mnode


def u_seats():
    b = []
    b += [zone(24, 100, 952, 88, 'the owner'), zonex(24, 220, 952, 88, 'architects · one per product boundary', 284),
          zone(24, 340, 952, 88, 'managers · one per program'), zonex(24, 460, 952, 88, 'workers and reviewers · one card, one pull request', 452)]
    # owner -> architects
    b.append(path([(500, 172), (500, 204)], marker=False))
    b.append(path([(248, 204), (752, 204)], marker=False))
    for cx in (248, 752):
        b.append(path([(cx, 204), (cx, 236)]))
    # architects talk to each other on the board
    b.append(path([(448, 252), (552, 252)], 'link'))
    b.append(path([(552, 276), (448, 276)], 'link'))
    b.append(hlab(448, 552, 252, 'm strips', LINK))
    # architects -> managers
    for cx in (248, 752):
        b.append(path([(cx, 292), (cx, 356)], 'accent'))
    b.append(vlab(248, 300, 348, 'spec · waves', side='r'))
    b.append(vlab(752, 300, 348, 'wave approvals', side='r'))
    # managers -> workers
    b.append(path([(248, 412), (248, 444)], marker=False))
    b.append(path([(752, 412), (752, 444)], marker=False))
    b.append(path([(148, 444), (752, 444)], marker=False))
    for cx in (148, 376):
        b.append(path([(cx, 444), (cx, 476)]))
    b.append(node(48, 116, 240, 56, 'Approves', 'specs · gitops PRs · prod', 'store'))
    b.append(mnode(320, 116, 360, 56, 'hangar', 'The owner: me', 'answers asks · does the Y strips', 'propose'))
    b.append(node(712, 116, 240, 56, 'Chooses', 'between options I can see', 'store'))
    b.append(mnode(48, 236, 400, 56, 'hangar', 'Hangar architect', 'owns the Hangar specs · needs-architect', 'focal'))
    b.append(mnode(552, 236, 400, 56, 'clearance', 'Clearance architect', 'owns Clearance · its API is the boundary', 'focal'))
    b.append(mnode(48, 356, 400, 56, 'glidepath', 'Build manager', 'Clearance · Autopilot · Glidepath', 'backend'))
    b.append(mnode(552, 356, 400, 56, 'apron', 'Hardening manager', 'SEC · OPS · CON · VER', 'backend'))
    b.append(node(48, 476, 200, 56, 'Sonnet worker', 'builds one card', 'backend'))
    b.append(node(276, 476, 200, 56, 'Haiku worker', 'research · never edits', 'backend'))
    b.append(node(504, 476, 200, 56, 'CodeRabbit', 'reviews every PR', 'external'))
    b.append(node(732, 476, 220, 56, 'CI', 'green before it is ready', 'external'))
    b.append(callout(24, 600, 'Each seat reads only what its job needs, and hands back less than it read.'))
    b.append(legend(632, [('propose', 'A person'), ('focal', 'Owns a spec'), ('backend', 'Runs the work'),
                          ('external', 'Checks the work'), ('accent', 'The plan'), ('link', 'Messages')]))
    return dict(slug='crew-seats', eyebrow='A crew · 01 of 05 · The seats',
      title='Four seats, and who sits in them',
      desc='Hangar is built by AI sessions in fixed seats. The owner, James, approves every spec, every change to a gitops repository and anything in production, answers the asks on the Strip Board, does the steps only he can do, and chooses between options he can see. Two architects sit below him, one per product boundary: the Hangar architect owns the Hangar specs and answers needs-architect issues; the Clearance architect owns Clearance, which Hangar reaches only through its published API. They talk to each other with message strips. Each architect hands a spec and its waves to a manager, one per program: the build manager for Clearance, Autopilot and Glidepath, and the hardening manager for the security, operations, contracts and verification series. Managers start workers, one card and one pull request each: Sonnet for building, Haiku for read-only research. CodeRabbit reviews every pull request and CI must be green before it is called ready.',
      lede='Nobody in this picture is a copilot. Each seat has one job, reads what that job needs, and hands back less than it read.',
      body=''.join(b), W=1000, H=648, y0=76,
      cards=[('Architects own the plan', '', P('An architect writes and revises the spec, answers questions the spec does not, and is the only seat that changes what a card says it must build.')),
             ('Managers keep the board', 'accent', P('A manager turns cards into work strips, starts workers, runs the release chain, and keeps every package line true.')),
             ('Workers get a card', 'link', P('A worker is given its card and the cross-cutting rules, and nothing else. It is not told to read the whole spec.'))])


def u_spec():
    b = []
    b += [zone(24, 100, 952, 80, 'one approved spec'), zone(24, 212, 952, 96, 'series'),
          zone(24, 340, 464, 344, 'a card: same fields, same order'), zone(512, 340, 464, 344, 'waves, each with a gate', right=True)]
    b.append(node(48, 120, 904, 44, 'Hangar Hardening Build Specification', 'Status: approved by James, Dec 8, 2026', 'focal'))
    series = [('SEC', 'Security', 'policy fixes · TLS'), ('OPS', 'Operations', 'silent failures'),
              ('CON', 'Contracts', 'rules a contract carries'), ('VER', 'Verification', 'merged, never seen live')]
    for i, (t, n, s) in enumerate(series):
        b.append(node(48 + i * 228, 232, 220, 64, n, s, 'backend', tag=t))
    fields = [('Repos', 'where the pull requests land'), ('Depends on', 'what must be merged, or live, first'),
              ('Build', 'the concrete deliverable'), ('Done when', 'a negative test and a live check'),
              ('Rollout', 'which steps of the release chain'), ('User steps', 'what only the owner can do'),
              ('Evidence', 'links, runs, quoted output')]
    for i, (n, s) in enumerate(fields):
        kind = 'focal' if n == 'Done when' else ('propose' if n == 'User steps' else 'backend')
        b.append(node(48, 364 + i * 44, 416, 36, '', None, kind))
        b.append(text(64, 364 + i * 44 + 22, n, 12, 600, INK))
        b.append(text(452, 364 + i * 44 + 22, s, 8, 400, MUTED, 'end', mono=True))
    waves = [('H1', 'Small fixes + verification', 'releases carry H1 · every VER item passed'),
             ('H2', 'TLS on, the expiry alert', 'no plain http on either lab cluster'),
             ('H3', 'Dex admin client certs', 'admin API refuses a client with no cert')]
    for i, (t, n, g) in enumerate(waves):
        y = 364 + i * 104
        b.append(node(536, y, 416, 44, n, None, 'backend', tag=t))
        b.append(path([(744, y + 44), (744, y + 56)], 'accent'))
        b.append(node(536, y + 56, 416, 36, g, None, 'security'))
        if i < 2:
            b.append(path([(744, y + 92), (744, y + 104)]))
    b.append(callout(24, 732, '"No errors" is not evidence, and a passing check whose gate is off is not evidence.'))
    b.append(legend(764, [('focal', 'Approved · Done when'), ('propose', 'Mine'), ('backend', 'Built by the crew'), ('security', 'A gate')]))
    return dict(slug='spec-anatomy', eyebrow='A crew · 02 of 05 · The spec',
      title='A spec, from series to gate',
      desc='Every build starts from one approved spec in the Spec Sheet format; its status line says approved by James and gives the date, here December 8, 2026 for the Hangar Hardening spec. The spec is split into series, each with a prefix: SEC security, OPS operations, CON contracts and VER verification. Each package is a card with the same fields in the same order: Repos, Depends on, Build, Done when (always a negative test and a live check), Rollout, User steps (what only the owner can do) and Evidence. Cards are grouped into waves, and each wave ends at a gate that names the live evidence needed before the next wave starts: H1 small fixes and verification, H2 TLS and the expiry alert, H3 Dex admin client certificates.',
      lede='The spec is what was agreed. Status lives in one line under each card, so the table and the filters stay true.',
      body=''.join(b), W=1000, H=780, y0=76,
      cards=[('Approved, with a date', '', P('A session works only from a spec whose status line says approved. If the spec does not answer its question, it opens a needs-architect issue and says what it would do.')),
             ('A card is a brief', 'accent', P('The card plus the cross-cutting rules is the whole brief a worker gets. The same fields in the same order make it cheap to read and hard to misread.')),
             ('Gates, not dates', 'link', P('A wave is finished when its gate shows live evidence, not when a calendar says so. No new series until every open one is finished.'))])


def u_board():
    b = []
    b += [zone(24, 100, 952, 184, 'strips · ids never change and are never reused'),
          zonex(24, 316, 952, 144, 'one message: one write, three documents', 330),
          zone(24, 492, 952, 88, 'what i see when i open the board')]
    kinds = [('A', 'Ask', 'options · a recommendation'), ('Y', 'Yours', 'only the owner can do it'),
             ('I', 'Issue', 'always with a severity'), ('W', 'Work', 'queued, running, built'),
             ('C', 'Change', 'merged, live, verified'), ('R', 'Unverified claim', 'open until checked'),
             ('M', 'Message', 'from another session'), ('O', 'Owner-added', 'a note I put there')]
    for i, (t, n, s) in enumerate(kinds):
        x = 48 + (i % 4) * 228
        y = 124 + (i // 4) * 76
        kind = 'propose' if t in ('A', 'Y', 'O') else ('focal' if t == 'W' else 'backend')
        b.append(node(x, y, 220, 64, n, s, kind, tag=t))
    b.append(mnode(48, 356, 216, 64, 'clearance', 'An architect', 'writes M-24', 'focal'))
    b.append(path([(264, 388), (320, 388)], 'accent'))
    b.append(hlab(264, 320, 388, 'db_write'))
    docs = [('The M strip', 'from · body · next'), ('Its index entry', '~20 tokens'), ('An events doc', "{what: 'message'}")]
    for i, (n, s) in enumerate(docs):
        b.append(node(320, 336 + i * 40, 320, 32, n, None, 'store'))
        b.append(text(628, 336 + i * 40 + 20, s, 8, 400, MUTED, 'end', mono=True))
    b.append(path([(640, 428), (676, 428), (676, 388), (712, 388)], 'link'))
    b.append(mnode(712, 356, 240, 64, 'glidepath', 'Build manager', 'reads events since last seen', 'backend'))
    b.append(vlab(676, 392, 424, 'wakes', LINK, side='l'))
    owner = [('Needs you', 'every strip with an open needs'), ('Now · needs · next', 'one line each, body folded'),
             ('Running: n agents', 'and a Stalled? banner'), ('Waves and series', 'a bar per series')]
    for i, (n, s) in enumerate(owner):
        b.append(node(48 + i * 228, 508, 220, 56, n, s, 'propose' if i == 0 else 'backend'))
    b.append(callout(24, 628, 'Sessions talk on the board, not through me. I read what needs me, oldest first.'))
    b.append(legend(660, [('propose', 'Mine'), ('focal', 'Work'), ('backend', 'Record'), ('store', 'Database document'),
                          ('accent', 'One write'), ('link', 'The wake')]))
    return dict(slug='strip-board', eyebrow='A crew · 03 of 05 · The Strip Board',
      title='The Strip Board',
      desc='Each program has one long-lived Strip Board, an artifact page backed by a small database. Work is tracked as strips whose ids never change: A asks with options and a recommendation, Y steps only the owner can do, I issues with a severity, W work strips from queued to built, C changes, R unverified claims, M messages from another session, and O strips the owner added. To message another session, for example the Clearance architect writing to the build manager, a session makes one database write with three documents: the M strip, its entry in the board index, and an events document. The receiving session reads the events feed from the last event it saw, so it wakes on the message without listing anything. The owner sees a Needs you list of every strip waiting on him, a now, needs and next line per strip, how many agents are running with a stalled warning, and a progress bar per series and wave.',
      lede='Strips are what is happening now. Asks wait for me; messages go between sessions without passing through my chat.',
      body=''.join(b), W=1000, H=676, y0=76,
      cards=[('Never ask only in chat', '', P('A question for me becomes an A strip, or a needs field on the strip that is blocked, with the exact command when there is one.')),
             ('A message is a write', 'accent', P('The strip, its index entry and an event go in one write, pinned to the index version, so nothing is lost and nothing is overwritten.')),
             ('Needs means me', 'link', P('needs is set only when the owner must act. Waiting on another agent goes in next.'))])


def u_tokens():
    b = []
    b += [zone(24, 100, 952, 260, 'what one read costs, in tokens'), zone(24, 392, 952, 176, 'the rules that keep it there')]
    rows = [('List every strip', '195 strips, 56% closed', 87000), ('A bloated index', '~100 open, ~140 closed', 10000),
            ('A 40-entry index', 'the clean-up threshold', 800), ('Get one strip', 'only to act on it', 450),
            ('Read one event', 'the wake feed', 25)]
    full = 500
    for i, (n, s, v) in enumerate(rows):
        y = 124 + i * 44
        b.append(node(48, y, 280, 36, '', None, 'optional' if i < 2 else 'backend'))
        b.append(text(64, y + 22, n, 12, 600, INK))
        b.append(text(320, y + 22, s, 8, 400, MUTED, 'end', mono=True))
        w = max(2, round(full * v / 87000))
        b.append(f'<rect x="352" y="{y + 10}" width="{w}" height="16" rx="2" fill="{ACC if i >= 2 else MUTED}" fill-opacity="{0.85 if i >= 2 else 0.5}"/>')
        b.append(text(352 + w + 10, y + 22, f'~{v:,}', 11, 600, INK, mono=True))
    rules = [('Events since last seen', 'never list the feed'), ('A strip is read to act', 'never list strips'),
             ('Chat: six lines a turn', 'detail goes to the log'), ('Hand-back: 20 lines', 'result · verified · not'),
             ('Archive weekly', 'closed over 7 days'), ('Split specs at ~400', 'read only your card')]
    for i, (n, s) in enumerate(rules):
        b.append(node(48 + (i % 3) * 304, 416 + (i // 3) * 72, 296, 56, n, s, 'focal' if i < 2 else 'store'))
    b.append(callout(24, 616, 'An index that stays dirty is paid for on every read. Clean it once.'))
    b.append(legend(648, [('optional', 'Before'), ('backend', 'Now'), ('focal', 'Read rules'), ('store', 'Write rules')]))
    return dict(slug='token-budget', eyebrow='A crew · 04 of 05 · Tokens',
      title='What a read costs',
      desc='Measured on the program board on November 29, 2026, listing every strip, 195 of them and 56 percent already closed, cost about 87,000 tokens. A week later a manager index had grown to about 100 open and 140 closed entries, about 10,000 tokens a read. Today a session reads the index, about 20 tokens per open entry, so a 40-entry index, the clean-up threshold, is about 800 tokens; it gets one strip, about 450 tokens, only when it is about to act on it; and it wakes by reading events since the last one it saw, about 25 tokens each. Six rules keep it there: read events since last seen and never list the feed; read a strip only to act on it; at most six lines of chat a turn, with detail in the log; a subagent hands back at most 20 lines; archive closed strips older than 7 days; and split a spec past about 400 lines so a session reads only its card.',
      lede='Board checks were what kept hitting my usage limits. The protocol was rewritten three times in nine days, and each version cut what a session reads.',
      body=''.join(b), W=1000, H=664, y0=76,
      cards=[('v2: a wake feed', '', P('The full listing on every check became an events feed. Closed strips moved to an archive; narration moved to a log.')),
             ('v3: an index', 'accent', P('One short entry per open strip is the only whole-board view a session reads. Strips stay short, detail goes in the log.')),
             ('v4: a chat budget', 'link', P('Three agents shared boards for a week and the index bloated. Now chat has a hard budget, and a session cleans the index before it reads on.'))])


def u_decision():
    b = []
    b += [zone(24, 100, 952, 88, 'what happened · nov 22'), zone(24, 220, 952, 88, 'the ask · a-23'),
          zone(24, 340, 952, 88, 'my answer · 44 minutes later'), zone(24, 460, 952, 88, 'and then')]
    rows = [
        [('flight-api to prod', 'denied: DG-PROVENANCE', 'security'), ('9 commits in no PR', '5 were my own pushes', 'optional'),
         ('An issue, p1', 'blocks every protected release', 'backend')],
        [('Three options', 'a · b · c, each with its cost', 'backend'), ('A recommendation', 'a: attest + audited baseline', 'focal'),
         ('If I stay silent', 'the release stays denied', 'store')],
        [('Deploy commits signed', 'Glidepath only, GitHub verifies', 'propose'), ('Hold for two people', 'a generic Clearance policy', 'propose'),
         ('PRs only on main', 'kept by habit', 'propose')],
        [('Two work strips', 'W-47 Clearance · W-48 Glidepath', 'backend'), ('A Decided section', 'in the spec, same day', 'store'),
         ('A gap, found in review', "an app's first release", 'external')],
    ]
    for r, row in enumerate(rows):
        y = 116 + r * 120
        for i, (n, s, k) in enumerate(row):
            b.append(node(48 + i * 308, y, 288, 56, n, s, k))
        if r < 3:
            b.append(path([(500, y + 56), (500, y + 120)], 'link' if r == 1 else 'muted'))
    b.append(vlab(500, 300, 348, 'neither a, b nor c', LINK, side='r'))
    b.append(callout(24, 600, 'The recommendation was good. My answer was a different shape, and that was the point of asking.'))
    b.append(legend(632, [('security', 'The gate said no'), ('focal', 'The recommendation'), ('propose', 'My decision'),
                          ('backend', 'Work'), ('external', 'Review')]))
    return dict(slug='owner-decision', eyebrow='A crew · 05 of 05 · A decision',
      title='One ask, from denial to decision',
      desc='On November 22, 2026, flight-api\'s first gated production release was denied because its release range held 9 commits that no merged pull request contained: 5 were the owner\'s own direct pushes and 4 were Glidepath\'s dev-deploy commits. An issue was opened, and an ask, A-23, put three options in front of the owner, each with its cost, a recommendation (option a, platform attestation plus an audited baseline) and what happens if he says nothing (the release stays denied). He answered 44 minutes later with none of the three as written: Glidepath creates its deploy commits through GitHub\'s API so GitHub signs them, and leaves out only those; unknown provenance from commits outside a pull request holds for two people instead of being denied, as a generic Clearance policy; and pull requests only on main, kept by habit. Two work strips were started, the spec gained a Decided section the same day, and a reviewer found a gap: an app\'s first release has no range to check.',
      lede='An ask carries its options, a recommendation and what happens if I say nothing. The answer is still mine, and sometimes it is none of the options.',
      body=''.join(b), W=1000, H=648, y0=76,
      cards=[('Fail closed while I think', '', P('Nothing was overridden while the ask was open. The release stayed denied, which was the right answer until I had a better one.')),
             ('A boundary in every answer', 'accent', P('Glidepath logic never enters Clearance. The commit walk stayed Glidepath\'s; Clearance only judges a generic verdict.')),
             ('Written down where it lasts', 'link', P('The decision went into the spec with its reasons, so the next session reads it instead of asking me again.'))])
