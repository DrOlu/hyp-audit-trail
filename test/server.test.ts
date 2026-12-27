// The audit-trail kind on the server: Write records and the entries follow, the chain verifies; Read alone reads and
// verifies and cannot record; entries other tools append to the audit file join the trail and their chain is verified.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { type Entry, TrailKind } from "../contract.ts";
import { auditTrailPlugin } from "../plugin.ts";
import trailServer, { GENESIS, hashOf } from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof TrailKind>;
beforeEach(async () => {
	// Keep each test's external audit file its own: the real trail must not leak in.
	process.env.OLU_AUDIT_EVENTS = join(mkdtempSync(join(tmpdir(), "hyp-audit-test-")), "events.jsonl");
	k = await kindServer({ name: auditTrailPlugin.name, root: ROOT, server: trailServer }, TrailKind, context);
});
afterEach(() => {
	delete process.env.OLU_AUDIT_EVENTS;
	k.close();
});

it("records two entries for a Participant (Write) and verifies the chain", async () => {
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "participant");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		await ref.record!({ action: "ask", subject: "chinook" }, ctx);
		await ref.record!({ action: "answer", subject: "chinook", detail: "2328.6" }, ctx);
		await until(ref.entries!, (rows) => rows.length === 2, within("the entries", ctx));
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, true);
		assert.equal(v.count, 2);
	});
});

it("lets a Viewer read the empty trail and verify, not record", async () => {
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		assert.equal(ref.record, undefined);
		await until(ref.entries!, (rows) => rows.length === 0, within("the entries", ctx));
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, true);
		assert.equal(v.count, 0);
	});
});

/** Two chained entries, as record.py writes them. */
function chained(): Entry[] {
	const one = {
		seq: 1,
		at: 1000,
		actor: "agent",
		action: "wema.ask",
		subject: "WEMA-HQ-AIOP3/remita-instance",
		detail: "how many users",
	};
	const e1: Entry = { ...one, prev: GENESIS, hash: hashOf(GENESIS, one) };
	const two = {
		seq: 2,
		at: 2000,
		actor: "agent",
		action: "wema.ask",
		subject: "WEMA-HQ-AIOP/nginx-lb",
		detail: "nginx lb status",
	};
	const e2: Entry = { ...two, prev: e1.hash, hash: hashOf(e1.hash, two) };
	return [e1, e2];
}

it("joins the entries other tools append to the audit file and verifies their chain", async () => {
	const dir = mkdtempSync(join(tmpdir(), "hyp-audit-"));
	const file = join(dir, "events.jsonl");
	const rows = chained();
	writeFileSync(file, `${rows.map((e) => JSON.stringify(e)).join("\n")}\n`);
	process.env.OLU_AUDIT_EVENTS = file;
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const feed = await ref.feed!({}, ctx);
		assert.equal(feed.length, 2);
		assert.equal(feed[1]!.subject, "WEMA-HQ-AIOP/nginx-lb");
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, true);
		assert.equal(v.count, 2);
	});
});

it("reports a broken audit file chain", async () => {
	const dir = mkdtempSync(join(tmpdir(), "hyp-audit-"));
	const file = join(dir, "events.jsonl");
	const rows = chained();
	// Tamper: change the second entry's detail so its hash no longer matches.
	rows[1] = { ...rows[1]!, detail: "tampered" };
	writeFileSync(file, `${rows.map((e) => JSON.stringify(e)).join("\n")}\n`);
	process.env.OLU_AUDIT_EVENTS = file;
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, false);
		assert.equal(v.brokenAt, 2);
	});
});

it("records agent as the actor when the actor is blank", async () => {
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "participant");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const e = await ref.record!({ action: "ask", actor: "   " }, ctx);
		assert.equal(e.actor, "agent");
	});
});

it("marks an unreadable audit file line broken and shows it in the feed", async () => {
	const dir = mkdtempSync(join(tmpdir(), "hyp-audit-"));
	const file = join(dir, "events.jsonl");
	writeFileSync(file, "not json at all\n");
	process.env.OLU_AUDIT_EVENTS = file;
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, false);
		assert.equal(v.brokenAt, 1);
		const feed = await ref.feed!({}, ctx);
		assert.equal(feed[0]?.action, "(unreadable line)");
	});
});

it("rejects a whitespace-only action and records a one-line, hashed entry", async () => {
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "participant");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		await assert.rejects(() => ref.record!({ action: "   " }, ctx), /action cannot be blank/);
		const e = await ref.record!({ action: "  ask\nnow ", detail: "line one\nline two\tvalue" }, ctx);
		assert.equal(e.action, "ask now");
		assert.equal(e.detail, "line one line two value");
		await until(ref.entries!, (rows) => rows.length === 1, within("the entries", ctx));
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, true);
		assert.equal(v.count, 1);
	});
});

it("reports an unreadable audit path as broken instead of treating it as an empty trail", async () => {
	process.env.OLU_AUDIT_EVENTS = mkdtempSync(join(tmpdir(), "hyp-audit-dir-"));
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, false);
		assert.equal(v.brokenAt, 1);
		const feed = await ref.feed!({}, ctx);
		assert.equal(feed[0]?.action, "(unreadable audit file)");
	});
});

it("keeps malformed external numbers schema-safe and still reports the chain broken", async () => {
	const dir = mkdtempSync(join(tmpdir(), "hyp-audit-num-"));
	const file = join(dir, "events.jsonl");
	writeFileSync(
		file,
		`${JSON.stringify({ seq: "not-a-number", at: "bad", actor: "a", action: "x", subject: "", detail: "", prev: "", hash: "" })}\n`,
	);
	process.env.OLU_AUDIT_EVENTS = file;
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const feed = await ref.feed!({}, ctx);
		assert.equal(feed[0]?.seq, 1);
		assert.equal(feed[0]?.at, 0);
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, false);
		assert.equal(v.brokenAt, 1);
	});
});

it("reads an external audit file with a UTF-8 BOM and rejects a non-object line", async () => {
	const dir = mkdtempSync(join(tmpdir(), "hyp-audit-bom-"));
	const file = join(dir, "events.jsonl");
	const rows = chained();
	writeFileSync(file, `\ufeff${rows.map((e) => JSON.stringify(e)).join("\n")}\n`);
	process.env.OLU_AUDIT_EVENTS = file;
	const ann = await k.person("Ann");
	const trail = await k.thingIn(k.pi);
	await k.role(k.pi, trail, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, true);
		assert.equal(v.count, 2);
	});
	writeFileSync(file, `${JSON.stringify(rows[0])}\n[1,2,3]\n`);
	await k.holding(ann, k.pi, trail, async (ref, ctx) => {
		const v = await ref.verify!({}, ctx);
		assert.equal(v.ok, false);
		assert.equal(v.brokenAt, 2);
	});
});
