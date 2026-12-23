import type { Page } from "@playwright/test";
import { weaponMetaPage } from "~/features/weapon-meta/weapon-meta-urls";
import type { RankedModeShort } from "~/modules/in-game-lists/types";
import { navigate } from "../../helpers/playwright";

/** `/weapon-meta` overview page. */
export class WeaponMetaPage {
	private readonly page: Page;
	readonly locators;

	constructor(page: Page) {
		this.page = page;
		this.locators = {
			rows: page.getByTestId("weapon-meta-row"),
		};
	}

	async goto() {
		await navigate({ page: this.page, url: weaponMetaPage() });
	}

	/** Table row of a weapon. */
	weaponRow(weaponId: number) {
		return this.locators.rows.filter({
			has: this.page.locator(`a[href="/weapon-meta/${weaponId}"]`),
		});
	}

	/** Link to a weapon's detail page. */
	weaponLink(weaponId: number) {
		return this.page.locator(`a[href="/weapon-meta/${weaponId}"]`).first();
	}

	/** Clicks a sortable column header. */
	async sortBy(label: "Weapon" | "Pick rate" | "Win rate") {
		await this.page.getByRole("button", { name: label, exact: true }).click();
	}

	/** Selects a mode chip of the filter bar. */
	async filterMode(mode: RankedModeShort) {
		await this.page
			.locator(`label[for="chip-radio-weapon-meta-mode-${mode}"]`)
			.click();
	}
}
