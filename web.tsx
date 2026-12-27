// The trail on the page: the kind's title and icon, its one view (the whole trail — entries recorded here and those
// appended to the audit file — newest first, a Record form for those who may write, a Verify chain button for those who
// may read), its texts.
import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ErrorLine,
	type ThingViewProps,
	thingPage,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { type Entry, TrailKind, TrailView } from "./contract.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	thingPage(self, TrailKind, {
		title: messages.message("kindTitle"),
		icon: AddIcon,
		views: [
			{ id: TrailView, title: messages.message("view"), area: "main", component: TrailScreen, read: ["entries"] },
		],
	});
	self.contribute(Translations, messages.translations);
});

/** A trail: the whole trail newest first, Record for those who may write, Verify chain for those who may read. */
function TrailScreen({ held }: ThingViewProps<typeof TrailKind, ["entries"]>) {
	const entries = held.data.entries;
	const read = held.can.read;
	const write = held.can.write;
	const action = useAction(held);
	const { t } = useMessages(messages);
	const [verdict, setVerdict] = useState<string | null>(null);
	const [what, setWhat] = useState("");
	const [subject, setSubject] = useState("");
	const [detail, setDetail] = useState("");
	// The whole trail (this trail's entries and the audit file's), loaded through `feed` on mount and after a record.
	const [whole, setWhole] = useState<Entry[] | null>(null);
	const load = async () => {
		if (read === undefined) return;
		const answer = await action.overlap((ctx) => read.feed({}, ctx));
		if (answer.kind === "done") setWhole(answer.value);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: load once when the read tick is there
	useEffect(() => {
		void load();
	}, []);
	const rows = [...(whole ?? entries)].reverse();
	return (
		<Stack gap="small">
			<Text data-audit-count={rows.length}>{rows.length}</Text>
			{write !== undefined && (
				<Stack gap="small">
					<input
						data-audit-action
						aria-label={t("action")}
						maxLength={200}
						placeholder={t("action")}
						value={what}
						onChange={(e) => setWhat(e.currentTarget.value)}
					/>
					<input
						data-audit-subject
						aria-label={t("subject")}
						maxLength={200}
						placeholder={t("subject")}
						value={subject}
						onChange={(e) => setSubject(e.currentTarget.value)}
					/>
					<input
						data-audit-detail
						aria-label={t("detail")}
						maxLength={2000}
						placeholder={t("detail")}
						value={detail}
						onChange={(e) => setDetail(e.currentTarget.value)}
					/>
					<Button
						data-audit-record
						pending={action.pending}
						disabled={what.trim() === ""}
						onClick={async () => {
							const answer = await action.run((ctx) =>
								write.record({ action: what.trim(), subject, detail }, ctx),
							);
							if (answer.kind === "done") {
								setWhat("");
								setSubject("");
								setDetail("");
								// A previous verdict was for the old chain. Drop it and fall back to the live entries while
								// the combined feed reloads, so a failed feed never hides the entry that was just recorded.
								setVerdict(null);
								setWhole(null);
								await load();
							}
						}}
					>
						{t("record")}
					</Button>
				</Stack>
			)}
			{read !== undefined && (
				<Button
					data-audit-verify
					pending={action.pending}
					onClick={async () => {
						const answer = await action.run((ctx) => read.verify({}, ctx));
						if (answer.kind === "done") {
							const v = answer.value;
							setVerdict(v.ok ? t("ok") : `${t("broken")} ${v.brokenAt ?? ""}`.trim());
						} else {
							setVerdict(null);
						}
					}}
				>
					{t("verify")}
				</Button>
			)}
			{verdict !== null && <Text data-audit-verdict>{verdict}</Text>}
			{rows.length === 0 && <Text>{t("empty")}</Text>}
			{rows.map((e, i) => (
				<Text key={`${i}-${e.at}-${e.seq}-${e.hash.slice(0, 6)}`} data-audit-entry={e.seq}>
					{`${e.seq}. [${e.actor}] ${e.action}${e.subject ? ` — ${e.subject}` : ""}${e.detail ? ` — ${e.detail}` : ""}`}
				</Text>
			))}
			<ErrorLine text={action.error} />
		</Stack>
	);
}
