// The audit-trail kind on the server: its entries, a value per trail that the base stores, versions and retires
// with the trail, plus the entries other tools append to the audit file (~/.config/pi/hyp-audit/events.jsonl), and what
// a trail is for one caller (the things layer admits; nothing here checks a caller).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { arr, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { AuditEntry, type Entry, TrailKind } from "./contract.ts";
import { auditTrailPlugin } from "./plugin.ts";

/** A trail's entries: none until the first record. */
const Entries = auditTrailPlugin.thingValue(TrailKind, "entries", {
	version: 1,
	schema: arr(AuditEntry),
	empty: [],
});

/** The hash of the entry before the first. */
export const GENESIS = "0".repeat(64);

/** The chain's hash for one entry: sha256 over prev and the entry's own fields. */
export function hashOf(prev: string, e: Omit<Entry, "prev" | "hash">): string {
	const body = [prev, e.seq, e.at, e.actor, e.action, e.subject, e.detail].join("\n");
	return createHash("sha256").update(body).digest("hex");
}

/** Where other tools (record.py, the WEMA neuralOSd skill) append chained entries: one JSON object per line. */
export function auditFile(): string {
	return process.env.OLU_AUDIT_EVENTS ?? join(homedir(), ".config", "pi", "hyp-audit", "events.jsonl");
}

/** The audit file's entries, as they are written (an unreadable line or file is kept as a broken entry). */
export function externalEntries(): Entry[] {
	let text = "";
	try {
		text = readFileSync(auditFile(), "utf8");
	} catch (e) {
		// A missing audit file is simply empty; any other read failure is reported as a broken entry rather than
		// silently verifying an unreadable trail as intact.
		if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
		return [
			{
				seq: 1,
				at: 0,
				actor: "",
				action: "(unreadable audit file)",
				subject: "",
				detail: String(e instanceof Error ? e.message : "").slice(0, 200),
				prev: "",
				hash: "",
			},
		];
	}
	// A UTF-8 BOM on the first line would otherwise turn a valid JSON entry into an unreadable one.
	if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
	const rows: Entry[] = [];
	for (const line of text.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (trimmed === "") continue;
		const seq = rows.length + 1;
		try {
			const parsed = JSON.parse(trimmed) as unknown;
			if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
			const j = parsed as Record<string, unknown>;
			// Keep every field inside the schema (finite integers and strings). A malformed number still breaks the
			// chain in verifyChain, but feed() stays serializable instead of emitting NaN/null.
			const rawSeq = Number(j.seq ?? seq);
			const rawAt = Number(j.at ?? 0);
			rows.push({
				seq: Number.isInteger(rawSeq) ? rawSeq : seq,
				at: Number.isFinite(rawAt) ? Math.trunc(rawAt) : 0,
				actor: String(j.actor ?? ""),
				action: String(j.action ?? ""),
				subject: String(j.subject ?? ""),
				detail: String(j.detail ?? ""),
				prev: String(j.prev ?? ""),
				hash: String(j.hash ?? ""),
			});
		} catch {
			rows.push({
				seq,
				at: 0,
				actor: "",
				action: "(unreadable line)",
				subject: "",
				detail: "",
				prev: "",
				hash: "",
			});
		}
	}
	return rows;
}

/** Whether a chain is intact: every seq in order from 1, prev the one before's hash, hash the one computed. */
export function verifyChain(rows: readonly Entry[]): { ok: boolean; brokenAt?: number } {
	let prev = GENESIS;
	for (let i = 0; i < rows.length; i++) {
		const row = rows[i]!;
		if (row.seq !== i + 1 || row.prev !== prev || row.hash !== hashOf(prev, row)) {
			return { ok: false, brokenAt: row.seq };
		}
		prev = row.hash;
	}
	return { ok: true };
}

export default defineFacet((host) => {
	thingServer(host, TrailKind, {
		values: [Entries],
		implement: ({ thing, self }) => {
			const entries = Entries.at(self, thing);
			const list = () => entries.value.value as Entry[];
			return {
				entries: () => entries.value,
				record: async ({ action, subject, detail, actor }, ctx) => {
					const clean = (s: string | undefined) =>
						String(s ?? "")
							.replace(/[\p{Cc}\p{Cs}]/gu, " ")
							.replace(/\s+/g, " ")
							.trim();
					const cleanAction = clean(action);
					if (cleanAction === "") throw new Error("hyp.audit-trail: action cannot be blank");
					let written: Entry | undefined;
					await entries.update((cur) => {
						const rows = cur as Entry[];
						const last = rows[rows.length - 1];
						const prev = last?.hash ?? GENESIS;
						const who = clean(actor);
						const base = {
							seq: (last?.seq ?? 0) + 1,
							at: Date.now(),
							actor: who !== "" ? who : "agent",
							action: cleanAction,
							subject: clean(subject),
							detail: clean(detail),
						};
						written = { ...base, prev, hash: hashOf(prev, base) };
						return [...rows, written];
					}, ctx);
					if (written === undefined) throw new Error("hyp.audit-trail: the entry was not written");
					return written;
				},
				verify: async () => {
					const own = list();
					const ext = externalEntries();
					const count = own.length + ext.length;
					const a = verifyChain(own);
					if (!a.ok) return { ok: false, count, brokenAt: a.brokenAt };
					const b = verifyChain(ext);
					if (!b.ok) return { ok: false, count, brokenAt: b.brokenAt };
					return { ok: true, count };
				},
				feed: async () => {
					const rows = [...list(), ...externalEntries()];
					return rows.sort((x, y) => x.at - y.at || x.seq - y.seq);
				},
			};
		},
	});
});
