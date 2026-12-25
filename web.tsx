import { Meter } from "@earendil-works/elanor-react";
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Held,
	locatedThing,
	Popover,
	useAction,
	useComponent,
	useHeld,
	useLocate,
	useMe,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { ProviderMark } from "@earendil-works/pi-roam/v1/web/providers";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useEffect, useRef, useState } from "react";
import { display, localTimestamp, MINUTE, type Reading, resetLabel } from "./display.ts";
import { Codex, Usage, type UsageWindow } from "./own.ts";
import { codexUsage } from "./plugin.ts";
import styles from "./web.module.css";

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
	return <UsageMeter key={`${session}:${conversation}:${provider}`} usage={usage.held} />;
}

const INTERVAL = 5 * MINUTE;
const MIN_FOCUS_INTERVAL = MINUTE;

function UsageMeter({ usage }: { usage: Held<typeof Usage> }) {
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

	const popup = usePopup();
	const Mark = useComponent(ProviderMark);
	if (!windows) return null;
	const { readings, tone } = display(windows);
	const summary = readings.map(({ name, percent }) => `${name}: ${percent} used`).join(", ");
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				aria-label={summary ? `Codex usage, ${summary}` : "Codex usage unavailable"}
				className={styles.trigger}
				style={{ color: `var(--semantic-color-text-${tone})` }}
				onClick={() => {
					if (!popup.open) void refresh();
				}}
			>
				{Mark && Codex ? (
					<span className={styles.mark}>
						<Mark kind={Codex.name} size="var(--semantic-dimension-size-x-small)" />
					</span>
				) : (
					"C"
				)}{" "}
				{readings.length === 0 && "?"}
				{readings.map(({ period, percent }, index) => (
					<span key={period}>
						{index > 0 && " · "}
						{period}
						<span style={{ fontSize: "50%" }}> </span>
						{percent}
					</span>
				))}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="end" side="top" sideOffset={4}>
					<Popover.Popup aria-busy={pending}>
						{readings.length === 0 && (
							<>
								<Popover.Title>Codex usage</Popover.Title>
								<Popover.Description>
									{pending ? "Checking usage…" : "Usage unavailable. Reopen to retry."}
								</Popover.Description>
							</>
						)}
						{readings.map((reading, index) => (
							<WindowDetail key={reading.period} reading={reading} first={index === 0} />
						))}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

function WindowDetail({ reading, first }: { reading: Reading; first: boolean }) {
	const Heading = first ? Popover.Title : "h3";
	return (
		<section className={styles.window}>
			<header>
				<Heading>Codex · {reading.name}</Heading>
				<span>{reading.percent} used</span>
			</header>
			<Meter.Root aria-hidden value={Math.min(100, reading.used)}>
				<Meter.Track className={styles.track}>
					<Meter.Indicator className={styles.fill} />
				</Meter.Track>
			</Meter.Root>
			<dl>
				<dt>Free</dt>
				<dd>{reading.free}</dd>
				<ResetRow key={reading.resetMs} resetMs={reading.resetMs} />
			</dl>
		</section>
	);
}

function ResetRow({ resetMs }: { resetMs: number }) {
	const [now, setNow] = useState(Date.now);
	const remaining = resetMs - now;
	useEffect(() => {
		if (remaining <= 0) return;
		// Tick at the reset's minute boundaries, not one minute after the popover opened.
		const timer = setTimeout(() => setNow(Date.now()), remaining % MINUTE || MINUTE);
		return () => clearTimeout(timer);
	}, [remaining]);
	return (
		<>
			<dt>{resetLabel(remaining)}</dt>
			<dd>{localTimestamp(new Date(resetMs))}</dd>
		</>
	);
}
