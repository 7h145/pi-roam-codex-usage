import type { UsageWindow } from "./own.ts";

function duration(seconds: number) {
	if (seconds === 604800) return { period: "W", name: "1 week" };
	if (seconds % 3600 === 0) return units(seconds / 3600, "hour");
	if (seconds % 60 === 0) return units(seconds / 60, "minute");
	return units(seconds, "second");
}

function units(count: number, unit: "hour" | "minute" | "second") {
	return { period: `${count}${unit[0]}`, name: `${count} ${unit}${count === 1 ? "" : "s"}` };
}

export type Reading = ReturnType<typeof reading>;

function reading({ seconds, used, resetAt }: UsageWindow) {
	// Round once so Used and Free add up even on a half-tenth boundary.
	const tenths = Math.round(used * 10);
	return {
		...duration(seconds),
		used,
		percent: `${tenths / 10}%`,
		free: `${Math.max(0, 1000 - tenths) / 10}%`,
		reset: new Date(resetAt * 1000).toLocaleString(),
	};
}

export function display(windows: readonly UsageWindow[]) {
	if (!windows.length) return { readings: [], tone: "warning" };
	const peak = Math.max(...windows.map(({ used }) => used));
	return {
		readings: windows.map(reading),
		tone: peak > 90 ? "negative" : peak > 70 ? "warning" : "secondary",
	};
}
