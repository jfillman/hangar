# Portal demo harness (Clearance and Autopilot)

This records the two walkthroughs of the portal's own left-nav apps: Clearance (on the unlisted
hangarplatform.dev/clearance/how-it-works/) and Autopilot (on /autopilot/). It runs the real Backstage plugin
source from the `backstage` repo (`plugins/clearance`, `plugins/autopilot`) and the pinned `@jfillman/clearance-ui`
in a small Vite app, inside the portal's sidebar and dark theme. Every API answer is invented data about the
Skyport demo apps (flight-api, boarding-api, baggage-api, checkin-api, and parachute for Autopilot) across dev
and prod. No cluster, gateway, Clearance core or Backstage backend is involved.

## Pieces

- `prepare.sh`: copies the two plugins and the app's brand and theme modules from a backstage checkout into
  `./vendor`, and the clearance-ui source at the tag the backstage app pins (`git archive`). `vendor/VERSION`
  records both. `vendor/` is not committed.
- `main.tsx`, `nav.tsx`: the Backstage API providers (discovery, fetch, identity, config and stubs) and a copy of
  the app's sidebar, with routes `/clearance` and `/autopilot`.
- `mock/fetch.ts`: routes `/api/clearance/*` to the fixtures; anything unknown logs `[demo] unmocked`.
- `mock/fixtures.ts`: the Clearance world (changes, records, attestations, policy, coverage, the map). The held
  baggage-api change is stateful: clearing it records an outcome after 3 s and an attestation after 6 s.
- `mock/autopilot.ts`: the Autopilot world (agent definitions adapted from `autopilot/agents`, sessions, flight
  logs, results, a human request). Ending a session records it.
- `lib.mjs`: the recorder (cursor, captions, chapters, `SHOTS=1` dry runs, `PACE`).
- `record-clearance.mjs`, `record-autopilot.mjs`: the scripted tours.
- `encode.sh <name> "<poster caption>"`: MP4, WebM and poster under `web/public/media/`, and `<name>-chapters.json`.

## Re-recording

```sh
npm install --legacy-peer-deps
BACKSTAGE=/path/to/backstage CLEARANCE_UI=/path/to/clearance-ui sh prepare.sh
npm run dev                              # leave running on :5174
SHOTS=1 npm run record:clearance         # dry run: stills in /tmp/clearance-shots, no video
npm run record:clearance                 # about two and a half minutes; PACE scales the pauses
npm run record:autopilot                 # about two minutes
sh encode.sh clearance "Clearance"       # needs ffmpeg with libx264 and libvpx
sh encode.sh autopilot "Autopilot"
```

Copy the chapter times from the JSON files into the `walkthrough` arrays in
`web/src/pages/clearance/how-it-works.astro` and `web/src/pages/autopilot.astro`.

Playwright's video recorder looks for its own ffmpeg build. In a cloud session, point `PLAYWRIGHT_BROWSERS_PATH`
at a folder holding a symlink to the installed chromium and an `ffmpeg-<rev>/ffmpeg-linux` wrapper that execs the
system ffmpeg.

When a plugin adds a view or an endpoint, run the dry run and look for `[demo] unmocked` in the console.
