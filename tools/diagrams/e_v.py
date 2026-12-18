"""The Evidence set: pictures for the essay "Evidence the platform can stand behind" (2026-12-18), a reply to two CNCF
posts on agent boundaries. How Clearance proves an approver is a person, keeps a record that cannot be quietly
rewritten, writes down what it did not see, and makes the riskiest actions wait for their evidence."""
from libx import *
from e_t import mnode
from e_s import zonex


def v_gaps():
    b = []
    b += [zone(24, 100, 464, 256, 'gaps the demo names'), zone(512, 100, 464, 256, 'what closes them', right=True),
          zone(24, 388, 952, 96, 'one rule over all three')]
    gaps = [('The review app, not the person', 'the approver is a name in a form'),
            ('A trace is not an audit record', 'sampled · for debugging · editable'),
            ('Tamper and gap protection', 'named as production work')]
    fixes = [('The approver is a person, on record', 'IdP subject + issuer · kind: person'),
             ('A chain, and a witness outside it', 'SHA-256 chain · Tessera log · checkpoints'),
             ('Record the silence', 'watch vs audit · heartbeat · audit-gap')]
    for i, ((gn, gs), (fn, fs)) in enumerate(zip(gaps, fixes)):
        y = 124 + i * 80
        b.append(node(48, y, 416, 56, gn, gs, 'optional', tag=str(i + 1)))
        b.append(node(536, y, 416, 56, fn, fs, 'focal', tag=str(i + 1)))
        b.append(path([(464, y + 28), (536, y + 28)], 'accent'))
    b.append(path([(744, 356), (744, 408)], 'accent'))
    b.append(node(48, 408, 904, 56, 'Evidence as a condition of the action', 'fail closed · tier 3 holds while the ledger cannot checkpoint', 'security'))
    b.append(callout(24, 532, 'A record a skeptic can check without trusting the platform that wrote it.'))
    b.append(legend(564, [('optional', 'A gap the demo names'), ('focal', 'The pattern'), ('security', 'The rule'), ('accent', 'Closes')]))
    return dict(slug='three-gaps', eyebrow='Evidence · 01 of 05 · Three gaps',
      title='Three gaps, three answers',
      desc='The December 15 CNCF post builds a fictional insurer, Northstar, with agents bounded by identity, reach, capability and data, and names where its demo stops. Three of those gaps are about evidence: the demo authenticates the reviewer application but not the person, whose name is a value typed into a form; a distributed trace is not an authoritative audit record, because traces are sampled, built for debugging and editable by anyone with write access to the backend; and production needs protection against alteration and detection of gaps. Each gets a pattern in Clearance: the approver is recorded as a person, with the identity provider subject and issuer as kind person; a SHA-256 hash chain plus a Tessera transparency log with witnessed checkpoints; and recording the silence by comparing the Kubernetes watch with the audit log and writing audit-gap observations. Over all three sits one rule: evidence is a condition of the action, so decisions fail closed and the riskiest changes hold while the ledger cannot be checkpointed.',
      lede='Northstar\'s authors were honest about where their demo stops. Three of the gaps they named are about evidence, and each one has a pattern.',
      body=''.join(b), W=1000, H=608, y0=76,
      cards=[('A person, on record', '', P('Check who signed in, not which app sent the request, and refuse anything that resolves to automation.')),
             ('History, provably unchanged', 'accent', P('A chain catches an edited record; a witness the platform does not run catches a rebuilt chain.')),
             ('Silence, written down', 'link', P('"Nothing happened" and "we could not see" become two different entries in the record.'))])


