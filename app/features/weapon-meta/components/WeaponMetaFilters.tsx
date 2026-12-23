import { useTranslation } from "react-i18next";
import {
	SendouChipRadio,
	SendouChipRadioGroup,
} from "~/components/elements/ChipRadio";
import { SendouSelect, SendouSelectItem } from "~/components/elements/Select";
import { ModeImage } from "~/components/Image";
import { rankedModesShort } from "~/modules/in-game-lists/modes";
import type { RankedModeShort } from "~/modules/in-game-lists/types";
import {
	WEAPON_META_FORMATS,
	WEAPON_META_SKILLS,
	WEAPON_META_TIMEFRAMES,
} from "../weapon-meta-constants";
import type {
	WeaponMetaFormat,
	WeaponMetaSkill,
	WeaponMetaTimeframe,
} from "../weapon-meta-types";
import styles from "./WeaponMetaFilters.module.css";

export interface WeaponMetaFilterValues {
	mode: RankedModeShort;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
}

/** Slice filters shared by the weapon meta overview and detail pages. */
export function WeaponMetaFilters({
	values,
	onChange,
	showMode = true,
}: {
	values: WeaponMetaFilterValues;
	onChange: (updates: Partial<WeaponMetaFilterValues>) => void;
	showMode?: boolean;
}) {
	const { t } = useTranslation(["weapon-meta", "common"]);

	return (
		<div className={styles.filters}>
			{showMode ? (
				<div className={styles.modes}>
					<span className={styles.modesLabel}>
						{t("weapon-meta:filters.mode")}
					</span>
					<SendouChipRadioGroup aria-label={t("weapon-meta:filters.mode")} wrap>
						{rankedModesShort.map((mode) => (
							<SendouChipRadio
								key={mode}
								name="weapon-meta-mode"
								value={mode}
								checked={values.mode === mode}
								onChange={(value) =>
									onChange({ mode: value as RankedModeShort })
								}
							>
								<span className="stack horizontal xs items-center">
									<ModeImage mode={mode} size={16} />
									{t(`common:modes.short.${mode}`)}
								</span>
							</SendouChipRadio>
						))}
					</SendouChipRadioGroup>
				</div>
			) : null}
			<SendouSelect
				className={styles.select}
				label={t("weapon-meta:filters.timeframe")}
				items={WEAPON_META_TIMEFRAMES.map((value) => ({ value }))}
				selectedKey={values.timeframe}
				onSelectionChange={(key) =>
					onChange({ timeframe: key as WeaponMetaTimeframe })
				}
			>
				{({ value }) => (
					<SendouSelectItem key={value} id={value}>
						{t(`weapon-meta:timeframe.${value}`)}
					</SendouSelectItem>
				)}
			</SendouSelect>
			<SendouSelect
				className={styles.select}
				label={t("weapon-meta:filters.format")}
				items={WEAPON_META_FORMATS.map((value) => ({ value }))}
				selectedKey={values.format}
				onSelectionChange={(key) =>
					onChange({ format: key as WeaponMetaFormat })
				}
			>
				{({ value }) => (
					<SendouSelectItem key={value} id={value}>
						{value}
					</SendouSelectItem>
				)}
			</SendouSelect>
			<SendouSelect
				className={styles.select}
				label={t("weapon-meta:filters.skill")}
				items={WEAPON_META_SKILLS.map((value) => ({ value }))}
				selectedKey={values.skill}
				onSelectionChange={(key) => onChange({ skill: key as WeaponMetaSkill })}
			>
				{({ value }) => (
					<SendouSelectItem key={value} id={value}>
						{t(`weapon-meta:skill.${value}`)}
					</SendouSelectItem>
				)}
			</SendouSelect>
		</div>
	);
}
