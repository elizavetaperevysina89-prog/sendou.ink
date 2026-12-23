import type { LoaderFunctionArgs } from "react-router";
import * as v from "valibot";
import { findWeaponMetaTrends } from "~/features/weapon-meta/core/WeaponMetaCache.server";
import { trendsQuerySchema } from "~/features/weapon-meta/weapon-meta-schemas";
import type { GetWeaponMetaTrendsResponse } from "../schema";

export const loader = async ({ request }: LoaderFunctionArgs) => {
	const url = new URL(request.url);
	const parsed = v.safeParse(
		trendsQuerySchema,
		Object.fromEntries(url.searchParams),
	);
	if (!parsed.success) {
		return Response.json(
			{ error: "Invalid query parameters" },
			{ status: 400 },
		);
	}

	const { weaponId, ...filters } = parsed.output;
	const points = await findWeaponMetaTrends(weaponId, filters);
	const response: GetWeaponMetaTrendsResponse = { weaponId, points };

	return Response.json(response);
};
