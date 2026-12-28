// Server only. Based on https://github.com/7h145/pi-codex-usage (MIT).
import { Buffer } from "node:buffer";
import type { UsageWindow } from "./own.ts";

const MAX_DATE_SECONDS = 8.64e12; // JavaScript Date supports up to 100 million days.
const ENDPOINT = "https://chatgpt.com/backend-api/wham/usage";

function record(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

// This is a routing hint from Roam's own OAuth credential, not an authorization check.
function accountOf(token: string): string | undefined {
	const parts = token.split(".");
	if (parts.length !== 3) return;
	const claims: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
	const auth = record(claims) && claims["https://api.openai.com/auth"];
	const id = record(auth) && auth.chatgpt_account_id;
	if (typeof id === "string" && /^[\x21-\x7e]+$/.test(id)) return id;
}

function windowsOf(payload: unknown): UsageWindow[] {
	if (!record(payload) || !record(payload.rate_limit)) return [];
	const result: UsageWindow[] = [];
	for (const key of ["primary_window", "secondary_window"]) {
		const entry = payload.rate_limit[key];
		if (entry == null) continue;
		// Never silently omit a broken window: it might be the one that's exhausted.
		if (!record(entry)) return [];
		const { limit_window_seconds: seconds, used_percent: used, reset_at: resetAt } = entry;
		if (typeof seconds !== "number" || !Number.isSafeInteger(seconds) || seconds < 1) return [];
		if (typeof used !== "number" || !Number.isFinite(used * 10) || used < 0) return [];
		if (typeof resetAt !== "number" || !Number.isSafeInteger(resetAt) || resetAt < 0 || resetAt > MAX_DATE_SECONDS)
			return [];
		result.push({ seconds, used, resetAt });
	}
	return result;
}

export async function fetchUsage(token: string, signal: AbortSignal, request = fetch): Promise<UsageWindow[]> {
	try {
		const account = accountOf(token);
		if (!account) return [];
		const response = await request(ENDPOINT, {
			signal,
			redirect: "error",
			headers: {
				Authorization: `Bearer ${token}`,
				"ChatGPT-Account-Id": account,
				Accept: "application/json",
				Originator: "pi-roam-codex-usage",
			},
		});
		if (!response.ok) {
			await response.body?.cancel();
			return [];
		}
		return windowsOf(await response.json());
	} catch {
		// Errors can contain the token, account, request headers or response body.
		return [];
	}
}
