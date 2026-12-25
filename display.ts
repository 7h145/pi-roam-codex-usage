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

// Use the browser's local clock, but not its date ordering or 12/24-hour preference.
export function localTimestamp(date: Date) {
	const two = (n: number) => String(n).padStart(2, "0");
	const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
	return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

export const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function resetLabel(remainingMs: number) {
	if (remainingMs <= 0) return "Reset due";
	if (remainingMs > DAY) return `Resets in ${Math.round((remainingMs / DAY) * 10) / 10}d`;
	if (remainingMs > 90 * MINUTE) return `Resets in ${Math.round((remainingMs / HOUR) * 10) / 10}h`;
	return `Resets in ${Math.ceil(remainingMs / MINUTE)}m`;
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
		resetMs: resetAt * 1000,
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
