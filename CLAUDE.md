# hangar

The home repository of Hangar: design docs, the website (hangarplatform.dev), the brand, specs and plans, and the
spec kit. It holds no platform code; the products live in their own repositories (glidepath, tower, airframe,
apron, autopilot, backstage, hangar-infra and the two Crossplane providers).

Hangar is an internal developer platform: a Crossplane control plane, Argo CD/GitOps delivery, a Backstage portal
(the Tower plugin plus the backstage app), the Glidepath CI/CD engine, Apron (installs it onto clusters), Airframe
(XRDs, compositions and the app chart) and Autopilot (bounded AI agent workloads).

## Layout

- `docs/` design docs and decisions, one folder per product; mkdocs nav in `mkdocs.yml`. Older design docs keep
  pre-rebrand names on purpose (see README).
- `web/` the Astro site; it pulls Hangar's docs and the other products' docs at build time (`web/README.md`).
- `specs/` build specs (`specs/<name>/spec.md`) and working plans (`specs/plans/`); format in `specs/README.md`.
- `tools/` `airframe-scorecard/`, `diagrams/`, `library/`, `observe-audit/`,
  `zero-to-running/`, `tower-demo/`.
- `brand/` marks and brand files.

## Build, test, lint

- Site: `cd web && npm ci && npm run build` (`npm run dev` serves on :4321). There is no test or lint script.
- Spec page: `python3 <agent-kit>/skills/spec-workflow/assets/build_spec.py specs/<name>/spec.md <out.html>`, with a
  checkout of [agent-kit](https://github.com/jfillman/agent-kit).
- CI is one workflow, `.github/workflows/pages.yml`: `npm ci` and `npm run build` in `web/` on pull requests and
  pushes that touch `web/`, `docs/`, `brand/` or the workflow, plus a nightly run. Nothing else is checked in CI.

## Releases and versioning

No versions are cut. A push to `main` that touches those paths builds the site and deploys it to GitHub Pages; the
nightly run picks up doc changes made in the other product repositories. The repository has no tags.

## Rules

- Work from an approved spec (its status line says `approved` and gives the date). If your task does not trace to
  one, or the spec does not answer a question you need answered, stop and ask: open an issue in this repository
  labelled `needs-architect` with the question, what you checked and what you would do if you had to choose.
  Decisions that belong to the owner are labelled `needs-james`.
- One task, one pull request. Branch from `main`, never push to `main`, do not merge your own pull request. Follow
  CONTRIBUTING.md, including the sign-off where it asks for it (`git commit -s`).
- No hardcoded cluster names or GitHub owners in code or config: they are configuration.
- Clearance is a separate product. Use it only through its published images, charts, APIs and clients, at a pinned
  version. Never vendor its code or rely on an unpublished detail. Needing a change there goes to the architect.
- Say what is true: done means demonstrated by the acceptance criteria. Name checks you skipped or that fail, and
  separate what you verified from what you assume.
- This repository is public: no account ids, bucket names, real identifiers or business reasoning in files, commit
  messages, pull request text or issues.

## Gotchas

- Everything under `docs/` (except `archive`, `drafts`, `brand` and three home-lab runbooks) is published on the
  public site, so a doc is a public statement. `specs/` is outside `docs/` and is not published.
- Fix another product's page in that product's repo, not here: `web/` reads those docs from their own repos.
- `web/scripts/sync-docs.mjs` swaps the lab's cluster names for "dev" and "prod" in published docs; do not rely on it
  to hide real names.
- `specs/README.md` says built spec HTML is published, not committed.
