// The Architecture section: pointed opinions, one essay each. Newest first.
export type Essay = { slug: string; title: string; dek: string; date: string; minutes: number; series?: string };

export const essays: Essay[] = [
  {
    slug: 'crew-not-copilot',
    title: 'A crew, not a copilot',
    dek: "Hangar isn't built by one AI assistant in the right-hand seat. It's built by a crew of Claude sessions in fixed seats: two architects, a manager per program and workers that each get one card. How they work from approved specs, how they talk on the Strip Board without going through my chat, what we did when checking the board ate my usage limits, and the calls that stay mine.",
    date: '2026-12-10',
    minutes: 14,
  },
  {
    slug: 'talking-to-hangar',
    title: 'The platform you can talk to',
    dek: "I typed one sentence into Claude Code, and Hangar answered with pull requests. Autopilot's AI gateway is now deployed: an MCP server any client can use, signed in as yourself, with every call decided and recorded before it runs. How a chat reaches the platform, why the first parachute test failed and what fixed it, what a person still does, and why I'd build the API before the chatbot.",
    date: '2026-12-06',
    minutes: 12,
  },
  {
    slug: 'cicd-you-can-call',
    title: 'A CI/CD engine you can call',
    dek: "In one week Glidepath grew an API: 30 operations for runs, logs, evidence, tests, releases and events, decided by the cluster's own identity and RBAC, measured with SLOs and traces, and now open to people over a Gateway route. Why a CI/CD engine should be an API and not a portal's backend, how Tower moved onto it one piece at a time without a flag day, and what it still doesn't do.",
    date: '2026-11-01',
    minutes: 15,
  },
  {
    slug: 'release-record',
    title: "The release record, and the users I haven't met",
    dek: "Tower's release record follows a release from its draft to its outcome and writes every decision into git. What it's trying to fix, how it works, and why I keep a release's story in the GitOps repo. And an honest admission: Hangar has no users, so every part of it rests on assumptions about customers I've never met. Here they are, with how I'd test each one.",
    date: '2026-10-27',
    minutes: 13,
  },
  {
    slug: 'paving-the-cloud',
    title: 'Paving the cloud',
    dek: "Airframe can now hand an app a queue, a bucket or a managed PostgreSQL database on AWS or Azure, with the security already on. Why that's the point where a platform stops being a nicer way to talk to Kubernetes: what a paved road to a cloud resource is made of, why the missing field is the policy, why identity is the real road, and what's still open.",
    date: '2026-10-25',
    minutes: 10,
  },
  {
    slug: 'breaking-the-glass',
    title: 'Breaking the glass',
    dek: "Every platform team gets the pod exec finding, and every attempt to remove exec meets the same pushback. How I kept the capability in Tower and locked it down: a debug container instead of exec, no credential for anyone, a second person on production, six admission policies, a recording of every byte, and an honest grade of how secure it really is.",
    date: '2026-10-12',
    minutes: 14,
  },
  {
    slug: 'catalog-that-grows',
    title: 'A service catalog that grows with the company',
    dek: "Hangar is Kubernetes-native, but the people it serves don't all run on Kubernetes. In two days, its catalog learned to offer AWS Lambda functions, Azure Functions and three cloud deploy targets. Why an API in front of the cloud lets a catalog grow with a company, and how the architects' and security team's rules can live inside it as code.",
    date: '2026-10-05',
    minutes: 11,
  },
  {
    slug: 'why-testkube',
    title: 'Why Hangar runs its tests in Testkube',
    dek: "A proof of concept with a team of test engineers sold me on Testkube: tests as Kubernetes resources, parallel runs, any framework, and one place to see every result. How it works, why it fits an API-driven control plane, how Glidepath runs it today, and what the free tier taught me.",
    date: '2026-10-03',
    minutes: 10,
  },
  {
    slug: 'why-airframe',
    title: 'Why a platform still needs a service catalog',
    dek: "People and AI agents are going to be building software side by side for a long time. The service catalog is where the platform writes down what it offers, precisely enough for both. Why I think it matters more now than ever, where I'd push back on the usual version, and how I'd build one, starting with the developers.",
    date: '2026-09-30',
    minutes: 12,
  },
  {
    slug: 'building-airframe',
    title: 'Building Airframe: the start of my Crossplane journey',
    dek: "I'd wanted to try Crossplane on one small secret store. Instead I built a whole service catalog on it. What six weeks of Airframe taught me about readiness, API budgets, and what a composition means when it renders nothing.",
    date: '2026-09-30',
    minutes: 11,
    series: 'Building Airframe, part 1',
  },
  {
    slug: 'cost-of-the-platform',
    title: 'What Hangar costs, and where Crossplane stops',
    dek: "Forty-seven tools is a bill, not a feature. What it costs to run, what I'd cut for a smaller team, and the line I draw between things that should be reconciled and things that should just happen once.",
    date: '2026-09-28',
    minutes: 9,
  },
];
