// The plugin's texts people read: its ticks' labels, its kind's and view's titles, its buttons and fields.

import { auditTrailPlugin } from "./plugin.ts";

export const messages = auditTrailPlugin.messages({
	en: {
		kindTitle: "Audit trail",
		view: "Trail",
		tickRead: "Read",
		tickWrite: "Record",
		record: "Record entry",
		verify: "Verify chain",
		ok: "Chain intact",
		broken: "Chain broken at entry",
		empty: "No entries yet.",
		action: "Action",
		subject: "Subject",
		detail: "Detail",
	},
	de: {
		kindTitle: "Prüfpfad",
		view: "Pfad",
		tickRead: "Lesen",
		tickWrite: "Erfassen",
		record: "Eintrag erfassen",
		verify: "Kette prüfen",
		ok: "Kette unversehrt",
		broken: "Kette gebrochen bei Eintrag",
		empty: "Noch keine Einträge.",
		action: "Aktion",
		subject: "Betreff",
		detail: "Einzelheit",
	},
});
