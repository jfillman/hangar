"""The Moving house set: pictures for the essay "Moving house" (2026-12-10), about moving Hangar from the home lab to
three managed Kubernetes clusters in late November 2026, what the lab had been hiding, and what Apron proved.
No cloud or cluster name appears in these pictures: the clusters are the hub, the portal and the workloads."""
from libx import *
from e_s import zonex
from e_t import mnode


def m_two_homes():
    b = []
    b += [zone(24, 100, 380, 420, 'the home lab · until late november'),
          zone(596, 100, 380, 420, 'three managed clusters · since then', right=True)]
    lab = [('Dev cluster', 'one node, in a VM on my desk · Cilium', 'store'),
           ('Prod cluster', 'one node, kind · Calico · Backstage', 'store'),
           ('One person', 'the only approver, operator and user', 'input'),
           ('Webhooks through a tunnel', 'from my machine to a NodePort', 'optional'),
           ('hostPath storage', 'one disk every pod could write', 'optional'),
           ('Cilium entities in policies', 'it was always there, so I used it', 'optional')]
    new = [('Hub cluster', 'Clearance · Glidepath · Autopilot · Crossplane', 'focal'),
           ('Portal cluster', 'Backstage and Tower', 'focal'),
           ('Workloads cluster', "every app's staging and prod", 'focal'),
           ("A route on the hub's gateway", 'webhooks arrive like any other request', 'backend'),
           ('Block volumes', 'one node and one zone at a time, root-owned', 'backend'),
           ("The cloud's own network plugin", 'no Cilium, so no Cilium entities', 'backend')]
    for i, (n, s, k) in enumerate(lab):
        b.append(node(48, 124 + i * 64, 332, 52, n, s, k))
    for i, (n, s, k) in enumerate(new):
        b.append(node(620, 124 + i * 64, 332, 52, n, s, k))
    b.append(path([(404, 262), (432, 262)], 'accent'))
    b.append(path([(568, 262), (596, 262)], 'accent'))
    b.append(mnode(432, 236, 136, 52, 'apron', 'Apron', 'renders both'))
    b.append(path([(500, 340), (500, 288)]))
    b.append(node(432, 340, 136, 52, 'cluster.yaml', 'one per cluster', 'store'))
    b.append(node(432, 412, 136, 52, 'A runtime file', 'kind · kiac · cloud', 'store'))
    b.append(path([(500, 412), (500, 392)], marker=False))
    b.append(callout(24, 568, 'Same products, same pins, same render. A different house.'))
    b.append(legend(600, [('store', 'A lab cluster'), ('focal', 'A managed cluster'), ('optional', 'What the lab let me assume'),
                          ('backend', 'What replaced it'), ('accent', 'Rendered by Apron')]))
    return dict(slug='two-homes', eyebrow='Moving house · 01 of 05 · Before and after',
      title='From a home lab to three managed clusters',
      desc='Until late November 2026, Hangar ran on a home lab of two single-node clusters: a dev cluster in a VM on my desk, running Cilium, and a prod cluster on kind with Calico, which also ran Backstage. I was its only approver, operator and user. Webhooks reached it through a tunnel from my own machine to a NodePort, storage was hostPath that every pod could write, and network policies used Cilium entities because Cilium was always there. Since then it runs on three managed Kubernetes clusters: a hub (Clearance, Glidepath, Autopilot and Crossplane), a portal (Backstage and Tower) and a workloads cluster for every app\'s staging and prod. Webhooks arrive on a route on the hub\'s gateway, volumes are block volumes that attach to one node in one zone and mount root-owned, and the network plugin is the cloud\'s own, with no Cilium. Apron rendered both homes from one cluster.yaml per cluster and a runtime file.',
      lede='Apron rendered both homes from the same templates. Only the cluster.yaml files and the runtime underneath them changed.',
      body=''.join(b), W=1000, H=636, y0=76,
      cards=[('The lab', '', P('Two clusters, one node each, on hardware at home. Both had been rebuilt from scratch with Apron in October, so the render itself was not new.')),
             ('The new home', 'accent', P('Three clusters with a job each: the hub decides and builds, the portal shows, the workloads cluster runs what people release.')),
             ('What moved', 'link', P('Every product, at the same pinned versions. What did not move were the lab\'s habits, and that is what this set is about.'))])


