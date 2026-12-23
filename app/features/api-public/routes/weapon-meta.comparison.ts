import type { LoaderFunctionArgs } from "react-router";
import * as v from "valibot";
import { findWeaponMetaComparison } from "~/features/weapon-meta/core/WeaponMetaCache.server";
import { comparisonQuerySchema } from "~/features/weapon-meta/weapon-meta-schemas";
import type { GetWeaponMetaComparisonResponse } from "../schema";

export const loader = async ({ request }: LoaderFunctionArgs) => {
	const url = new URL(request.url);
	const parsed = v.safeParse(
		comparisonQuerySchema,
		Object.fromEntries(url.searchParams),
	);
	if (!parsed.success) {
		return Response.json(
			{ error: "Invalid query parameters" },
			{ status: 400 },
		);
	}

	const { weapons: weaponIds, ...filters } = parsed.output;
	const result = await findWeaponMetaComparison(weaponIds, filters);
	const response: GetWeaponMetaComparisonResponse = {
		snapshotAt: result.snapshotAt,
		weapons: result.weapons,
	};

	return Response.json(response);
};
