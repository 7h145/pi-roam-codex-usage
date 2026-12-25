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
import { waitFor, within } from "@testing-library/dom";
import { localTimestamp } from "../display.ts";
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

it("opens the Codex details, refreshes on opening and hides on switching to OpenAI", async () => {
	const codex = ids.thing("codex", Codex!);
	const other = ids.thing("other", builtInKindOf("openai")!);
	const model = standInValue<ModelChoice>({ provider: codex, model: ids.model("example"), thinking: "medium" });
	const now = Math.floor(Date.now() / 1000);
	const shortReset = now + 76 * 60;
	const weekReset = now + 60 * 3600;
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
			builtIns: ["things", "transcript", "mentions", "preferences", "providers"],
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
									if (++calls === 3) return [];
									return [
										{ seconds: 18000, used: calls === 1 ? 37 : 38, resetAt: shortReset },
										{ seconds: 604800, used: 2, resetAt: weekReset },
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
		const meter = await page.screen.findByRole("button", { name: /Codex usage/ });
		assert.ok(meter.querySelector('svg[data-provider-mark="openai-codex"][aria-hidden="true"]'));
		assert.equal(meter.textContent?.trim(), "5h 37% · W 2%");
		assert.equal(meter.hasAttribute("title"), false);
		const gaps = [...meter.querySelectorAll("span")].filter((span) => span.textContent === " ");
		assert.deepEqual(
			gaps.map((gap) => gap.style.fontSize),
			["50%", "50%"],
		);

		await page.user.hover(meter);
		assert.ok(page.screen.queryByRole("dialog") === null);
		await page.user.click(meter);
		const details = within(await page.screen.findByRole("dialog"));
		await details.findByText("38% used");
		assert.equal(meter.textContent?.trim(), "5h 38% · W 2%");
		assert.deepEqual(
			details.getAllByRole("heading").map((el) => el.textContent),
			["Codex · 5 hours", "Codex · 1 week"],
		);
		assert.deepEqual(
			details.getAllByRole("meter", { hidden: true }).map((el) => el.getAttribute("aria-valuenow")),
			["38", "2"],
		);
		assert.deepEqual(
			details.getAllByRole("term").map((el) => el.textContent),
			["Free", "Resets in 76m", "Free", "Resets in 2.5d"],
		);
		assert.deepEqual(
			details.getAllByRole("definition").map((el) => el.textContent),
			["62%", localTimestamp(new Date(shortReset * 1000)), "98%", localTimestamp(new Date(weekReset * 1000))],
		);
		await page.user.keyboard("{Escape}");
		await waitFor(() => assert.ok(page.screen.queryByRole("dialog") === null));
		assert.equal(calls, 2);

		await page.user.keyboard("{Enter}");
		await page.screen.findByRole("button", { name: "Codex usage unavailable" });
		assert.equal(meter.textContent?.trim(), "?");
		await page.screen.findByText(/Usage unavailable/);
		assert.ok(page.screen.queryByText("38% used") === null);
		await page.user.click(meter);
		await waitFor(() => assert.ok(page.screen.queryByRole("dialog") === null));
		assert.equal(calls, 3);
		await page.user.click(meter);
		await page.screen.findByText("38% used");
		model.set({ ...model.value, provider: other });
		await waitFor(() => assert.ok(page.screen.queryByRole("button", { name: /Codex usage/ }) === null));
		assert.ok(page.screen.queryByRole("dialog") === null);
		assert.equal(calls, 4);
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
});
