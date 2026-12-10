// The Autopilot walkthrough on hangarplatform.dev, recorded in the portal: the Autopilot app in Backstage's left nav,
// over the demo's Skyport data. The fleet's runs, a run the breaker froze, the parachute test as Clearance recorded it,
// an event-triggered run and its answer, the agent definitions and a profile, and where a new agent starts.
//
//   npm run record:autopilot              records to /tmp/autopilot-demo-rec
//   SHOTS=1 npm run record:autopilot      fast dry run, a screenshot per scene in /tmp/autopilot-shots
import { startRecording } from './lib.mjs';

const { page, wait, caption, chapter, hl: g, moveTo, clickEl, hover, typeInto, smoothScroll, scrollToEl, toTop, snap, open, go, finish } =
  await startRecording({ name: 'autopilot', accent: '#E8A33D' });

const run = (...texts) => texts.reduce((l, t) => l.filter({ hasText: t }), page.locator('tbody tr')).first();

await open('/autopilot?view=runs&run=s-research-boarding');

// ---- The fleet
chapter('The fleet');
await caption(`${g('Autopilot')} runs AI agents with bounded authority. Every run, and every call it makes, is on the record.`);
await hover(page.locator('nav a', { hasText: /^Autopilot$/ }).first());
await wait(4200);
await caption('Runs: what started each one, who it runs as, and what it has spent against its limits.');
await hover(page.getByText('Live runs', { exact: false }).first(), 0, 20);
await wait(3400);
await hover(run('t-research-boarding'));
await wait(2600);
await snap('runs');

// ---- A run that needs a person
chapter('A run that needs you');
await clickEl(run('t-explain-baggage'));
await wait(1400);
await caption('This one needs a person: alex’s cicd-explainer spent its whole model budget, and the breaker froze it.', true);
await hover(page.getByText('Breaker', { exact: true }).first(), 30, 10);
await wait(4600);
await snap('tripped');
await scrollToEl(page.getByText('Flight log', { exact: true }).first(), 140, 1400);
await caption('Its flight log ends on the refused model call. The breaker is a hard stop, not a warning.', true);
await wait(4400);
await toTop();
await clickEl(page.getByRole('button', { name: 'End session' }).first());
await wait(700);
await typeInto(page.getByLabel('Reason').first(), 'Budget spent; asking a narrower question');
await wait(500);
await clickEl(page.getByRole('button', { name: /Confirm end session/ }).first());
await wait(1600);
await caption('Ending it is an action like any other: recorded under my name, with my reason.', true);
await wait(4000);
await snap('ended');

// ---- The parachute test
chapter('The parachute test');
await clickEl(run('t-parachute', 'james'));
await wait(1400);
await caption('The parachute test: one sentence in Claude Code, a new Python app with four environments and a canary.', true);
await hover(page.getByText('Started by', { exact: false }).first(), 60, 20);
await wait(4800);
await caption('It ran from my own MCP client through the gateway. Clearance decided and recorded every tool call.', true);
await wait(4400);
await snap('parachute');
await scrollToEl(page.getByText('Flight log', { exact: true }).first(), 110, 1500);
await caption('A plan, then each step as a pull request. Two PRs, each merged by a person: the agent has no merge tool.', true);
await hover(page.getByText('PR opened', { exact: false }).first());
await wait(5000);
await hover(page.getByText('PR opened', { exact: false }).nth(1));
await wait(3000);
await snap('parachute-log');

// ---- Triggered by an event
chapter('Triggered by an event');
await toTop();
await clickEl(run('t-triage-flight'));
await wait(1400);
await caption('No one started this run. A failed flight-api build did, and the agent ran as its own identity.', true);
await hover(page.getByText('Started by', { exact: false }).first(), 60, 20);
await wait(4600);
await snap('triage');
const result = page.getByText('Result', { exact: true }).first();
if (await result.count()) await scrollToEl(result, 110, 1500);
await caption('Its answer: what failed, why, and the one fix it opened for a person to review.', true);
await wait(5400);
await snap('triage-result');

// ---- Agents
chapter('Agents are definitions');
await toTop();
await go('Agents');
await caption('Every agent is a definition in git: its shape, tier ceiling, tools, scope and limits.', true);
await wait(4200);
await hover(page.getByText('parachute', { exact: true }).first());
await wait(1600);
await snap('agents');
await clickEl(page.getByText('parachute', { exact: true }).first());
await wait(1500);
await caption('parachute may read freely, but its only write is airframe.apply, and only for the parachute app.', true);
await hover(page.getByText('Authority', { exact: true }).first(), 0, 60);
await wait(4800);
await snap('profile');
await hover(page.getByText('Denied calls, 30 days', { exact: false }).first(), 0, 20);
await caption('When sam pointed it at baggage-api, rule R023 refused the call. The refusal is on the record too.', true);
await wait(4800);
await scrollToEl(page.getByText('Limits per run', { exact: true }).first(), 110, 1400);
await caption('Limits per run sit beside what runs really use, so a ceiling is a choice, not a guess.', true);
await wait(4400);
await snap('limits');

// ---- New agent
chapter('A new agent');
await toTop();
await go('New agent');
await caption('A new agent starts here. The definition writes itself as you choose, and nothing runs until a person merges the PR.', true);
await wait(3000);
await smoothScroll(520, 2000);
await wait(3400);
await snap('new');
await toTop();
await caption(`AI agents with bounded authority, and every action on the record. That is ${g('Autopilot')}.`, true);
await wait(5200);
await snap('end');
await finish();
