// The audit-trail kind (`hyp.audit-trail.trail`): an append-only, hash-chained list of entries. Read sees the entries
// (the ones recorded here and those appended to the audit file by other tools — the WEMA neuralOSd skill does) and
// may verify the chain; Write appends an entry here (`record`). An Editor of a place may make a trail there.
import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	method,
	obj,
	opt,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { auditTrailPlugin } from "./plugin.ts";

/** A trail's one view (`hyp.audit-trail.trail`). */
export const TrailView = auditTrailPlugin.view("trail");

/** One audit entry. `hash` chains it to the entry before (`prev`, the hash of the one before; 64 zeros for the first). */
export const AuditEntry = obj({
	seq: int(),
	at: int(),
	actor: str(),
	action: str(),
	subject: str(),
	detail: str(),
	prev: str(),
	hash: str(),
});

/** One entry, as a value. */
export type Entry = Static<typeof AuditEntry>;

/** What `verify` answers: whether the chain is intact, how many entries, and the seq of the first broken entry. */
export const TrailVerify = obj({ ok: bool(), count: int(), brokenAt: opt(int()) });

/** An audit trail: its entries and the methods that append and verify them. */
export const TrailKind = auditTrailPlugin.thing("trail", {
	version: 1,
	make: { atLeast: editor },
	state: { entries: arr(AuditEntry) },
	methods: {
		/** Appends one entry to the trail; answers the entry written. */
		record: method(
			obj({
				action: str({ min: 1, max: 200 }),
				subject: opt(str({ max: 200 })),
				detail: opt(str({ max: 2000 })),
				actor: opt(str({ max: 120 })),
			}),
			AuditEntry,
		),
		/** Re-hashes the whole chain; answers whether it is intact. */
		verify: method(obj({}), TrailVerify),
		/** The whole trail: the entries recorded here and those of the audit file, oldest first. */
		feed: method(obj({}), arr(AuditEntry)),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["entries", "verify", "feed"], atLeast: viewer },
		write: { label: messages.message("tickWrite"), gives: ["read", "record"], atLeast: participant },
	},
});

/** A trail's id. */
export type TrailId = IdOf<typeof TrailKind>;
/** A trail's id's schema (see `TrailId`). */
export const TrailId = str<TrailId>();
