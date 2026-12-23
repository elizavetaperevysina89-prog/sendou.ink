import type { LoaderFunctionArgs } from "react-router";
import * as v from "valibot";
import { findWeaponMetaOverview } from "~/features/weapon-meta/core/WeaponMetaCache.server";
import { overviewQuerySchema } from "~/features/weapon-meta/weapon-meta-schemas";
import type { GetWeaponMetaOverviewResponse } from "../schema";

export const loader = async ({ request }: LoaderFunctionArgs) => {
	const url = new URL(request.url);
	const parsed = v.safeParse(
		overviewQuerySchema,
		Object.fromEntries(url.searchParams),
	);
	if (!parsed.success) {
		return Response.json(
			{ error: "Invalid query parameters" },
			{ status: 400 },
		);
	}

	const result = await findWeaponMetaOverview(parsed.output);
	const response: GetWeaponMetaOverviewResponse = {
		snapshotAt: result.snapshotAt,
		weapons: result.weapons,
	};

	return Response.json(response);
};
