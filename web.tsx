import { defineFacet } from "@earendil-works/pi-roam/v1";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { type Held, locatedThing, useAction, useHeld, useLocate, useMe } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useEffect, useRef, useState } from "react";
import { display } from "./display.ts";
import { Codex, Usage, type UsageWindow } from "./own.ts";
import { codexUsage } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "footer", part: codexUsage.id("meter"), component: Footer });
});

function Footer({ where: { session, conversation } }: ComposerButtonProps) {
	const me = useMe();
	const params = me?.kind === "person" && me.owner && session && conversation ? { session, conversation } : undefined;
	const choice = useHeld(ConversationChoice, params, ["model"] as const);
	const provider = choice.kind === "ready" ? choice.held.data.model?.provider : undefined;
	const location = useLocate(session && provider ? { kind: "thing", workspace: session, thing: provider } : undefined);
	const active = Codex && locatedThing(location)?.kind === Codex.name;
	const usage = useHeld(Usage, active ? params : undefined, [] as const);
	if (usage.kind !== "ready") return null;
	// Never render a late result in a different conversation or for a different provider.
	return <Meter key={`${session}:${conversation}:${provider}`} usage={usage.held} />;
}

const INTERVAL = 5 * 60_000;
const MIN_FOCUS_INTERVAL = 60_000;

function Meter({ usage }: { usage: Held<typeof Usage> }) {
	const [windows, setWindows] = useState<readonly UsageWindow[]>();
	const inFlight = useRef(false);
	const lastAttempt = useRef(0);
	const { run, pending } = useAction(usage);
	const refresh = useCallback(async () => {
		if (document.hidden || inFlight.current) return;
		inFlight.current = true;
		lastAttempt.current = Date.now();
		const result = await run((ctx) => usage.plain.refresh({}, ctx));
		inFlight.current = false;
		if (result.kind !== "busy") setWindows(result.kind === "done" ? result.value : []);
	}, [run, usage]);

	useEffect(() => {
		void refresh();
		const timer = setInterval(refresh, INTERVAL);
		// Catch up when returning to a hidden tab without polling on every quick tab switch.
		const onVisible = () => {
			if (Date.now() - lastAttempt.current >= MIN_FOCUS_INTERVAL) void refresh();
		};
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [refresh]);

	if (!windows) return null;
	const { labels, detail, tone } = display(windows);
	return (
		<button
			type="button"
			disabled={pending}
			title={`${detail}\nClick to refresh`}
			aria-label={`${detail}. Refresh Codex usage`}
			onClick={refresh}
			style={{
				// Roam inserts footer parts first. Its built-in figures push the row's end to the right.
				order: 1,
				flex: "none",
				font: "var(--semantic-typography-ui-tertiary)",
				letterSpacing: "var(--semantic-typography-ui-tertiary-letter-spacing)",
				fontVariantNumeric: "tabular-nums",
				color: `var(--semantic-color-text-${tone})`,
				whiteSpace: "nowrap",
				border: 0,
				background: "none",
				paddingBlock: 0,
				paddingInline: "var(--semantic-dimension-space-control-padding-inline-small)",
				cursor: pending ? "wait" : "pointer",
			}}
		>
			C {labels.length === 0 && "?"}
			{labels.map(({ period, percent }, index) => (
				<span key={period}>
					{index > 0 && " · "}
					{period}
					<span style={{ fontSize: "50%" }}> </span>
					{percent}
				</span>
			))}
		</button>
	);
}
