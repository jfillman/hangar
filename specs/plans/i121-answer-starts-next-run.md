# I-121: a person's answer starts the agent's next run

Status: design, for the Hangar architect's review and James's approval. Nothing is built. 2026-12-15.

## Problem

`app-provisioner` opens a pull request, asks the person to merge it with `human.request`, checks once and ends. People answer
in minutes or hours, and `human.request.get` does not wait, so the answer is never read. On the atc test this happened in runs
1 and 2, and each next step needed someone to start the agent by hand.

## Proposal

An agent can opt in to being started again when its question is answered. The new run belongs to the same task, gets the
original request plus the question and the answer, and checks the state of the world itself. The merge is not a trigger.

```yaml
triggers:
  - type: manual
  - type: answer        # new; only for task agents that have human.request
    keepFor: 72h        # how long a question can be answered after it was asked (at most 7d)
    maxRounds: 10       # runs started by answers in one task (at most 20)
```

A definition without this trigger behaves as it does today.

## The four questions

| Question | Design |
|---|---|
| Same task and person | The new session is opened with the asking session's `task_id`, so `human.request.get` can read every earlier answer in the task. It runs as **the person who answered**, never as someone who is not there. That is the same person unless a colleague in the owner group answers. Their start goes through the same checks as pressing Run: owner group or admin, the agent's hold, the rate limit, and a new Clearance decision. |
| The asking session has ended | Today a question expires at its session's deadline (30 minutes for `app-provisioner`). With this trigger it expires after `keepFor` instead. The original input is saved with the question, so nothing is needed from the old session. If a person ended or froze that session, its questions close and no run starts. |
| One run per answer | A question takes one answer (already enforced). The start is claimed in the trigger ledger under `answer:<request id>`, and the new session is recorded on that claim, so a retry or a gateway restart finds the first run instead of making a second. A sweep picks up an answer saved just before a crash. If the asking run is still going, it can read the answer itself; the new run starts only if that run ends without reading it. With several questions open, the last answer starts the run. |
| Limit on rounds | The round number is kept with the question and goes up by one per started run. At `maxRounds` the answer is still saved, but no run starts, and the person is told to start it by hand. Each run keeps its own limits on time, tool calls, tokens and open PRs, so a task can use at most `maxRounds` + 1 times those. |

## What the new run is given

The original input unchanged, then the question and the answer, marked as a reply from a named person. The answer is an input
from that person, like the text they type when they press Run. It gives the agent no new permissions, and "merged" is only a
claim: the agent calls `airframe.apply` again with the same spec, and that reads the real state from GitHub.

## What the person sees

The answer form says "Answering starts the agent again (round 3 of 10)". After answering, it links to the new run, or says why
none started: held, limit reached, not allowed, or Clearance unreachable (retried by the sweep).

## What changes

- **Autopilot:** the definition schema and its parsers, the inbox (longer expiry, saved input, round, read time), the answer
  path, the ledger claim and sweep, metrics, docs. `app-provisioner` and `parachute` opt in.
- **Clearance:** its agent definition schema must accept the new trigger type, so this needs a Clearance release first. The
  decision needs no change: a person's `session.open` already accepts a task id. The new run's records carry the same task, so
  the flight log can show all rounds together.
- **Tower:** the text on the answer form and the link to the new run.

## Tests

- One answer starts one run: two answers at once, a retry, and a restart between the save and the start.
- An answer after the old session expired starts a run; after `keepFor`, or after a person ended the session, it does not.
- A colleague's answer runs as the colleague. Someone outside the group can neither answer nor start a run.
- Held agent, round limit, and a run that read its answer: no new run, and the person is told.
- Live: atc from one free-form prompt to the last merge, with nobody starting the agent by hand.

## Decisions for James

1. **Who the new run acts as.** Recommended: the person who answered. The alternative, always the original person, would let a
   colleague's answer start work under someone else's name.
2. **Limits.** Recommended: 72 hours and 10 rounds. A new app takes about five merges today.

## Until then

Both agents' instructions change to end with a question that says: merge this, then start the agent again with the same input.
