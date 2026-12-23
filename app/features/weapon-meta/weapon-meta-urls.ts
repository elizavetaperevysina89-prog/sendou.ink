import type { MainWeaponId } from "~/modules/in-game-lists/types";

export const WEAPON_META_PAGE = "/weapon-meta";

/** Path of the weapon meta overview page. */
export const weaponMetaPage = () => WEAPON_META_PAGE;

/** Path of a weapon's detail page in the weapon meta section. */
export const weaponMetaWeaponPage = (weaponId: MainWeaponId) =>
	`${WEAPON_META_PAGE}/${weaponId}`;
