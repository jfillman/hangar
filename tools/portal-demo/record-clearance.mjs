// The Clearance walkthrough on hangarplatform.dev/clearance/, recorded in the portal: the Clearance app in Backstage's
// left nav, over the demo's Skyport data. A held tier 3 change cleared by an outside approver, its signed attestation,
// Autopilot's agents on the evidence chain, a policy dry run, an out-of-band change resolved on Coverage, and the Map.
//
//   npm run record:clearance              records to /tmp/clearance-demo-rec
//   SHOTS=1 npm run record:clearance      fast dry run, a screenshot per scene in /tmp/clearance-shots
import { startRecording } from './lib.mjs';

const { page, SHOTS, wait, caption, chapter, hl: g, moveTo, clickEl, hover, typeInto, smoothScroll, scrollToEl, toTop, snap, open, go, finish } =
  await startRecording({ name: 'clearance', accent: '#5FAE84' });

await open('/clearance?view=clearances');
// ---- The deployment gate
chapter('A change held for people');
await caption(`${g('Clearance')} decides whether a change may reach production, and keeps the proof.`);
await hover(page.locator('nav a', { hasText: /^Clearance$/ }).first());
await wait(3600);
await caption('It lives in the portal, beside Tower and Autopilot, in the left nav.');
await wait(3000);
await caption('Tiers 0 and 1 clear by policy. Tiers 2 and 3 wait for people.');
await hover(page.getByText('Changes in 24 h, by tier', { exact: false }).first(), 0, 40);
await wait(3600);
await snap('clearances');
await clickEl(page.getByRole('button', { name: 'All', exact: true }).first());
await wait(900);
const row = page.locator('tbody').getByText('baggage-api', { exact: true }).first();
await hover(row);
await caption('baggage-api adds a database secret, so it is tier 3: an owner and someone outside the team must both clear it.');
await wait(4600);
await clickEl(row);
await wait(1500);
await scrollToEl(page.getByLabel('Change detail'), 70, 1200);
await hover(page.getByText('Why this tier').first(), 40, 10);
await caption('Clearance tiers the rendered manifests, not the PR title: the Secret sets the tier.', true);
await wait(4200);
await snap('detail');
await hover(page.getByText('Approvals').first(), 40, 10);
await caption('Alex cleared it as owner. It still needs one person from platform-admins. Never the proposer, never twice.', true);
await wait(4600);
await scrollToEl(page.getByLabel('Change history'), 90, 1300);
await caption('Every step is a record on a hash-chained evidence log.', true);
await wait(3800);
await snap('history');
await scrollToEl(page.getByLabel('Change detail'), 70, 1100);
await caption('I am in platform-admins, so I can be the outside approver.', true);
await hover(page.getByRole('button', { name: 'Clear as you' }));
await wait(3000);
await clickEl(page.getByRole('button', { name: 'Clear as you' }));
await wait(1800);
await caption('Cleared. The gate opens and Argo CD syncs exactly the tree that was cleared.', true);
await wait(4200);
await snap('cleared');
await scrollToEl(page.getByLabel('Change history'), 90, 1300);
await caption('The history now waits on the deploy’s outcome. Clearance signs only what was applied as cleared.', true);
await wait(5200);
await snap('waiting');

// ---- Attestations
chapter('Signed and logged');
if (SHOTS) await page.waitForTimeout(6500);
await toTop();
await caption('A few seconds later the deploy reports back, and the core signs it.', true);
await go('Attestations');
await wait(2400);
await hover(page.getByText('chg-baggage-api-212').first());
await caption('A keyless signature, logged in Rekor: anyone can verify the release without trusting me.', true);
await wait(4600);
await snap('attestations');
await clickEl(page.getByText('chg-baggage-api-212').first());
await wait(1800);
await caption('Open it for the statement, the change it binds and the command to verify it offline.', true);
await smoothScroll(420, 1600);
await wait(4600);
await snap('attestation-detail');

