import type { Page } from "@playwright/test";
import { weaponMetaWeaponPage } from "~/features/weapon-meta/weapon-meta-urls";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { navigate } from "../../helpers/playwright";

/** `/weapon-meta/:weaponId` detail page. */
export class WeaponMetaWeaponPage {
	private readonly page: Page;
	readonly locators;

	constructor(page: Page) {
		this.page = page;
		this.locators = {
			sliceRows: page.getByTestId("weapon-meta-slice-row"),
			analyzerLink: page.getByRole("link", { name: "Analyzer" }),
		};
	}

	async goto(weaponId: MainWeaponId) {
		await navigate({ page: this.page, url: weaponMetaWeaponPage(weaponId) });
	}

	/** Page heading showing the weapon's name. */
	heading(weaponName: string) {
		return this.page.getByRole("heading", { level: 1, name: weaponName });
	}
}
