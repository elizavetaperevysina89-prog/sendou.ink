import type { LoaderFunctionArgs } from "react-router";
import * as v from "valibot";
import { findWeaponMetaDetail } from "~/features/weapon-meta/core/WeaponMetaCache.server";
import { sliceQuerySchema } from "~/features/weapon-meta/weapon-meta-schemas";
import { parseParams } from "~/utils/remix.server";
import { weaponSplId } from "~/utils/schema";
import type { GetWeaponMetaDetailResponse } from "../schema";

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
	const { weaponId } = parseParams({
		params,
		schema: v.object({ weaponId: weaponSplId }),
	});
	const url = new URL(request.url);
	const parsed = v.safeParse(
		sliceQuerySchema,
		Object.fromEntries(url.searchParams),
	);
	if (!parsed.success) {
		return Response.json(
			{ error: "Invalid query parameters" },
			{ status: 400 },
		);
	}

	const result = await findWeaponMetaDetail(weaponId, parsed.output);
	const response: GetWeaponMetaDetailResponse = {
		weaponId,
		snapshotAt: result.snapshotAt,
		stat: result.stat,
	};

	return Response.json(response);
};
