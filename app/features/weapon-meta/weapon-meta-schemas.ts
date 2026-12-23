import * as v from "valibot";
import { preprocess, weaponSplId } from "~/utils/schema";
import {
	WEAPON_META_FORMATS,
	WEAPON_META_MODES,
	WEAPON_META_OVERVIEW_SORTS,
	WEAPON_META_SKILLS,
	WEAPON_META_TIMEFRAMES,
} from "./weapon-meta-constants";

const sliceEntries = {
	mode: v.optional(
		v.pipe(
			v.picklist(WEAPON_META_MODES),
			v.check((mode) => mode !== "ALL"),
		),
		"SZ",
	),
	timeframe: v.optional(v.picklist(WEAPON_META_TIMEFRAMES), "season"),
	format: v.optional(v.picklist(WEAPON_META_FORMATS), "4v4"),
	skill: v.optional(v.picklist(WEAPON_META_SKILLS), "ALL"),
};

export const sliceQuerySchema = v.object(sliceEntries);

export const overviewQuerySchema = v.object({
	...sliceEntries,
	sort: v.optional(v.picklist(WEAPON_META_OVERVIEW_SORTS), "pickRate"),
});

export const trendsQuerySchema = v.object({
	...sliceEntries,
	weaponId: weaponSplId,
});

export const comparisonQuerySchema = v.object({
	...sliceEntries,
	weapons: preprocess(
		(value) =>
			typeof value === "string"
				? value.split(",").map((part) => part.trim())
				: value,
		v.pipe(
			v.array(weaponSplId),
			v.minLength(2),
			v.maxLength(3),
			v.check(
				(ids) => new Set(ids).size === ids.length,
				"Weapons must be distinct",
			),
		),
	),
});
