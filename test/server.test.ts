import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ids, owner, person, ROOT_CONVERSATION, refused, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Usage } from "../own.ts";

it("admits only an owner and returns no figures for an unknown session", async () => {
	const server = await testServer({ plugins: [fileURLToPath(new URL("../", import.meta.url))] }, context);
	try {
		const visitor = await server.client(await person(server, { name: "Visitor" }, context), context);
		const admin = await server.client(await owner(server, context), context);
		const params = { session: ids.session("absent"), conversation: ROOT_CONVERSATION };
		await refused(
			visitor.root((ctx) => ctx.get(Usage, params), context),
			"forbidden",
		);
		const result = await admin.root(async (ctx) => (await ctx.get(Usage, params)).refresh({}, ctx), context);
		assert.deepEqual(result, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await server.close(context);
	}
});
