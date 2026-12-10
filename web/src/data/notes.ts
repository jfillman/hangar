// Field notes: shorter, looser posts than the Architecture essays. Tools I like, things I've learned, work
// outside Hangar. Newest first.
export type Note = { slug: string; title: string; dek: string; date: string; minutes: number; tags?: string[] };

export const notes: Note[] = [
  {
    slug: 'open-doors',
    title: 'Opening the hangar doors',
    dek: "Every Hangar repository is now open source under the Apache 2.0 license. Public was never quite the same as open: what changed in November, why Apache 2.0, and which pieces I'd most like to see turn up in other people's platforms.",
    date: '2026-12-10',
    minutes: 3,
    tags: ['Open source', 'Hangar'],
  },
  {
    slug: 'chasing-squirrels',
    title: 'Chasing squirrels',
    dek: "A walk in the woods with Riley, a Stoic line from a podcast, and a conversation with ChatGPT about living in accordance with reality. On accepting what's in front of you, and what nine years of watching my dog chase squirrels he'll never catch has taught me about the chase.",
    date: '2026-10-13',
    minutes: 6,
    tags: ['Life', 'Philosophy'],
  },
  {
    slug: 'origin',
    title: 'How Hangar started, and what AI taught me along the way',
    dek: "Two projects at once: rebuild my home lab into a real platform, and learn to build with AI while doing it. Five mockups, a Star Trek replicator moment, a name that changed jobs, and the token bills I didn't see coming. Plus the lessons I'd pass on first: how to manage your sessions, and how to use memory.",
    date: '2026-10-02',
    minutes: 10,
    tags: ['Hangar', 'AI'],
  },
  {
    slug: 'diagram-design',
    title: 'A shout-out to diagram-design',
    dek: "Every diagram on this site was drawn by an AI agent using one skill, Cathryn Lavery's diagram-design. What it is, why it works, and how Hangar uses it.",
    date: '2026-10-02',
    minutes: 3,
    tags: ['Open source', 'Diagrams'],
  },
  {
    slug: 'radar',
    title: 'A shout-out to Radar, and what I added to it',
    dek: "Radar is the Kubernetes UI I'd been waiting for. Here's who built it, what Skyhook offers alongside it, and the Tekton and Argo Rollouts features I added while learning to build with AI.",
    date: '2026-09-30',
    minutes: 5,
    tags: ['Open source', 'Kubernetes UI'],
  },
];
