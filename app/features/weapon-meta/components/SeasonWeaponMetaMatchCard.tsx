import { Crosshair } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SendouSection } from "~/components/elements/Section";
import { WeaponImage } from "~/components/Image";
import type { ProfileMetaMatch } from "../core/ProfileMetaMatch";
import { weaponMetaWeaponPage } from "../weapon-meta-urls";
import styles from "./SeasonWeaponMetaMatchCard.module.css";

/** How closely a player's season weapon picks line up with the current meta. */
export function SeasonWeaponMetaMatchCard({
	match,
}: {
	match: ProfileMetaMatch;
}) {
	const { t } = useTranslation(["weapon-meta", "weapons"]);

	return (
		<SendouSection
			title={t("weapon-meta:seasonsMatch.title")}
			icon={Crosshair}
			className={styles.section}
		>
			<div className={styles.content} data-testid="season-weapon-meta-match">
				<div className="stack xxs">
					<span className={styles.matchPercentage}>
						{t("weapon-meta:seasonsMatch.match", {
							percentage: match.percentage,
						})}
					</span>
					<span className="text-xs text-lighter">
						{t("weapon-meta:seasonsMatch.description")}
					</span>
				</div>
				<ul className={styles.weapons}>
					{match.weapons.map((weapon) => (
						<li key={weapon.weaponId} className={styles.weapon}>
							<Link
								to={weaponMetaWeaponPage(weapon.weaponId)}
								className={styles.weaponLink}
							>
								<WeaponImage
									weaponSplId={weapon.weaponId}
									variant="badge"
									size={24}
								/>
								<span className="truncate">
									{t(`weapons:MAIN_${weapon.weaponId}`)}
								</span>
							</Link>
							<div className={styles.stats}>
								<span>
									{t("weapon-meta:seasonsMatch.usage", {
										percentage: formatPercentageValue(weapon.usageShare),
									})}
								</span>
								<span>
									{t("weapon-meta:seasonsMatch.pickRate", {
										percentage: formatPercentageValue(weapon.pickRate),
									})}
								</span>
								<span>
									{t("weapon-meta:seasonsMatch.winRate", {
										percentage: formatPercentageValue(weapon.winRate),
									})}
								</span>
							</div>
						</li>
					))}
				</ul>
			</div>
		</SendouSection>
	);
}

function formatPercentageValue(rate: number) {
	return Math.round(rate * 1000) / 10;
}
