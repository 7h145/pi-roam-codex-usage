import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	allow,
	constant,
	BACKGROUND_CONTEXT as context,
	defineFacet,
	idOf,
	sessionOf,
} from "@earendil-works/pi-roam/v1";
import {
	DEFAULT_PROMPT_CACHE,
	ModelProvider,
	NO_CONFIG,
	type ProviderId,
	type ProviderTypeId,
} from "@earendil-works/pi-roam/v1/providers";
import { thingInterface, thingServer, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { ids, owner, Place, ROOT_CONVERSATION, testPlugin, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { Codex, Usage } from "../own.ts";

// Stand in for a conversation and its provider. Roam still enforces the real
// provider's ticks on the person, the session's agents and the server.
function fixture(selected: () => ProviderId, authorize: () => Promise<{ auth: { apiKey: string } }>) {
	return defineFacet((host) => {
		workspaceServer(host, Place, { making: async () => ({ private: false }) });
		host.serve(
			ConversationChoice,
			() => ({
				model: constant({ provider: selected(), model: ids.model("example"), thinking: "medium" }),
				name: constant(null),
				archived: constant(false),
			}),
			{ admit: () => constant(allow({})) },
		);
		thingInterface(host, ModelProvider, { restrict: true });
		const unused = async () => {
			throw new Error("unexpected provider call");
		};
		thingServer(host, Codex!, {
			implement: () => ({
				info: constant({
					providerType: "openai-codex" as ProviderTypeId,
					providerName: "Codex",
					method: "oauth",
					status: "signedIn",
					catalog: { kind: "listed" },
				}),
				models: constant({ rows: [], moreAfter: false }),
				modelsRefreshedAt: constant({ kind: "none" }),
				source: constant({ kind: "stored" }),
				problem: constant(null),
				promptCache: constant(DEFAULT_PROMPT_CACHE),
				config: () =>
					constant({
						connection: {},
						headers: [],
						models: [],
						modelOverrides: {},
						problems: [],
						revision: NO_CONFIG,
					}),
				authorize,
				signInAgain: unused,
				refreshModels: unused,
				setPromptCache: unused,
				model: unused,
				setConnection: unused,
				setHeader: unused,
				setModel: unused,
				setOverride: unused,
				replaceConfig: unused,
				signInAt: unused,
			}),
		});
	});
}

it("uses the selected provider only while the session's agents have Use", async (t) => {
	let selected: ProviderId;
	const claims = { "https://api.openai.com/auth": { chatgpt_account_id: "fixture" } };
	const apiKey = `fixture.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.fixture`;
	const authorize = t.mock.fn(async () => ({ auth: { apiKey } }));
	const request = t.mock.method(globalThis, "fetch", async () =>
		Response.json({
			rate_limit: { primary_window: { used_percent: 37, limit_window_seconds: 18000, reset_at: 1900000000 } },
		}),
	);
	const root = fileURLToPath(new URL("../", import.meta.url));
	const stub = { name: "pi.providers", facet: fixture(() => selected, authorize) };
	const test = await testPlugin(root, { kind: "server", stubs: [stub] }, context);
	try {
		const store = await thingsStore(test.host, context);
		const principal = await owner(test, context);
		const by = { kind: "plugin", plugin: ids.plugin("test.maker") } as const;
		const workspace = await store.makeWorkspace(
			{ workspace: store.pi, name: "example", kind: Place.name, input: {}, by },
			context,
		);
		const session = sessionOf(workspace);
		const thing = await store.make({ kind: Codex!.name, name: "fake", workspace, input: {}, by }, context);
		selected = idOf(Codex!, { thing, kind: Codex!.name })!;
		const params = { session, conversation: ROOT_CONVERSATION };
		const refresh = () =>
			test.root(async (ctx) => (await ctx.get(Usage, params)).refresh({}, ctx), context, { principal });
		const party = { kind: "agent", session } as const;
		await store.setRole({ workspace, party, role: "editor", source: by, by }, context);
		assert.deepEqual(await refresh(), [{ used: 37, seconds: 18000, resetAt: 1900000000 }]);
		await store.setRole({ workspace, party, role: "none", source: by, by }, context);
		assert.deepEqual(await refresh(), []);
		assert.equal(authorize.mock.callCount(), 1);
		assert.equal(request.mock.callCount(), 1);
		assert.deepEqual(test.errors, []);
	} finally {
		await test.close(context);
	}
});
