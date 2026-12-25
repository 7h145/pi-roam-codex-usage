import type { UsageWindow } from "./own.ts";

function duration(seconds: number): string {
	if (seconds === 604800) return "W";
	if (seconds % 3600 === 0) return `${seconds / 3600}h`;
	if (seconds % 60 === 0) return `${seconds / 60}m`;
	return `${seconds}s`;
}

export function display(windows: readonly UsageWindow[]) {
	if (!windows.length) return { labels: [], detail: "Codex usage unavailable", tone: "warning" };
	const labels = [];
	const details = ["Codex subscription usage"];
	let peak = 0;
	for (const { seconds, used, resetAt } of windows) {
		const period = duration(seconds);
		const percent = `${Math.round(used * 10) / 10}%`;
		labels.push({ period, percent });
		const reset = new Date(resetAt * 1000).toLocaleString();
		details.push(`${period === "W" ? "Week" : period}: ${percent} used, resets ${reset}`);
		peak = Math.max(peak, used);
	}
	return {
		labels,
		detail: details.join("\n"),
		tone: peak > 90 ? "negative" : peak > 70 ? "warning" : "secondary",
	};
}