def m_what_the_lab_hid():
    b = []
    b += [zone(24, 100, 316, 516, "what i'd assumed"), zone(352, 100, 316, 516, 'what the new clusters said', center=True),
          zone(680, 100, 296, 516, 'what holds it now', right=True)]
    rows = [
        ('Webhooks via a tunnel', 'my machine, a port-forward, a NodePort', 'A real route, on the gateway', 'GitHub calls the hub like anything else', 'The runtime renders the route', 'runtime file · fleet routes', 'focal'),
        ('Every volume writable', 'hostPath never cared who wrote', 'Volumes mount root-owned', "pipeline steps couldn't write", 'An fsGroup policy, from the runtime', 'runtime file · workspaceFsGroup', 'focal'),
        ('One node, one disk', 'every pod shared everything', 'A volume attaches to one node', 'and stays in one zone', 'Coschedule and a zone pin', 'runtime file · coschedule, pinZone', 'focal'),
        ('Cilium is always there', 'so policies used its entities', 'No Cilium here', 'Clearance never synced, no clear error', 'Cilium entities off, by the runtime', 'runtime file · ciliumEntity: false', 'focal'),
        ('Images just run', 'two were built for amd64 only', 'arm64 nodes', 'no match for platform in manifest', 'Every pin multi-arch, in CI', 'AW-4 · built', 'focal'),
        ("The lab's token issuer", 'keys at /jwks.json', 'Keys at /keys', 'a wrong URL looked like a bad token', 'One JWKS helper, from the issuer', 'AW-3 · live', 'focal'),
        ('A LAN is fast enough', 'HTTP/1.1 never mattered', 'Six connections, all streams', 'Tower looked slow, not broken', 'HTTP/2 at the load balancer', 'runtime file · alpnPolicy', 'focal'),
        ('Sized for one 11-CPU node', 'gate concurrency, limits, PVCs', 'Real node shapes', 'lab sizes on real nodes', 'Profiles re-sized, with a basis', 'AW-2 · proposed', 'propose'),
        ('One person approves', 'and I was always there', 'Tier 3 needs two people', 'the first release needed break-glass', 'Approvers set up at install', 'AW-8 · proposed', 'propose'),
        ('The scorecard reads the lab', 'old paths, retired files', 'A score for a house I left', 'and not one warning', 'Every input counted, empty fails', 'scorecard · merged Nov 29', 'focal'),
    ]
    for i, (a, asub, m, msub, g, st, kind) in enumerate(rows):
        y = 124 + i * 48
        b.append(node(40, y, 284, 40, a, asub, 'optional'))
        b.append(path([(324, y + 20), (368, y + 20)], 'muted'))
        b.append(node(368, y, 284, 40, m, msub, 'input'))
        b.append(path([(652, y + 20), (696, y + 20)], 'accent' if kind == 'focal' else 'muted'))
        b.append(node(696, y, 264, 40, g, st, kind))
    b.append(callout(24, 664, 'None of these was a bug in the lab. Each was a bug waiting for a second home.'))
    b.append(legend(696, [('optional', 'An assumption'), ('input', 'What showed it'), ('focal', 'Held by code or CI'),
                          ('propose', 'Proposed, not built'), ('accent', 'Fixed by')]))
    return dict(slug='what-the-lab-hid', eyebrow='Moving house · 02 of 05 · What the lab hid',
      title='What the lab was hiding',
      desc='Ten things the home lab let me assume, what the managed clusters said about each, and what holds it now. Webhooks came through a tunnel from my own machine; now GitHub calls a route on the hub\'s gateway, rendered by the runtime. hostPath let any step write; block volumes mount root-owned, so a runtime-owned fsGroup policy sets ownership on pipeline pods. One node meant every pod shared one disk; a block volume attaches to one node in one zone, so pipeline runs are coscheduled and pinned to a zone. Policies used Cilium entities; the new clusters have no Cilium, so the runtime turns them off. Two images were built for amd64 only and the new nodes are arm64; CI now refuses any pin that does not list both. The lab\'s token issuer served keys at /jwks.json; the new issuer serves /keys, and one helper derives the URL. HTTP/1.1 on a LAN was fine; behind a load balancer the browser\'s six connections filled with live streams, so the runtime asks for HTTP/2. Profiles were sized for one 11-CPU node; re-sizing them is proposed. One person approved everything; tier 3 needs two, so setting up approvers at install is proposed. The Airframe scorecard read the lab\'s repos and old paths without a warning; now every input prints a count and an empty input fails.',
      lede="The lab never lied. It just never asked the questions a second home asks on day one.",
      body=''.join(b), W=1000, H=716, y0=76,
      cards=[('Quiet, not broken', '', P('Most of these failed without a clear error: an app stuck OutOfSync, a token refused, a portal that felt slow.')),
             ('The runtime owns it', 'accent', P('Where a value differs between homes, it now lives in the runtime file, and a cluster.yaml that sets it by hand is refused.')),
             ('Two still open', 'link', P('Sizing and approvers are written down and proposed. They are lessons, not yet guards.'))])


