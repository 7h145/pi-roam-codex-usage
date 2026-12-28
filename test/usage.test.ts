import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { it } from "node:test";
import { display, localTimestamp, resetLabel } from "../display.ts";
import { fetchUsage } from "../usage.ts";

function credential(account: string) {
	const claims = { "https://api.openai.com/auth": { chatgpt_account_id: account } };
	return `fixture.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.fixture`;
}

const signal = new AbortController().signal;
const token = credential("sample");
const primary = { used_percent: 37.14, limit_window_seconds: 18_000, reset_at: 1_900_000_000 };
const weekly = { ...primary, used_percent: 2, limit_window_seconds: 604_800 };

it("uses the fixed HTTPS endpoint and the current OAuth account, returning only the three numeric fields", async () => {
	for (const account of ["one", "two"]) {
		const login = credential(account);
		const result = await fetchUsage(login, signal, async (url, options) => {
			assert.equal(url, "https://chatgpt.com/backend-api/wham/usage");
			assert.equal(options?.redirect, "error");
			assert.equal(options.signal, signal);
			const headers = new Headers(options.headers);
			assert.equal(headers.get("Authorization"), `Bearer ${login}`);
			assert.equal(headers.get("ChatGPT-Account-Id"), account);
			assert.equal(headers.get("Originator"), "pi-roam-codex-usage");
			return Response.json({
				account,
				plan_type: "example",
				rate_limit: { primary_window: { ...primary, extra: "private" }, secondary_window: weekly },
			});
		});
		assert.deepEqual(result, [
			{ seconds: 18_000, used: 37.14, resetAt: primary.reset_at },
			{ seconds: 604_800, used: 2, resetAt: weekly.reset_at },
		]);
		assert.deepEqual(
			display(result).readings.map(({ period, percent, free }) => [period, percent, free]),
			[
				["5h", "37.1%", "62.9%"],
				["W", "2%", "98%"],
			],
		);
	}
});

it("makes no request for an unusable credential", async () => {
	let sent = 0;
	for (const login of ["not-a-token", "x.bad.x", credential(""), credential("bad\r\nheader")]) {
		await fetchUsage(login, signal, async () => {
			sent++;
			return Response.json({});
		});
	}
	assert.equal(sent, 0);
});

it("allows a single window, including zero usage", async () => {
	const windows = await fetchUsage(token, signal, async () =>
		Response.json({
			rate_limit: { primary_window: null, secondary_window: { ...weekly, used_percent: 0 } },
		}),
	);
	const { readings } = display(windows);
	assert.equal(readings.length, 1);
	assert.equal(readings[0].period, "W");
	assert.equal(readings[0].percent, "0%");
	assert.equal(readings[0].free, "100%");
});

it("refuses the whole reading if a window is malformed", async () => {
	for (const bad of [
		{ used_percent: -1 },
		{ used_percent: "90" },
		{ limit_window_seconds: 0 },
		{ reset_at: 0.1 },
		{ reset_at: 9e12 },
	]) {
		const windows = await fetchUsage(token, signal, async () =>
			Response.json({
				rate_limit: { primary_window: primary, secondary_window: { ...weekly, ...bad } },
			}),
		);
		assert.deepEqual(windows, []);
	}
});

it("does not return server errors, invalid data or request details", async () => {
	for (const reply of [
		new Response(token, { status: 401 }),
		new Response("not JSON"),
		Response.json({}),
		Response.json({ rate_limit: {} }),
	]) {
		assert.deepEqual(await fetchUsage(token, signal, async () => reply), []);
	}
	const failure = await fetchUsage(token, signal, async () => {
		throw new Error(token);
	});
	assert.deepEqual(failure, []);
});

it("uses local calendar fields and a zero-padded 24-hour clock without seconds", () => {
	assert.equal(localTimestamp(new Date(2026, 11, 25, 18, 30, 59)), "2026-12-25 18:30");
	assert.equal(localTimestamp(new Date(2027, 0, 3, 0, 5)), "2027-01-03 00:05");
});

it("selects reset units before rounding and never counts down past zero", () => {
	const minute = 60_000;
	const hour = 60 * minute;
	assert.equal(resetLabel(60 * hour), "Resets in 2.5d");
	assert.equal(resetLabel(24 * hour + 1), "Resets in 1d");
	assert.equal(resetLabel(24 * hour), "Resets in 24h");
	assert.equal(resetLabel(90 * minute + 1), "Resets in 1.5h");
	assert.equal(resetLabel(90 * minute), "Resets in 90m");
	assert.equal(resetLabel(75 * minute + 1), "Resets in 76m");
	assert.equal(resetLabel(1), "Resets in 1m");
	assert.equal(resetLabel(0), "Reset due");
	assert.equal(resetLabel(-minute), "Reset due");
});

it("rounds the allowance once and never shows negative free capacity", () => {
	const reading = (used: number) => display([{ seconds: 18000, used, resetAt: 0 }]).readings[0];
	assert.equal(reading(12.25).percent, "12.3%");
	assert.equal(reading(12.25).free, "87.7%");
	assert.equal(reading(101).free, "0%");
});

it("warns above 70% and marks danger above 90% in either window", () => {
	const tone = (used: number) =>
		display([
			{ seconds: 18000, used: 1, resetAt: 0 },
			{ seconds: 604800, used, resetAt: 0 },
		]).tone;
	assert.equal(tone(70), "secondary");
	assert.equal(tone(71), "warning");
	assert.equal(tone(90), "warning");
	assert.equal(tone(91), "negative");
});