def v_approver():
    b = []
    b += [zone(24, 100, 952, 96, 'the approval'), zone(24, 228, 952, 96, 'three checks'),
          zonex(24, 348, 952, 96, 'refused, with a reason', 640), zone(24, 476, 952, 168, 'recorded')]
    b.append(node(48, 124, 240, 56, 'A person signs in', 'your identity provider', 'propose'))
    b.append(path([(288, 152), (336, 152)]))
    b.append(node(336, 124, 240, 56, 'Their own token', 'subject · issuer', 'input'))
    b.append(path([(576, 152), (624, 152)]))
    b.append(mnode(624, 124, 328, 56, 'clearance', 'The decision point', 'checks the person, not the app', 'focal'))
    b.append(path([(788, 180), (788, 216)], marker=False))
    b.append(path([(172, 216), (828, 216)], marker=False))
    for cx in (172, 500, 828):
        b.append(path([(cx, 216), (cx, 244)]))
    checks = [('Issuer signs people?', 'no service accounts, CI, agents'), ('Not automation by name', '*[bot] · agent:* · svc-*'),
              ('A different person?', 'same subject or session = one')]
    for i, (n, s) in enumerate(checks):
        b.append(node(48 + i * 328, 244, 248, 56, n, s, 'security'))
    for cx in (172, 500):
        b.append(path([(cx, 300), (cx, 368)], 'muted', dashed=True))
    b.append(path([(828, 300), (828, 368)], 'muted', dashed=True))
    b.append(node(48, 368, 576, 56, 'Refused: DG-APPROVER-AUTOMATION', 'the issuer or the name resolves to automation', 'optional'))
    b.append(node(704, 368, 248, 56, 'Refused: DG-APPROVER-SAME', 'one person counts once', 'optional'))
    b.append(path([(952, 272), (964, 272), (964, 524), (952, 524)], 'accent'))
    b.append(node(48, 496, 904, 56, 'Recorded as kind: person', "the identity provider's subject and issuer, in the change's clearance record", 'focal'))
    b.append(path([(500, 552), (500, 572)], 'accent'))
    b.append(node(48, 572, 904, 52, 'Tier 3: two different people', 'one of them outside the owning team · an author is never the reviewer', 'propose'))
    b.append(callout(24, 692, 'A person, as far as your identity provider can vouch. A delegate\'s word is marked as one.'))
    b.append(legend(724, [('propose', 'A person'), ('focal', 'Decided · recorded'), ('security', 'A check'), ('optional', 'Refused'),
                          ('accent', 'All checks pass'), ('muted-dash', 'A check fails')]))
    return dict(slug='a-person-provably', eyebrow='Evidence · 02 of 05 · The approver',
      title='An approver who is a person, on the record',
      desc='An approval is only as strong as the identity behind the click. In Clearance the approval carries the person\'s own token from the identity provider, and the decision point checks its subject and issuer rather than which application sent the request. Three checks follow: the issuer must be one that signs people, so Kubernetes service accounts, CI identities and agent identities are refused; the name must not match an automation pattern such as *[bot], agent:* or svc-*; and two approvals that resolve to the same subject or sign-in session count as one. An approver that resolves to automation is refused with DG-APPROVER-AUTOMATION, a second approval from the same person with DG-APPROVER-SAME. An approval that passes is recorded as kind person with the subject and issuer in the change\'s clearance record. The highest-risk tier needs two different people, one of them outside the owning team, and an author can never be the reviewer. A trusted delegate may name the approver instead; that record carries a delegate issuer and a via field. The name patterns catch naming shapes, not automation signed in under a plain person-looking name, so the identity provider\'s sign-in allowlist and the list of trusted delegates are the controls for that.',
      lede='If the platform authenticates the review app, anything that can call the app can approve, including the agent that asked.',
      body=''.join(b), W=1000, H=768, y0=76,
      cards=[('Who, not which app', '', P('The approval carries the person\'s own token. The decision point checks its subject and its issuer.')),
             ('Automation by name, too', 'accent', P('Bots and agents often reach an approval through a person-shaped path. A list of patterns catches the usual name shapes.')),
             ('Count people', 'link', P('Two approvals from one subject or one session are one approval. That matters most where two are required.'))])


