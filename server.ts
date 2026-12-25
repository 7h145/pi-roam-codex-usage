import {
	type Ctx,
	defineFacet,
	type IdOf,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import type { BuiltInModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { Codex, Usage } from "./own.ts";
import { fetchUsage } from "./usage.ts";

// A person's provider reference has no authorize method. Only use the server's
// reference after checking access. Roam refuses authorize({}) for a custom configuration.
async function accessToken(server: Ctx<PiRoamPrincipal>, workspace: SessionId, thing: IdOf<BuiltInModelProvider>) {
	if (!Codex) return;
	const provider = await server.get(Codex.contract, { workspace, thing });
	const info = provider.info.value;
	if (info.method !== "oauth" || info.status !== "signedIn" || provider.source.value.kind !== "stored") return;
	return (await provider.authorize?.({}, server))?.auth.apiKey;
}

export default defineFacet((host) => {
	host.serve(
		Usage,
		(params, _principal, _admitted, self) => {
			const workspace = params.session;
			const grants = givesTo(self, workspace, { kind: "agent", session: workspace });
			const runtime = self.registry(ServerRuntime);

			async function refresh(ctx: Ctx<PiRoamPrincipal>) {
				// Check the conversation and provider as the person before using server privileges.
				const choice = await ctx.get(ConversationChoice, params);
				const model = choice.model.value;
				if (!Codex || !model || choice.archived.value) return [];
				const grant = grants.value[model.provider];
				if (!grant?.ticks.includes("use")) return [];
				const thing = idOf(Codex, { thing: model.provider, kind: grant.kind });
				if (!thing) return [];
				const provider = await ctx.get(Codex.contract, { workspace, thing });
				// Manage gives signInAgain. Recheck access after each network operation.
				const allowed = () =>
					provider.signInAgain !== undefined &&
					grants.value[thing]?.ticks.includes("use") &&
					choice.model.value?.provider === thing &&
					!choice.archived.value;
				if (!allowed()) return [];

				const deadline = AbortSignal.timeout(15_000);
				const signal = ctx.abortSignal ? AbortSignal.any([ctx.abortSignal, deadline]) : deadline;
				const token = await runtime.value.host.root(
					(server) => accessToken(server, workspace, thing),
					withAbortSignal(signal, ctx),
				);
				if (!token || !allowed()) return [];
				const windows = await fetchUsage(token, signal);
				return allowed() ? windows : [];
			}

			return {
				// Never forward authorization errors, which may contain private details.
				refresh: (_args, ctx) => refresh(ctx).catch(() => []),
			};
		},
		{ admit: admitOwner },
	);
});