// ---- Evidence: agents
chapter('Agents on the record');
await toTop();
await go('Evidence');
await caption('The same boundary holds for AI agents. Every Autopilot tool call is decided and recorded.', true);
await hover(page.getByText('app-provisioner').nth(2), 0, 0);
await wait(4200);
await caption('app-provisioner stood up checkin-api: a plan, then each step as a pull request for a person to merge.', true);
await hover(page.getByText('PR opened', { exact: false }).first().or(page.getByText('airframe.apply').nth(1)));
await wait(4600);
await snap('evidence');
const denied = page.getByText('deny R023').first();
await hover(denied);
await caption('parachute is only allowed to touch the parachute app. When it reached for baggage-api, rule R023 refused it.', true);
await wait(5000);
await clickEl(denied);
await wait(1400);
await scrollToEl(page.getByLabel('Record detail'), 90, 1200);
await caption('The refusal is evidence too, chained to the record before it.', true);
await wait(4000);
await snap('evidence-detail');

// ---- Policy
chapter('Ask the policy');
await toTop();
await go('Policy');
await caption('Policy is code, and anyone can ask what it would decide.', true);
await wait(2600);
const agentSel = page.locator('select:has(option[value="parachute"])').first();
const toolSel = page.locator('select:has(option[value="airframe.apply"])').first();
await clickEl(agentSel, 300);
await agentSel.selectOption('parachute');
await wait(500);
await clickEl(toolSel, 300);
await toolSel.selectOption('airframe.apply');
await wait(500);
await typeInto(page.locator('textarea').first(), '{"spec": {"app": "baggage-api"}}');
await wait(600);
await clickEl(page.getByRole('button', { name: 'Run dry run' }));
await wait(1500);
await caption('A dry run of the real rules: denied by R023, with the hint the agent would get. Nothing is recorded.', true);
await wait(5200);
await snap('policy');

// ---- Coverage
chapter('What the gates did not see');
await toTop();
await go('Coverage');
await caption('Gates only see what goes through them. Observers watch the clusters for everything else.', true);
await hover(page.getByText('Health by scope and day').first(), 0, 60);
await wait(4400);
await snap('coverage');
const oob = page.getByText('deployment/boarding-api-prod/boarding-api').first();
await scrollToEl(oob, 360, 1200);
await hover(oob);
await caption('Someone scaled boarding-api by hand. It is never hidden: it stays an open exception until an admin resolves it.', true);
await wait(5000);
await clickEl(page.getByRole('button', { name: /Show details for out-of-band/ }).first());
await wait(1400);
await snap('coverage-open');
const adopt = page.getByRole('button', { name: 'Adopt', exact: true }).first();
if (await adopt.count()) {
  await scrollToEl(adopt, 300, 1000);
  await clickEl(adopt);
  await typeInto(page.getByLabel('Note'), 'Holiday traffic. boarding-api#152 puts the new floor in git.');
  await wait(500);
  await clickEl(page.getByRole('button', { name: /Review resolution/ }));
  await wait(1200);
  await caption('The resolution is a new record under my name. The exception itself stays in the chain.', true);
  await wait(2800);
  await clickEl(page.getByRole('button', { name: 'Record resolution' }));
  await wait(3400);
  await snap('resolved');
}

// ---- Map
chapter('The map');
await toTop();
await go('Map');
await caption('And the map: every gate, every protected target and every observer, on one page.', true);
await wait(4400);
await hover(page.locator('svg text', { hasText: 'Tool call gate' }).first());
await caption('Glidepath guards pull requests, Argo CD guards the sync, the Autopilot gateway guards every tool call.', true);
await wait(5200);
await snap('map');
await hover(page.getByText('Needs attention').first(), 0, 80);
await caption('What needs a person comes first.', true);
await wait(3400);

// ---- Close
await go('Clearances');
await caption(`Every change cleared by the right people. Every action on the record. That is ${g('Clearance')}.`, true);
await wait(5200);
await snap('end');
await caption('');
await wait(800);

await finish();