def v_two_layers():
    b = []
    b += [zone(24, 100, 952, 136, 'layer 1 · a hash chain'), zone(24, 268, 952, 184, 'layer 2 · a witnessed log'),
          zone(24, 484, 952, 92, 'what goes in a record')]
    for i in range(4):
        x = 48 + i * 232
        b.append(node(x, 124, 208, 56, f'Record {i + 1}', f'prev: h{i} · own: h{i + 1}', 'focal' if i == 3 else 'backend'))
        if i < 3:
            b.append(path([(x + 208, 152), (x + 232, 152)]))
    b.append(text(48, 212, 'Change one field in one row and every later hash stops matching. A verifier needs only the records.', 11, 400, MUTED))
    b.append(mnode(48, 292, 272, 56, 'clearance', 'The core', 'adds each record\'s hash', 'backend'))
    b.append(path([(320, 320), (376, 320)]))
    b.append(node(376, 292, 248, 56, 'Tessera log', 'tile-based · append-only', 'store'))
    b.append(path([(624, 320), (680, 320)], 'accent'))
    b.append(node(680, 292, 272, 56, 'Checkpoint', 'signed on a cadence', 'focal'))
    b.append(node(680, 376, 272, 56, 'A witness', 'countersigns · not run by Clearance', 'external'))
    b.append(path([(816, 376), (816, 348)], 'link'))
    b.append(node(48, 376, 272, 56, 'recorded-not-checkpointed', 'until a witness covers it', 'optional'))
    b.append(path([(320, 404), (376, 404)], 'accent'))
    b.append(node(376, 376, 248, 56, 'checkpointed', 'a witnessed checkpoint covers it', 'focal'))
    stores = [('Arguments as a digest', 'not a copy of the data'), ('verified', 'the platform checked it'),
              ('claimed', 'a caller reported it')]
    for i, (n, s) in enumerate(stores):
        b.append(node(48 + i * 312, 504, 280, 52, n, s, 'store'))
    b.append(callout(24, 624, 'A chain catches an edited record. Only a party outside the database catches a rebuilt one.'))
    b.append(legend(656, [('backend', 'A record'), ('focal', 'Assured'), ('optional', 'Not yet assured'), ('store', 'Log · fields'),
                          ('external', 'Outside the platform'), ('link', 'Countersigns')]))
    return dict(slug='two-layers', eyebrow='Evidence · 03 of 05 · Two layers',
      title='Two layers of tamper evidence',
      desc='Every decision is one record. Each record carries the hash of the record before it and a SHA-256 hash of its own canonical JSON, so changing one field in one row makes every later hash stop matching, and a verifier needs only the records. A hash chain has a known weakness: someone with database access can rewrite a record and re-hash everything after it. So Clearance adds each record\'s hash to a transparency log built on Tessera, the tile-based log library behind TesseraCT certificate transparency logs and Sigstore\'s Rekor v2, checkpoints it on a cadence, and has a witness that Clearance does not operate countersign the checkpoint. Each record carries an assurance state, recorded-not-checkpointed until a witnessed checkpoint covers it and checkpointed after. Arguments to a tool call are stored as a digest rather than in full, and each field is marked verified or claimed.',
      lede='A trace shows how a request moved. The audit record shows what was decided, and it has to survive someone with write access.',
      body=''.join(b), W=1000, H=700, y0=76,
      cards=[('The chain', '', P('Each record carries the previous hash and its own. Editing history breaks every hash after the edit.')),
             ('The witness', 'accent', P('A rebuilt chain still verifies on its own. A checkpoint countersigned outside the platform does not move with it.')),
             ('Verified or claimed', 'link', P('A reader can tell what the platform checked from what a caller simply reported.'))])


def v_silence():
    b = []
    b += [zone(24, 100, 952, 88, 'the cluster'), zone(24, 220, 952, 96, 'two independent views'),
          zone(24, 348, 952, 96, 'the collector compares'), zonex(24, 476, 952, 96, 'written into the same chain', 316)]
    b.append(node(48, 120, 904, 48, 'Objects that matter', 'desired state · plus a heartbeat object the collector writes itself', 'backend'))
    for cx in (256, 744):
        b.append(path([(cx, 168), (cx, 240)]))
    b.append(node(48, 240, 416, 56, 'The watch', 'what changed, as it changed', 'input'))
    b.append(node(536, 240, 416, 56, 'The Kubernetes audit log', 'who changed it, from the API server', 'input'))
    for cx in (256, 744):
        b.append(path([(cx, 296), (cx, 368)]))
    b.append(mnode(48, 368, 904, 56, 'clearance', 'The Clearance collector', 'a watched change with no audit event inside 3 minutes is a gap', 'focal'))
    for cx in (172, 500):
        b.append(path([(cx, 424), (cx, 496)], 'accent'))
    b.append(node(48, 496, 248, 56, 'An audit-gap observation', 'actor: unknown · before, after', 'optional'))
    b.append(node(376, 496, 248, 56, 'observation.audit-gap', 'the feed: healthy to degraded', 'optional'))
    b.append(node(704, 496, 248, 56, 'Every decision', 'the same chain, same hashes', 'backend'))
    b.append(callout(24, 620, '"Nothing happened" and "we could not see" are different entries in the record.'))
    b.append(legend(652, [('input', 'A view'), ('focal', 'Compares'), ('optional', 'A recorded silence'), ('backend', 'A record'),
                          ('accent', 'Writes a gap')]))
    return dict(slug='record-the-silence', eyebrow='Evidence · 04 of 05 · Silence',
      title='Record the silence',
      desc='A tamper-evident record still misses the change that never produced a record: a webhook that went down, an audit policy that was never configured, a feed that dropped for ten minutes. Clearance uses two signals. Its collector watches the objects that matter and also reads the Kubernetes audit log; a change to desired state seen on the watch with no matching audit event within a grace period, three minutes by default, becomes an audit-gap observation with the actor recorded as unknown and the object before and after. And the collector writes a heartbeat object and expects to see its own write come back through the audit feed; when the feed goes from healthy to degraded, the core writes an observation.audit-gap record into the same chain as every decision.',
      lede='A log looks clean when nothing arrives. The platform has to notice what it did not see, and write that down too.',
      body=''.join(b), W=1000, H=696, y0=76,
      cards=[('Two views, compared', '', P('The watch says what changed. The audit log says who changed it. A change on one and not the other is a gap.')),
             ('A feed that proves it is alive', 'accent', P('The collector writes a heartbeat and waits to see it come back through the audit feed.')),
             ('In the same chain', 'link', P('A gap is a record like any decision, hashed and checkpointed with the rest.'))])


