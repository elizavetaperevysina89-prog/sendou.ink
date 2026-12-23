import * as v from "valibot";
import { rankedModesShort } from "~/modules/in-game-lists/modes";
import * as SearchParams from "~/modules/search-params/search-params";
import { SP } from "~/modules/search-params/search-params";
import {
	WEAPON_META_FORMATS,
	WEAPON_META_OVERVIEW_SORTS,
	WEAPON_META_SKILLS,
	WEAPON_META_TIMEFRAMES,
} from "./weapon-meta-constants";

const sliceParams = {
	mode: SP.param(v.picklist(rankedModesShort), {
		default: "SZ" as const,
		loader: true,
	}),
	timeframe: SP.param(v.picklist(WEAPON_META_TIMEFRAMES), {
		default: "season" as const,
		loader: true,
	}),
	format: SP.param(v.picklist(WEAPON_META_FORMATS), {
		default: "4v4" as const,
		loader: true,
	}),
	skill: SP.param(v.picklist(WEAPON_META_SKILLS), {
		default: "ALL" as const,
		loader: true,
	}),
};

export const weaponMetaSearchParams = SearchParams.define({
	...sliceParams,
	sort: SP.param(v.picklist(WEAPON_META_OVERVIEW_SORTS), {
		default: "pickRate" as const,
		loader: false,
	}),
	order: SP.param(v.picklist(["asc", "desc"] as const), {
		default: "desc" as const,
		loader: false,
	}),
});

export const weaponMetaDetailSearchParams = SearchParams.define(sliceParams);
