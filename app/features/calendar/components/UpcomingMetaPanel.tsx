import { Calendar } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SendouSection } from "~/components/elements/Section";
import { WeaponImage } from "~/components/Image";
import { LocaleTime } from "~/components/LocaleTime";
import type {
	WeaponMetaSkill,
	WeaponMetaStat,
} from "~/features/weapon-meta/weapon-meta-types";
import { weaponMetaWeaponPage } from "~/features/weapon-meta/weapon-meta-urls";
import { formatRate } from "~/features/weapon-meta/weapon-meta-utils";
import styles from "./UpcomingMetaPanel.module.css";

export interface UpcomingMetaEntry {
	tournamentId: number;
	name: string;
	url: string;
	startsAt: number;
	bucket: WeaponMetaSkill;
	weapons: Array<Pick<WeaponMetaStat, "weaponId" | "pickRate" | "winRate">>;
}

/** Forecast of the top weapons for the next tournaments, hidden without upcoming predictions. */
export function UpcomingMetaPanel({
	entries,
}: {
	entries: UpcomingMetaEntry[];
}) {
	const { t } = useTranslation(["weapon-meta", "weapons"]);

	if (entries.length === 0) return null;

	return (
		<div data-testid="upcoming-meta-panel">
			<SendouSection title={t("weapon-meta:upcoming.title")} icon={Calendar}>
				<p className="text-xs text-lighter">
					{t("weapon-meta:upcoming.description")}
				</p>
				<ul className={styles.list}>
					{entries.map((entry) => (
						<li key={entry.tournamentId} className={styles.item}>
							<div className={styles.header}>
								<Link to={entry.url} className={styles.name}>
									{entry.name}
								</Link>
								<span className={styles.meta}>
									<LocaleTime
										date={entry.startsAt}
										options={{ day: "numeric", month: "short" }}
										inline
									/>{" "}
									·{" "}
									{t("weapon-meta:upcoming.bucket", {
										bucket: t(`weapon-meta:skill.${entry.bucket}`),
									})}
								</span>
							</div>
							<div className={styles.weapons}>
								{entry.weapons.map((weapon) => (
									<Link
										key={weapon.weaponId}
										to={weaponMetaWeaponPage(weapon.weaponId)}
										className={styles.weapon}
									>
										<WeaponImage
											weaponSplId={weapon.weaponId}
											variant="badge"
											size={20}
										/>
										<span>{t(`weapons:MAIN_${weapon.weaponId}`)}</span>
										<span className={styles.rate}>
											{formatRate(weapon.pickRate)}
										</span>
									</Link>
								))}
							</div>
						</li>
					))}
				</ul>
			</SendouSection>
		</div>
	);
}
