# I-121: a person's answer starts the agent's next run

Status: approved by James on 2026-12-15 as written (A-48 on the Hangar architect's board). Not built yet. No shipped agent definition
may use the new trigger until the Clearance version that accepts it is pinned.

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

## How it works

| Question | Design |
|---|---|
| Same task and person | The new session is opened with the asking session's `task_id`, so `human.request.get` can read every earlier answer in the task. It runs as **the person who answered**, never as someone who is not there. That is the same person unless a colleague in the owner group answers. Before they confirm, the form shows a colleague the original input, because that text will run under their name. Group membership, the agent's hold and the rate limit are checked when the run starts, not only when the answer is given, because the sweep can start it later. Clearance then makes a new decision, as for pressing Run. |
| The asking session has ended | Today a question expires at its session's deadline (30 minutes for `app-provisioner`). With this trigger it expires after `keepFor` instead. The original input is saved with the question, so nothing is needed from the old session. It is deleted with the question, 30 days after that expires, as questions are today. If a person ended or froze that session, its questions close and no run starts. |
| One run per answer | A question takes one answer (already enforced). The start is claimed in the trigger ledger once per asking session, `answer:<session id>`, so several answers to one run also start one run, and the gateway writes the new session's id on that claim **before** it asks Clearance to open the session (the gateway already chooses the id). A retry or a restart therefore always looks for that one id: if the session exists it continues it, and if not it opens it under the same id. It never picks a second id. A sweep picks up an answer saved just before a crash. If the asking run is still going, it can read the answers itself. Reads are tracked per answer: the new run starts if that run ends with any answer unread, and does not start if it read them all. |
| Several open questions | The run starts once every question from the asking run is answered or expired, and at least one is answered. A question nobody answers therefore delays the start by `keepFor` at most. The new run gets all the questions and answers, with the unanswered ones marked. It acts as the person who gave the last answer. |
| Limit on rounds | There is one counter per task, shared by every session with that task id. Starting a run checks and raises it in the same database transaction as the claim. A session a person starts in the same task does not raise it and does not reset it. At `maxRounds` the answer is still saved, but no run starts, and the person is told to start it by hand. Each run keeps its own limits on time, tool calls, tokens and open PRs, so one person-started `app-provisioner` run and the runs its answers start come to at most 11 runs of 300,000 model tokens each, 3.3 million in all. Each further run a person starts by hand in the task adds its own limits to that. |

## What the new run is given

The original input unchanged, then the questions and answers, each marked as a reply from a named person. The answer is an input
from that person, like the text they type when they press Run. It gives the agent no new permissions, and "merged" is only a
claim: the agent calls `airframe.apply` again with the same spec, and that reads the real state from GitHub.

## What the person sees

The answer form says "Answering starts the agent again (round 3 of 10)". After answering, it says the run is waiting
(another question is open, or the asking run is still going), links to the new run once it starts, or says why none started: held,
limit reached, not allowed, or Clearance unreachable (retried by the sweep).

## What changes

- **Autopilot, Go gateway only** (the Python code is a frozen reference): the definition schema and its parser, the inbox
  (longer expiry, saved input, round, read time), the answer path, the ledger claim and sweep, metrics, docs. `app-provisioner` and `parachute` opt in.
- **Clearance:** its agent definition schema must accept the new trigger type, so this needs a Clearance release first. The
  decision needs no change: a person's `session.open` already accepts a task id. The new run's records carry the same task, so
  the flight log can show all rounds together.
- **Tower:** the text on the answer form, the original input for a colleague, and the link to the new run.

## Tests

- One answer starts one run: two answers at once, a retry, and a restart in every gap between the save, the claim, the open and the
  launch.
- A run that read one of two answers: a new run. One that read both: none.
- Two sessions in one task share the round limit, also when both start a run at once.
- An answer after the old session expired starts a run; after `keepFor`, or after a person ended the session, it does not.
- Two questions: the first answer starts nothing, the second starts one run; with one never answered, the run starts when it expires.
- A person who left the group, or a hold placed, between the answer and the start: no run.
- A colleague sees the original input, and their answer runs as them. Someone outside the group can neither answer nor start a run.
- Held agent, round limit, and a run that read its answer: no new run, and the person is told.
- Live: atc from one free-form prompt to the last merge, with nobody starting the agent by hand.

## Decisions (James took both recommendations, 2026-12-15)

1. **Who the new run acts as.** Recommended: the person who answered. The alternative, always the original person, would let a
   colleague's answer start work under someone else's name.
2. **Limits.** Recommended: 72 hours and 10 rounds, so at most 3.3 million model tokens for one `app-provisioner` run and the runs its answers start. A new app
   takes about five merges today.

## Until then

Both agents' instructions change to end with a question that says: merge this, then start the agent again with the same input.
