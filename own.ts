import { arr, int, method, num, obj, Server, SessionId, type Static } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { builtInKindOf } from "@earendil-works/pi-roam/v1/providers";
import { codexUsage } from "./plugin.ts";

export const Codex = builtInKindOf("openai-codex");

// Only these numbers cross to the page. No windows means usage is unavailable, not zero.
const UsageWindow = obj({ seconds: int({ min: 1 }), used: num({ min: 0 }), resetAt: int({ min: 0 }) });
export type UsageWindow = Static<typeof UsageWindow>;

export const Usage = codexUsage.remote("usage", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: { refresh: method(obj({}), arr(UsageWindow)) },
});
