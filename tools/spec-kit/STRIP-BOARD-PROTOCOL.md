# Strip Board protocol, v2 (2026-11-29)

v2 changes from v1: it cuts tokens. The owner said on 2026-11-29 that board checks were driving their token-limit hits. In v2:
- the per-check full listing is replaced by an events feed;
- closed strips move to an archive;
- narration goes to a Log tab.

## Pieces

The board is an Artifact page (assets/strip-board.html) published with `capabilities: {"db": {}}`. There is one long-lived board per program. Read and write it with the `ArtifactData` tool, and pin strip writes with `if_version`.

Collections:
- `strips`: one document per strip; the doc id is the strip id. It holds open and recently closed strips only.
- `archive`: closed strips older than about 7 days. Move them with a batch that sets the strip in `archive` and deletes it from `strips`, adding `archived: <iso>`. The page lazy-loads them in its Archive tab.
- `meta/board`: `{program, focus (one sentence), updated, session}`. `session` is set to "none (unwatched)" when no session owns the board.
- `events`: one document per owner write on the page: answer, done, note, needs-done, needs-note or new-strip. The fields are `{at, strip, what, by:"owner"}`. This is the agent's wake feed.
- `meta/board` also carries the status line:
  - `heartbeat`: real UTC, written on every check.
  - `running`: `[{what, strip, model, pr?, started}]`, one entry per subagent actually running.

  The page shows "Running: n agents". It shows a red "Stalled?" banner when nothing is running, W strips are queued, and the heartbeat is more than 1h old.
- `plan`: one document per spec series, `{id, title, order, spec_url, packages:[{id, title, state, wave?, pr?, strip?, note?}]}`.
  - Package state is one of live, merged, running, review, blocked, queued, later or dropped.
  - The page draws a segmented progress bar per series. Tap a series for its packages.
  - Update a package's entry whenever its state changes.
- `meta/waves`: `{waves:[{id, title, gate, packages:[ids], state}]}`, copied from the spec's waves table. The page draws one lane per wave, with its bar, its package chips and the gate.
- `log`: the running log, written by the agent and its subagents. The fields are `{at, strip, kind, text, detail?}`, and the doc id is `<yyyymmddThhmm>-<slug>`. Progress, findings and hand-back summaries go here, not into chat.

## Strip kinds

Ids never change and are never reused.

| Id | Kind | States |
|---|---|---|
| `A-n` | ask | open, answered or withdrawn |
| `Y-n` | yours (only the owner can do it) | open or done |
| `I-n` | issue | new, diagnosing, fix-open, known-limit, fixed or accepted |
| `W-n` | work | queued, running, review, blocked or done |
| `C-n` | change | merged, live or verified |
| `R-n` | unverified claim | open or closed |
| `O-n` | owner-added strip | open until it has a `reply` and has been converted |

Fields by kind:
- `A-n`: options, recommend, blocks, fallback and answer.
- `Y-n`: `kind` must be `yours`, and an open strip's `state` must be exactly `open`.
- `I-n`: always set `sev`.
- `C-n`: live, checked and unverified.

Common fields:
- title, body, `p` (1, 2 or 3), spec, links and updated.
- `now`: one line on what is happening.
- `next`: one line on what happens next.
- `needs`: `{action, cmd?, why, default?, since}`. Set it on ANY strip that is waiting on the owner, whatever its kind. The page lists every strip with an open `needs` under Needs you, oldest first. The owner closes it with Done or Note, which writes `needs.done_at` or `owner_note`.

The page shows a four-line top (now / needs / next) and folds the body and replies.

## Agent loop (cost rules)

1. **Session start.** Do one full `list` of `strips` and save it as the baseline. Say in one line how many items need the owner. Set `meta/board.session`.
2. **Recurring check.** A session-only cron runs every 30 minutes, at an off-minute. It does `list events` and compares the ids against a scratchpad file named `events-seen.txt`.
   - For each new event: `get` that one strip and act on it.
   - With no new events, it does nothing and writes nothing to chat.
   - The check NEVER lists `strips` in full.
   - Drop to every 10 minutes only while the owner is actively answering.
3. **Before acting on a strip an ask gates,** `get` that strip.
4. **Never ask only in chat.** Create an `A` strip, or set `needs` on the strip that is blocked. Owner-only steps get `needs` with the exact `cmd`.
5. **Chat:** at most six lines, covering what needs the owner, what broke and what went live, by strip id. Everything else goes in `log`.
6. **Subagents** end with the hand-back template below. The managing agent copies it into `log` (`detail`) and does not paste it into chat.
7. **Archive weekly:** move closed strips whose `updated` is more than 7 days old.
8. **If the owner answers in chat** ("A-7: b"), copy the answer onto the strip verbatim.

## Subagent hand-back template (at most 20 lines)

```
RESULT: done | partial | blocked
PRS: <url> (state, head sha, checks green Y/N)
LIVE: <where> | none
VERIFIED: <how>
NOT VERIFIED: <what>
OPEN THREADS: <bot or reviewer threads still unresolved> | none
NEEDS OWNER: <action + exact cmd> | none
NEXT: <one line>
```

## Specs

Specs use the Spec Sheet format (assets/SPEC-FORMAT.md and build_spec.py). Keep one `spec.md` per work package: split a spec that grows past about 400 lines, so a session reads only the package it is on.

## Who works a board

Only the session the owner started for that program works its board. Seeding a board does not mean taking on the work.
