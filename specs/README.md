# Specs and plans

Build specifications and working plans for the Hangar program, kept here so they are versioned.

| Path | What |
|---|---|
| `clearance-autopilot/spec.md` | Clearance & Autopilot Build Specification |
| `clearance-cloud/spec.md` | Moved to a private repository (pointer only); earlier versions are in git history |
| `argo-rollouts-1-11/spec.md` | Argo Rollouts 1.11 Upgrade and Follow-ons: Build Specification |
| `clearance-web-ui/spec.md` | Clearance standalone web UI spec (replaced; a pointer) |
| `hangar-hardening/spec.md` | Hangar Hardening Build Specification: security, operations, contracts, live verification |
| `plans/` | Plans, package cards, reviews and design notes written during the build |

Each `spec.md` is a Spec Sheet source. Build the page with [agent-kit](https://github.com/jfillman/agent-kit), which needs Python 3 and `markdown-it-py`:

    git clone https://github.com/jfillman/agent-kit.git ../agent-kit
    python3 ../agent-kit/skills/spec-workflow/assets/build_spec.py specs/<name>/spec.md <out.html>

The format is described in [`SPEC-FORMAT.md`](https://github.com/jfillman/agent-kit/blob/main/skills/spec-workflow/assets/SPEC-FORMAT.md). Built HTML is
published, not committed. This directory sits outside `docs/` on purpose: it is not part of the documentation site.

Evidence packets are not kept here. This repository is public: no account ids, bucket names or other real
identifiers in these files.
