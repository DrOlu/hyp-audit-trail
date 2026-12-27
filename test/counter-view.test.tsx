// The trail's view on page stand-ins (/v1/testing/page): it draws the entries, Verify chain answers on the page, and
// with no tick left the trail is not available.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { PageView, usePageView } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { type Entry, TrailKind, TrailView } from "../contract.ts";
import trailWeb from "../web.tsx";

const pi = ids.workspace("pi");
const trail = ids.thing("t1", TrailKind);
const ROWS: Entry[] = [
	{
		seq: 1,
		at: 1,
		actor: "agent",
		action: "ask",
		subject: "chinook",
		detail: "total revenue",
		prev: "0".repeat(64),
		hash: "a".repeat(64),
	},
	{
		seq: 2,
		at: 2,
		actor: "agent",
		action: "answer",
		subject: "chinook",
		detail: "2328.6",
		prev: "a".repeat(64),
		hash: "b".repeat(64),
	},
];

function Page() {
	return <PageView current page={usePageView()} />;
}

let page: PageStandIns;
beforeEach(async () => {
	const entries = standInValue<Entry[]>(ROWS);
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				things: [{ thing: trail, kind: TrailKind.name, name: "Audit trail", ticks: ["read", "write"] }],
			},
			serve: [
				standIn(TrailKind, ({ self }) => ({
					entries: () => entries.watch(self),
					record: async () => ROWS[0]!,
					verify: async () => ({ ok: true, count: ROWS.length }),
					feed: async () => ROWS,
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: "hyp.audit-trail", facet: trailWeb }],
			address: `/w/${pi}/t/${trail}?view=${TrailView}`,
		},
		context,
	);
	page.render(<Page />);
});
afterEach(() => page.close(context));

it("draws the entries, verifies the chain, and is gone without a tick", async () => {
	await page.screen.findByText("2");
	await page.screen.findByText(/answer/);
	await page.user.click(await page.screen.findByRole("button", { name: "Verify chain" }));
	await page.screen.findByText("Chain intact");
	page.behavior.setTicks(trail, []);
	await waitFor(() => assert.ok(page.screen.queryByText("Chain intact") === null));
	assert.deepEqual(page.errors, []);
});

it("clears a previous verdict when a new entry is recorded", async () => {
	await page.screen.findByText("2");
	await page.user.click(await page.screen.findByRole("button", { name: "Verify chain" }));
	await page.screen.findByText("Chain intact");
	const action = await page.screen.findByPlaceholderText("Action");
	await page.user.type(action, "note");
	await page.user.click(await page.screen.findByRole("button", { name: "Record entry" }));
	await waitFor(() => assert.ok(page.screen.queryByText("Chain intact") === null));
	assert.equal((action as HTMLInputElement).value, "");
	assert.deepEqual(page.errors, []);
});