def m_day_and_a_bit():
    b = []
    b += [zone(24, 100, 468, 420, 'november 25, evening, to november 26, midday · pacific'),
          zone(508, 100, 468, 420, 'november 26, afternoon and night', right=True)]
    a = [('7:27 PM', 'apron init: three clusters, one go', 'focal'),
         ('7:45 PM', "init stops on the Mac's old bash", 'optional'),
         ('12:40 AM', 'A namespace nobody had made', 'optional'),
         ('1:12 AM', 'Two images built for amd64 only', 'optional'),
         ('10:51 AM', 'Volumes the pipeline steps cannot write', 'optional'),
         ('12:58 PM', 'A volume wanted on two nodes at once', 'optional'),
         ('1:36 PM', 'Cilium policies, on a cluster without it', 'optional'),
         ('2:20 PM', 'The gate Task outgrows 128 KiB', 'security')]
    c = [('4:02 PM', "Apron's CI: 23 minutes down to 5", 'store'),
         ('5:25 PM', 'The first Backstage release, through every gate', 'focal'),
         ('6:27 PM', 'Keys at /keys, not /jwks.json', 'optional'),
         ('6:49 PM', "Tower's catalog token still trusts the lab", 'optional'),
         ('7:46 PM', 'A tier-3 release, merged under break-glass', 'propose'),
         ('8:27 PM', 'Tower slow: HTTP/1.1 behind the balancer', 'optional'),
         ('9:02 PM', "Tower's last config PR. Healthy.", 'focal')]
    for i, (t, n, k) in enumerate(a):
        y = 124 + i * 48
        b.append(text(48, y + 24, t, 9, 500, MUTED, mono=True))
        b.append(node(120, y, 352, 36, n, None, k))
    for i, (t, n, k) in enumerate(c):
        y = 124 + i * 48
        b.append(text(532, y + 24, t, 9, 500, MUTED, mono=True))
        b.append(node(604, y, 352, 36, n, None, k))
    b.append(callout(24, 568, 'About 26 hours and about 25 pull requests. Fourteen bugs, and one regression.'))
    b.append(legend(600, [('focal', 'A milestone'), ('optional', 'A lab assumption'), ('security', 'The one regression'),
                          ('propose', 'A person\'s call'), ('store', 'Housekeeping')]))
    return dict(slug='a-day-and-a-bit', eyebrow='Moving house · 03 of 05 · The install',
      title='A day and a bit',
      desc='The install, in Pacific time; each time is when a fix or milestone landed. It started at 7:27 PM on November 25 with apron init for three clusters. At 7:45 PM init stopped on macOS\'s bash 3.2. After midnight, glidepath-control-plane never synced because nothing created its namespace, and two Glidepath images had been built for amd64 only, while the new nodes are arm64. On November 26 the pipeline steps could not write their volumes, a volume was wanted on two nodes at once, and Clearance never synced because its policies used Cilium entities on a cluster without Cilium. At 2:20 PM the clearance-gate Task outgrew Tekton\'s 128 KiB argument limit and every gated pull request on every cluster went red: the one regression. At 4:02 PM Apron\'s CI went from 23 minutes a pull request to about 5. At 5:25 PM Backstage released to the portal cluster through every gate. Then the JWKS path, Tower\'s catalog token still trusting the lab\'s issuer, a tier-3 release merged under break-glass because only one person could approve, and HTTP/1.1 at the load balancer. At 9:02 PM Tower\'s last config pull request merged and the release was healthy.',
      lede='Each time is when a fix or a milestone landed. Every fix was a pull request, reviewed and gated like any other change: the house moved through its own front door.',
      body=''.join(b), W=1000, H=636, y0=76,
      cards=[('Thirteen of fourteen', '', P('Only one bug was a regression. Nearly all the rest were assumptions the lab had let me make.')),
             ('The longest stall', 'accent', P('The gate Task outgrowing its argument limit. It broke every cluster at once, the old ones included.')),
             ('Faster CI, too late', 'link', P('Cutting Apron\'s CI from 23 minutes to 5 came halfway through. It would have paid off from the first pull request.'))])


