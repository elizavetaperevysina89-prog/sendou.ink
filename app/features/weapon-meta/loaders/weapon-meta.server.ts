import type { LoaderFunctionArgs } from "react-router";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import {
	findWeaponMetaOverview,
	findWeaponMetaTrends,
} from "../core/WeaponMetaCache.server";
import { MAX_TREND_SERIES } from "../weapon-meta-constants";
import { weaponMetaSearchParams } from "../weapon-meta-search-params";
import type { WeaponMetaTrendPoint } from "../weapon-meta-types";

export const loader = async ({ url }: LoaderFunctionArgs) => {
	const { mode, timeframe, format, skill } = weaponMetaSearchParams.parse(url);
	const filters = { mode, timeframe, format, skill };
	const overview = await findWeaponMetaOverview({
		...filters,
		sort: "pickRate",
	});
	const trends: Array<{
		weaponId: MainWeaponId;
		points: WeaponMetaTrendPoint[];
	}> = [];
	for (const weapon of overview.weapons.slice(0, MAX_TREND_SERIES)) {
		trends.push({
			weaponId: weapon.weaponId,
			points: await findWeaponMetaTrends(weapon.weaponId, filters),
		});
	}

	return {
		...overview,
		trends,
	};
};