def v_condition():
    b = []
    b += [zone(24, 100, 952, 96, 'every decision'), zone(24, 228, 952, 176, 'the highest-risk tier, approvals all in'),
          zone(24, 436, 952, 96, 'while the core is down')]
    b.append(node(48, 120, 264, 56, 'A request', 'a release, a sync, a tool call', 'input'))
    b.append(path([(312, 148), (368, 148)]))
    b.append(mnode(368, 120, 264, 56, 'clearance', 'Policy engine', 'never returns an error', 'focal'))
    b.append(path([(632, 148), (688, 148)], 'muted', dashed=True))
    b.append(node(688, 120, 264, 56, 'Deny, rule R000', 'bad input · rule failed · no bundle', 'security'))
    b.append(node(48, 248, 264, 56, 'Approvals all in', 'two people, one outside the team', 'backend'))
    b.append(path([(312, 276), (368, 276)]))
    b.append(node(368, 248, 264, 56, 'Can the ledger checkpoint?', 'is the witness reachable', 'security'))
    b.append(path([(632, 276), (688, 276)], 'accent'))
    b.append(hlab(632, 688, 276, 'yes', ACC))
    b.append(node(688, 248, 264, 56, 'Cleared', 'the ledger is checkpointing', 'focal'))
    b.append(path([(500, 304), (500, 328)], 'muted', dashed=True))
    b.append(node(368, 328, 264, 56, 'Waits: evidence_wait', 'marked as waiting for the ledger', 'optional'))
    b.append(path([(632, 356), (820, 356), (820, 304)], 'link'))
    b.append(hlab(632, 820, 356, 'ledger recovers · no new approval', LINK))
    b.append(node(48, 456, 436, 56, 'Low-risk changes', 'proceed, recorded as degraded', 'store'))
    b.append(node(516, 456, 436, 56, 'High-risk changes', 'hold until the core is back', 'security'))
    b.append(callout(24, 580, 'No witness, no clearance. It can be turned off, but someone should choose that on purpose.'))
    b.append(legend(612, [('focal', 'Decides · cleared'), ('security', 'Fails closed'), ('optional', 'Waiting'), ('store', 'Degraded'),
                          ('accent', 'Yes'), ('muted-dash', 'Cannot decide'), ('link', 'Recovers')]))
    return dict(slug='evidence-first', eyebrow='Evidence · 05 of 05 · The condition',
      title='Evidence as a condition of the action',
      desc='Evidence becomes a control, not a side effect, with two rules. First, fail closed: a decision that cannot be made is a deny. Clearance\'s policy engine never returns an error to its caller; an invalid request, a rule that fails to evaluate or a policy bundle that failed to load all become a deny with rule R000, and Kubernetes admission policies run with failurePolicy Fail. The one written exception: while the core is down, low-risk changes may proceed and are recorded as degraded, while high-risk changes hold. Second, no witness, no clearance: for the highest-risk tier, a change whose approvals are all in still does not clear while its evidence cannot be checkpointed. It waits, marked as waiting for the ledger (evidence_wait), and clears by itself when the ledger recovers, without the approver coming back. The cost is that a witness outage can delay the most sensitive changes; the rule is on by default and can be turned off.',
      lede='A decision that cannot be made is a deny, and the riskiest change does not clear while the evidence cannot be checkpointed.',
      body=''.join(b), W=1000, H=656, y0=76,
      cards=[('Fail closed', '', P('Errors are denies with a rule id, R000. Admission policies run with failurePolicy: Fail.')),
             ('Exceptions, written down', 'accent', P('During a core outage, low-risk changes proceed as degraded and high-risk ones hold. That was a choice, so it is on paper.')),
             ('Wait, then clear', 'link', P('A tier 3 change waits for the ledger and clears itself when it recovers. Nobody approves twice.'))])
