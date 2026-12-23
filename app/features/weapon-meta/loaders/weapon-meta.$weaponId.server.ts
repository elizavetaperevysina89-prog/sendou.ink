import type { LoaderFunctionArgs } from "react-router";
import * as v from "valibot";
import { popularBuilds } from "~/features/build-stats/build-stats-utils";
import * as BuildRepository from "~/features/builds/BuildRepository.server";
import { canonicalWeaponSplId } from "~/modules/in-game-lists/weapon-ids";
import { weaponSlug } from "~/utils/english-weapon-names";
import { parseParams } from "~/utils/remix.server";
import { weaponSplId } from "~/utils/schema";
import { isBelowThreshold } from "../core/WeaponMeta";
import { findWeaponMetaTrends } from "../core/WeaponMetaCache.server";
import * as WeaponMetaRepository from "../WeaponMetaRepository.server";
import { weaponMetaDetailSearchParams } from "../weapon-meta-search-params";

export const loader = async ({ params, url }: LoaderFunctionArgs) => {
	const { weaponId } = parseParams({
		params,
		schema: v.object({ weaponId: weaponSplId }),
	});
	const { mode, timeframe, format, skill } =
		weaponMetaDetailSearchParams.parse(url);

	const slices = await WeaponMetaRepository.findWeaponSlices({
		weaponId,
		timeframe,
		format,
	});
	const trends = await findWeaponMetaTrends(weaponId, {
		mode,
		timeframe,
		format,
		skill,
	});
	const newestBuilds = await BuildRepository.findNewestBuildPerOwnerByWeaponId({
		weaponId: canonicalWeaponSplId(weaponId),
		updatedSince: null,
	});

	return {
		weaponId,
		slug: weaponSlug({ type: "MAIN", id: weaponId }),
		slices: slices.map((row) => ({
			...row,
			belowThreshold: isBelowThreshold(row.sampleSize),
		})),
		trends,
		popular: popularBuilds(newestBuilds),
	};
};