def m_three_rules():
    b = []
    b += [zone(24, 100, 952, 96, 'rule 1 · a value that differs comes from the runtime'),
          zone(24, 212, 952, 96, 'rule 2 · a value that must match is minted once, planted on both sides'),
          zone(24, 324, 952, 176, 'rule 3 · a mistake found by hand once is caught by a check next time')]
    kind = {'live': 'focal', 'done': 'focal', 'built': 'backend', 'in progress': 'propose', 'proposed': 'optional'}
    r1 = [('The runtime owns it', 'AW-1 · coschedule, fsGroup, CNI, ALPN', 'in progress'),
          ('Sized for real nodes', 'AW-2 · every off switch explained', 'proposed'),
          ('One JWKS helper', 'AW-3 · derived from the issuer', 'live')]
    r2 = [('Shared tokens, minted once', 'AW-6 · no hand step on either side', 'proposed'),
          ('Trust read from the fleet', "AW-7 · Clearance's trusted clusters", 'live'),
          ("Tower's RBAC from one list", 'AW-9 · read only, on every cluster', 'done')]
    r3 = [('Install mistakes in CI', 'AW-4 · duplicate keys, multi-arch, bash', 'built'),
          ('A fresh-cluster test', 'AW-5 · nightly, still red most nights', 'live'),
          ('Two approvers, day one', 'AW-8 · no break-glass to start', 'proposed'),
          ('Trust changes, planned', 'AW-10 · a banner and an alert', 'proposed'),
          ('Nothing silently OutOfSync', 'AW-11 · an inventory and an alert', 'live'),
          ('Every gotcha, a guard', 'AW-12 · install.md names each one', 'built'),
          ('CI on the GitOps repos', 'AW-13 · drift and schema checks', 'proposed')]
    for row, y in ((r1, 124), (r2, 236)):
        for i, (n, s, st) in enumerate(row):
            b.append(node(48 + i * 232, y, 208, 64, n, s, kind[st], tag=st))
    b.append(text(744, 152, 'The cluster.yaml can\'t', 14, 400, MUTED, serif=True, italic=True))
    b.append(text(744, 172, 'override it by hand.', 14, 400, MUTED, serif=True, italic=True))
    b.append(text(744, 264, 'Never generated twice,', 14, 400, MUTED, serif=True, italic=True))
    b.append(text(744, 284, 'never typed into a cluster.', 14, 400, MUTED, serif=True, italic=True))
    for i, (n, s, st) in enumerate(r3):
        b.append(node(48 + (i % 4) * 232, 348 + (i // 4) * 80, 208, 64, n, s, kind[st], tag=st))
    b.append(callout(24, 548, 'Thirteen lessons, written down the day after. Seven are in code. Six are still promises.'))
    b.append(legend(580, [('focal', 'Live or done'), ('backend', 'Built'), ('propose', 'In progress'), ('optional', 'Proposed')]))
    return dict(slug='three-rules', eyebrow='Moving house · 04 of 05 · The lessons',
      title='Thirteen lessons, three rules',
      desc='The day after the install, every bug, gotcha and recommendation became one of thirteen work packages, AW-1 to AW-13, under three rules. Rule 1, a value that differs between homes comes from the runtime: the runtime file owns coschedule, the fsGroup policy, the network plugin settings and the load balancer\'s ALPN (AW-1, in progress); profiles sized for real nodes with every off switch explained (AW-2, proposed); one JWKS helper derived from the issuer (AW-3, live). Rule 2, a value that must match on two clusters is minted once and planted on both sides: shared relay tokens with no hand step (AW-6, proposed); Clearance\'s trusted clusters read from the fleet (AW-7, live); Tower\'s read-only RBAC on every cluster from one list (AW-9, done). Rule 3, a mistake found by hand once is caught by a check next time: install mistakes caught in CI (AW-4, built); a fresh-cluster test that runs nightly and is still red most nights (AW-5, live); two approvers on day one (AW-8, proposed); planned trust changes with a banner and an alert (AW-10, proposed); no app left silently OutOfSync (AW-11, live); install.md naming a guard for every gotcha (AW-12, built); CI on the GitOps repos (AW-13, proposed). Seven are live, done or built; six are still proposed or in progress.',
      lede='A move that teaches you thirteen things is only worth it if the next one has to learn none of them.',
      body=''.join(b), W=1000, H=600, y0=76,
      cards=[('Rules, not fixes', '', P('Each fix landed during the install. The packages exist so that no fix depends on me remembering it next time.')),
             ('Honest status', 'accent', P('Status as of December 10, 2026, from the spec that tracks them. Proposed means written down and not built.')),
             ('Red is useful', 'link', P('The fresh-cluster test found six ordering bugs of its own after the install. It still fails most nights, which is why it does not gate pull requests yet.'))])


def m_portable():
    b = []
    b += [zone(24, 100, 952, 96, 'what a cluster is made of')]
    ins = [('cluster.yaml', 'name, domain, owner, what it runs', 'input'),
           ('A runtime file', 'kind · kiac · existing · managed', 'focal'),
           ('A profile', 'dev · prod · platform', 'backend'),
           ('versions.yaml', 'every product, pinned by digest', 'store')]
    for i, (n, s, k) in enumerate(ins):
        b.append(node(48 + i * 232, 124, 208, 52, n, s, k))
        cx = 48 + i * 232 + 104
        b.append(path([(cx, 176), (cx, 216)], marker=False))
    b.append(path([(152, 216), (848, 216)], marker=False))
    b.append(path([(500, 216), (500, 236)]))
    b.append(mnode(48, 236, 904, 52, 'apron', "Apron renders the cluster's own GitOps repo", 'apron check refuses a runtime-owned key set by hand, and any lab name'))
    b.append(path([(500, 288), (500, 316)]))
    b.append(node(48, 316, 904, 44, 'Argo CD syncs it, and the platform comes up', None, 'backend'))
    b += [zone(24, 392, 464, 240, 'portable today'), zone(512, 392, 464, 240, 'not yet', right=True)]
    yes = ['No lab name or LAN address in any render', "A cluster.yaml can't override the runtime",
           'Every image pin multi-arch, checked in CI', 'Three clusters from three cluster.yaml files',
           'One versions.yaml pins every product']
    no = ["One managed cloud's runtime, not two", 'GitHub is still the only forge',
          'The fresh-cluster test is red most nights', 'Cross-cluster tokens still planted by hand',
          'Profile sizes still shaped by the lab']
    for i, n in enumerate(yes):
        b.append(node(48, 416 + i * 42, 416, 34, n, None, 'focal'))
    for i, n in enumerate(no):
        b.append(node(536, 416 + i * 42, 416, 34, n, None, 'optional'))
    b.append(callout(24, 680, 'Portable is not something you declare. It is a test that has to pass on a stranger\'s cluster.'))
    b.append(legend(712, [('input', 'Per cluster'), ('focal', 'Per runtime, or true today'), ('backend', 'Per profile'),
                          ('store', 'Pinned once'), ('optional', 'Not yet')]))
    return dict(slug='portable-now', eyebrow='Moving house · 05 of 05 · Portable',
      title="What 'portable' means now",
      desc='A Hangar cluster is made of four inputs: its cluster.yaml (name, domain, owner and what it runs), a runtime file (kind, kiac, an existing cluster, or a managed one), a profile (dev, prod or platform) and versions.yaml, which pins every product by digest. Apron renders the cluster\'s own GitOps repo from them, and apron check refuses a runtime-owned key set by hand and any lab name. Argo CD syncs the repo and the platform comes up. Portable today: no lab name or LAN address in any render, a cluster.yaml cannot override the runtime, every image pin is multi-arch and checked in CI, three clusters came from three cluster.yaml files, and one versions.yaml pins every product. Not yet: there is one managed cloud\'s runtime, not two; GitHub is the only forge; the fresh-cluster test is red most nights; cross-cluster tokens are still planted by hand; and profile sizes are still shaped by the lab.',
      lede="Before the move, 'portable' meant the templates had no lab names in them. Now it means a list of things that are true, and a list that isn't yet.",
      body=''.join(b), W=1000, H=732, y0=76,
      cards=[('Four inputs', '', P('Everything that differs between two Hangar clusters lives in one of four files. Nothing differs because someone typed it into a cluster.')),
             ('A runtime per home', 'accent', P('kind and kiac for a laptop, existing for any cluster you already have, and one for managed clusters. A second cloud is a new runtime file, not a fork.')),
             ('The honest column', 'link', P('The right-hand list is the work. Each item is a written package or plan, with its status on the site.'))])
