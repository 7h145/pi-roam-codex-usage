import assert from "node:assert/strict";
import { it } from "node:test";
import { allow, constant, BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { builtInKindOf } from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { ids, ROOT_CONVERSATION } from "@earendil-works/pi-roam/v1/testing";
import { pageStandIns, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { useRegistry } from "@earendil-works/pi-roam/v1/web";
import { ComposerParts } from "@earendil-works/pi-roam/v1/web/transcript";
import { waitFor } from "@testing-library/dom";
import { Codex, Usage } from "../own.ts";
import { codexUsage } from "../plugin.ts";
import web from "../web.tsx";

const session = ids.session("example");
const where = { session, workspace: session, conversation: ROOT_CONVERSATION };

function FooterSlot() {
	const part = useRegistry(ComposerParts)?.get(codexUsage.id("meter"))?.value;
	if (part?.slot !== "footer") return null;
	return <part.component where={where} insert={() => {}} focus={() => {}} />;
}

it("shows the Codex footer, refreshes on click and hides on switching to OpenAI", async () => {
	const codex = ids.thing("codex", Codex!);
	const other = ids.thing("other", builtInKindOf("openai")!);
	const model = standInValue<ModelChoice>({ provider: codex, model: ids.model("example"), thinking: "medium" });
	let calls = 0;
	const page = await pageStandIns(
		{
			as: { person: ids.person("owner"), name: "Owner", owner: true },
			tree: {
				workspace: session,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				things: [
					{ thing: codex, kind: Codex!.name, name: "Codex", ticks: ["read", "manage"] },
					{ thing: other, kind: builtInKindOf("openai")!.name, name: "OpenAI", ticks: ["read", "manage"] },
				],
			},
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: codexUsage.name, facet: web }],
			serve: [
				{
					serve(host) {
						const admit = () => constant(allow({}));
						host.serve(
							ConversationChoice,
							(_params, _principal, _admitted, self) => ({
								model: model.watch(self),
								name: constant(null),
								archived: constant(false),
							}),
							{ admit },
						);
						host.serve(
							Usage,
							() => ({
								refresh: async () => {
									if (++calls > 1) return [];
									return [
										{ seconds: 18000, used: 37, resetAt: 1900000000 },
										{ seconds: 604800, used: 2, resetAt: 1900000000 },
									];
								},
							}),
							{ admit },
						);
					},
				},
			],
		},
		context,
	);
	try {
		page.render(<FooterSlot />);
		const meter = await page.screen.findByRole("button", { name: /Refresh Codex usage/ });
		assert.equal(meter.textContent, "C 5h 37% · W 2%");
		assert.equal(meter.style.order, "1");
		const gaps = [...meter.querySelectorAll("span")].filter((span) => span.textContent === " ");
		assert.deepEqual(
			gaps.map((gap) => gap.style.fontSize),
			["50%", "50%"],
		);
		assert.match(meter.title, /37% used, resets/);
		await page.user.click(meter);
		await page.screen.findByText("C ?");
		model.set({ ...model.value, provider: other });
		await waitFor(() => assert.ok(page.screen.queryByText("C ?") === null));
		assert.equal(calls, 2);
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
